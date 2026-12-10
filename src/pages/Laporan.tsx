import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDown, ArrowUp, FileSpreadsheet, FileText, Loader2, Package, Search, Wallet } from 'lucide-react';
import { AppBar, BarisTransaksi, Kosong, Loading, Page, useToast } from '../components/ui';
import { useAuth } from '../data/auth';
import { useCabangSemua, usePengaturan, useSemuaTransaksi } from '../data/hooks';
import { db, type JenisTransaksi, type Transaksi } from '../data/db';
import { statusBarang, STATUS_UI } from '../lib/status';
import { angka, blnKey, hariIni, namaBulan, rupiah, tambahHari, tanggal, tanggalJam, tglKey } from '../lib/format';
import { eksporExcel, eksporPdf, type DokumenLaporan, type Tabel } from '../lib/export';

type Periode = 'hari' | '7' | '30' | 'bulan' | 'kustom';
type Tab = 'ringkasan' | 'harian' | 'bulanan' | 'riwayat';

const nilaiBeli = (t: Transaksi) => (t.jenis === 'masuk' && t.hargaBeli ? t.jumlah * t.hargaBeli : 0);

export default function Laporan() {
  const { cabang, boleh } = useAuth();
  const [semuaCabang, setSemuaCabang] = useState(false);
  const gabungan = semuaCabang && boleh('semuaCabang');
  const transaksi = useSemuaTransaksi(gabungan);
  const cabangList = useCabangSemua();
  const p = usePengaturan();
  const barangSemua = useLiveQuery(
    () => (gabungan ? db.barang.where('diarsipkan').equals(0).toArray() : db.barang.where('[cabangId+diarsipkan]').equals([cabang.id, 0]).toArray()),
    [gabungan, cabang.id],
  );
  const toast = useToast();

  const [periode, setPeriode] = useState<Periode>('30');
  const [dari, setDari] = useState(tambahHari(hariIni(), -29));
  const [sampai, setSampai] = useState(hariIni());
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<Tab>('ringkasan');
  const [jenisRiwayat, setJenisRiwayat] = useState<JenisTransaksi>('masuk');
  const [mengekspor, setMengekspor] = useState<'' | 'xlsx' | 'pdf'>('');

  const pilihPeriode = (v: Periode) => {
    setPeriode(v);
    const h = hariIni();
    if (v === 'hari') { setDari(h); setSampai(h); }
    if (v === '7') { setDari(tambahHari(h, -6)); setSampai(h); }
    if (v === '30') { setDari(tambahHari(h, -29)); setSampai(h); }
    if (v === 'bulan') { setDari(`${h.slice(0, 7)}-01`); setSampai(h); }
  };

  const namaCabang = useMemo(() => new Map((cabangList ?? []).map((c) => [c.id, c.nama])), [cabangList]);

  const data = useMemo(() => {
    if (!transaksi) return undefined;
    const k = q.trim().toLowerCase();
    const list = transaksi.filter((t) => {
      const d = tglKey(t.waktu);
      return d >= dari && d <= sampai && (!k || t.namaBarang.toLowerCase().includes(k));
    });
    const masuk = list.filter((t) => t.jenis === 'masuk');
    const keluar = list.filter((t) => t.jenis === 'keluar');
    const koreksi = list.filter((t) => t.jenis === 'penyesuaian');

    type Rekap = { masuk: number; keluar: number; koreksi: number; nilai: number };
    const rekap = (kunci: (t: Transaksi) => string) => {
      const m = new Map<string, Rekap>();
      for (const t of list) {
        const r = m.get(kunci(t)) ?? { masuk: 0, keluar: 0, koreksi: 0, nilai: 0 };
        if (t.jenis === 'masuk') r.masuk++;
        else if (t.jenis === 'keluar') r.keluar++;
        else r.koreksi++;
        r.nilai += nilaiBeli(t);
        m.set(kunci(t), r);
      }
      return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
    };

    const perBarang = new Map<string, { nama: string; satuan: string; cabang: string; masuk: number; keluar: number; koreksi: number }>();
    for (const t of list) {
      const key = `${t.cabangId}|${t.barangId}`;
      const r = perBarang.get(key) ?? { nama: t.namaBarang, satuan: t.satuan, cabang: namaCabang.get(t.cabangId) ?? '-', masuk: 0, keluar: 0, koreksi: 0 };
      if (t.jenis === 'masuk') r.masuk += t.jumlah;
      else if (t.jenis === 'keluar') r.keluar += t.jumlah;
      else r.koreksi += t.jumlah;
      perBarang.set(key, r);
    }

    // Grafik: jumlah transaksi masuk vs keluar per hari (maks 31 hari terakhir dari rentang)
    const hari: { tgl: string; masuk: number; keluar: number }[] = [];
    for (let d = sampai, i = 0; d >= dari && i < 31; d = tambahHari(d, -1), i++) {
      hari.unshift({ tgl: d, masuk: masuk.filter((t) => tglKey(t.waktu) === d).length, keluar: keluar.filter((t) => tglKey(t.waktu) === d).length });
    }

    return {
      list, masuk, keluar, koreksi,
      nilaiMasuk: masuk.reduce((s, t) => s + nilaiBeli(t), 0),
      harian: rekap((t) => tglKey(t.waktu)),
      bulanan: rekap((t) => blnKey(t.waktu)),
      perBarang: [...perBarang.values()].sort((a, b) => b.keluar - a.keluar || a.nama.localeCompare(b.nama, 'id')),
      hari,
    };
  }, [transaksi, dari, sampai, q, namaCabang]);

  if (!data || !p || !barangSemua) return <Page nav><AppBar title="Laporan" back={false} /><Loading /></Page>;

  const maxBar = Math.max(1, ...data.hari.map((h) => Math.max(h.masuk, h.keluar)));
  const lingkup = gabungan ? 'Semua cabang' : cabang.nama;
  const nilaiStok = barangSemua.reduce((s, b) => s + b.stok * (b.hargaBeli ?? 0), 0);
  const denganCabang = gabungan;

  const dokumen = (): DokumenLaporan => {
    const kolCabang = denganCabang ? ['Cabang'] : [];
    const barisT = (t: Transaksi) => [
      tanggalJam(t.waktu), ...(denganCabang ? [namaCabang.get(t.cabangId) ?? '-'] : []), t.namaBarang,
      t.jenis === 'masuk' ? 'Masuk' : t.jenis === 'keluar' ? 'Keluar' : 'Koreksi',
      t.jenis === 'keluar' ? -t.jumlah : t.jumlah, t.satuan, t.stokSebelum, t.stokSetelah,
      t.hargaBeli ?? '', t.pemasok ?? '', t.keperluan ?? '', t.keterangan ?? '', t.namaPengguna ?? '',
    ];
    const kolT = ['Waktu', ...kolCabang, 'Barang', 'Jenis', 'Jumlah', 'Satuan', 'Stok Sebelum', 'Stok Sesudah', 'Harga Beli', 'Supplier', 'Keperluan', 'Keterangan', 'Dicatat oleh'];
    const tabel: Tabel[] = [
      {
        judul: 'Ringkasan',
        kolom: ['Keterangan', 'Nilai'],
        baris: [
          ['Lingkup', lingkup], ['Periode', `${tanggal(dari)} - ${tanggal(sampai)}`],
          ['Transaksi barang masuk', data.masuk.length], ['Transaksi barang keluar', data.keluar.length],
          ['Koreksi stok', data.koreksi.length], ['Nilai pembelian (barang masuk)', rupiah(data.nilaiMasuk)],
          ['Jumlah jenis barang', barangSemua.length], ['Nilai stok saat ini', rupiah(nilaiStok)],
        ],
      },
      { judul: 'Rekap Harian', kolom: ['Tanggal', 'Trx Masuk', 'Trx Keluar', 'Koreksi', 'Nilai Pembelian'], baris: data.harian.map(([k, r]) => [tanggal(k), r.masuk, r.keluar, r.koreksi, r.nilai]) },
      { judul: 'Rekap Bulanan', kolom: ['Bulan', 'Trx Masuk', 'Trx Keluar', 'Koreksi', 'Nilai Pembelian'], baris: data.bulanan.map(([k, r]) => [namaBulan(k), r.masuk, r.keluar, r.koreksi, r.nilai]) },
      { judul: 'Rekap per Barang', kolom: [...kolCabang, 'Barang', 'Satuan', 'Total Masuk', 'Total Keluar', 'Koreksi'], baris: data.perBarang.map((r) => [...(denganCabang ? [r.cabang] : []), r.nama, r.satuan, r.masuk, r.keluar, r.koreksi]) },
      { judul: 'Riwayat Barang Masuk', kolom: kolT, baris: data.masuk.map(barisT) },
      { judul: 'Riwayat Barang Keluar', kolom: kolT, baris: data.keluar.map(barisT) },
      { judul: 'Riwayat Perubahan Stok', kolom: kolT, baris: data.list.map(barisT) },
      {
        judul: 'Stok Saat Ini',
        kolom: [...kolCabang, 'Kode', 'Barang', 'Kategori', 'Stok', 'Satuan', 'Minimum', 'Status', 'Lokasi', 'Diperbarui'],
        baris: [...barangSemua].sort((a, b) => a.nama.localeCompare(b.nama, 'id')).map((b) => [
          ...(denganCabang ? [namaCabang.get(b.cabangId) ?? '-'] : []), b.kode, b.nama, b.kategori, b.stok, b.satuan, b.stokMinimum,
          STATUS_UI[statusBarang(b, p.ambangHampirPersen)].label, b.lokasi, tanggalJam(b.diubah),
        ]),
      },
    ];
    return {
      judul: `Laporan Stok - ${p.namaUsaha}`,
      subjudul: [`Lingkup: ${lingkup}`, `Periode: ${tanggal(dari)} - ${tanggal(sampai)}`, ...(q ? [`Barang: "${q}"`] : []), `Dibuat: ${tanggalJam(new Date())}`],
      tabel,
      namaFile: `laporan-stok-${lingkup.toLowerCase().replace(/\s+/g, '-')}-${dari}-sd-${sampai}`,
    };
  };

  const ekspor = async (jenis: 'xlsx' | 'pdf') => {
    setMengekspor(jenis);
    try {
      await (jenis === 'xlsx' ? eksporExcel : eksporPdf)(dokumen());
      toast('sukses', `Laporan ${jenis === 'xlsx' ? 'Excel' : 'PDF'} diunduh.`);
    } catch (e) {
      console.error(e);
      toast('gagal', 'Gagal membuat file laporan. Coba lagi.');
    } finally {
      setMengekspor('');
    }
  };

  const Chip = ({ aktif, onClick, children }: { aktif: boolean; onClick: () => void; children: string }) => (
    <button className={`chip ${aktif ? 'border-primary-600 bg-primary-600 text-white' : 'border-line bg-white text-ink-600'}`} onClick={onClick} aria-pressed={aktif}>{children}</button>
  );

  return (
    <Page nav>
      <AppBar title="Laporan" subtitle={`${lingkup} · ${tanggal(dari)} – ${tanggal(sampai)}`} back={false} />
      <div className="space-y-3 p-4">
        {boleh('semuaCabang') && (cabangList?.length ?? 0) > 1 && (
          <div className="grid grid-cols-2 gap-1 rounded-full bg-white p-1 shadow-card">
            {[false, true].map((v) => (
              <button key={String(v)} className={`h-10 rounded-full text-sm font-semibold ${semuaCabang === v ? 'bg-primary-600 text-white' : 'text-ink-600'}`} onClick={() => setSemuaCabang(v)}>
                {v ? 'Semua Cabang' : cabang.nama}
              </button>
            ))}
          </div>
        )}
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
          {([['hari', 'Hari ini'], ['7', '7 hari'], ['30', '30 hari'], ['bulan', 'Bulan ini'], ['kustom', 'Kustom']] as [Periode, string][]).map(([v, l]) => (
            <Chip key={v} aktif={periode === v} onClick={() => pilihPeriode(v)}>{l}</Chip>
          ))}
        </div>
        {periode === 'kustom' && (
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs font-semibold text-ink-600">Dari<input type="date" className="input mt-1" value={dari} max={sampai} onChange={(e) => e.target.value && setDari(e.target.value)} /></label>
            <label className="text-xs font-semibold text-ink-600">Sampai<input type="date" className="input mt-1" value={sampai} min={dari} onChange={(e) => e.target.value && setSampai(e.target.value)} /></label>
          </div>
        )}
        <label className="relative block">
          <Search className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-400" />
          <input type="search" className="input rounded-full pl-12" placeholder="Filter nama barang…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter nama barang" />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <Stat ikon={<ArrowDown className="size-5" />} warna="bg-success-100 text-success-600" label="Barang masuk" nilai={`${data.masuk.length} trx`} />
          <Stat ikon={<ArrowUp className="size-5" />} warna="bg-danger-100 text-danger-600" label="Barang keluar" nilai={`${data.keluar.length} trx`} />
          <Stat ikon={<Wallet className="size-5" />} warna="bg-primary-50 text-primary-600" label="Nilai pembelian" nilai={rupiah(data.nilaiMasuk)} />
          <Stat ikon={<Package className="size-5" />} warna="bg-purple-100 text-purple-600" label="Nilai stok kini" nilai={rupiah(nilaiStok)} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button className="btn border border-success-600/30 bg-success-100 text-sm text-success-600" disabled={!!mengekspor} onClick={() => ekspor('xlsx')}>
            {mengekspor === 'xlsx' ? <Loader2 className="size-5 animate-spin" /> : <FileSpreadsheet className="size-5" />} Ekspor Excel
          </button>
          <button className="btn border border-danger-600/30 bg-danger-100 text-sm text-danger-600" disabled={!!mengekspor} onClick={() => ekspor('pdf')}>
            {mengekspor === 'pdf' ? <Loader2 className="size-5 animate-spin" /> : <FileText className="size-5" />} Ekspor PDF
          </button>
        </div>

        <div className="no-scrollbar flex gap-2 overflow-x-auto border-b border-line" role="tablist">
          {([['ringkasan', 'Ringkasan'], ['harian', 'Rekap Harian'], ['bulanan', 'Rekap Bulanan'], ['riwayat', 'Riwayat']] as [Tab, string][]).map(([v, l]) => (
            <button key={v} role="tab" aria-selected={tab === v} onClick={() => setTab(v)} className={`min-h-11 shrink-0 border-b-[3px] px-3 text-sm font-semibold ${tab === v ? 'border-primary-600 text-primary-600' : 'border-transparent text-ink-400'}`}>{l}</button>
          ))}
        </div>

        {tab === 'ringkasan' && (
          <>
            <section className="card p-4">
              <h2 className="font-display font-bold">Transaksi per Hari</h2>
              <div className="mt-1 flex gap-4 text-xs text-ink-600">
                <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-success-600" /> Masuk</span>
                <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-danger-600" /> Keluar</span>
              </div>
              {data.list.length === 0 ? <Kosong judul="Belum ada transaksi di periode ini" /> : (
                <div className="mt-3 flex h-36 items-end gap-[3px]" role="img" aria-label="Grafik batang transaksi masuk dan keluar per hari">
                  {data.hari.map((h) => (
                    <div key={h.tgl} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${tanggal(h.tgl)}: ${h.masuk} masuk, ${h.keluar} keluar`}>
                      <div className="flex h-full items-end gap-px">
                        <div className="flex-1 rounded-t bg-success-600" style={{ height: `${(h.masuk / maxBar) * 100}%` }} />
                        <div className="flex-1 rounded-t bg-danger-600" style={{ height: `${(h.keluar / maxBar) * 100}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {data.hari.length > 0 && data.list.length > 0 && (
                <div className="mt-1 flex justify-between text-[10px] text-ink-400"><span>{tanggal(data.hari[0].tgl)}</span><span>{tanggal(data.hari[data.hari.length - 1].tgl)}</span></div>
              )}
            </section>
            <section className="card p-4">
              <h2 className="font-display font-bold">Rekap per Barang</h2>
              {data.perBarang.length === 0 ? <p className="py-4 text-center text-sm text-ink-400">Tidak ada data.</p> : (
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="text-left text-xs text-ink-400"><th className="py-2">Barang</th><th className="text-right">Masuk</th><th className="text-right">Keluar</th><th className="text-right">Koreksi</th></tr></thead>
                    <tbody className="divide-y divide-line">
                      {data.perBarang.map((r) => (
                        <tr key={r.cabang + r.nama}>
                          <td className="py-2"><span className="font-semibold">{r.nama}</span>{denganCabang && <span className="block text-[11px] text-ink-400">{r.cabang}</span>}</td>
                          <td className="text-right text-success-600">+{angka(r.masuk)}</td>
                          <td className="text-right text-danger-600">−{angka(r.keluar)}</td>
                          <td className="text-right text-purple-600">{r.koreksi ? angka(r.koreksi) : '–'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="mt-2 text-[11px] text-ink-400">Angka dalam satuan masing-masing barang.</p>
                </div>
              )}
            </section>
          </>
        )}

        {(tab === 'harian' || tab === 'bulanan') && (
          <section className="card p-4">
            {(tab === 'harian' ? data.harian : data.bulanan).length === 0 ? <Kosong judul="Tidak ada data di periode ini" /> : (
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-ink-400"><th className="py-2">{tab === 'harian' ? 'Tanggal' : 'Bulan'}</th><th className="text-right">Masuk</th><th className="text-right">Keluar</th><th className="text-right">Pembelian</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {(tab === 'harian' ? data.harian : data.bulanan).map(([k, r]) => (
                    <tr key={k}>
                      <td className="py-2.5 font-semibold">{tab === 'harian' ? tanggal(k) : namaBulan(k)}</td>
                      <td className="text-right text-success-600">{r.masuk} trx</td>
                      <td className="text-right text-danger-600">{r.keluar} trx</td>
                      <td className="text-right">{r.nilai ? rupiah(r.nilai) : '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}

        {tab === 'riwayat' && (
          <section className="card p-4">
            <div className="flex gap-2">
              {([['masuk', 'Barang Masuk'], ['keluar', 'Barang Keluar'], ['penyesuaian', 'Perubahan Stok']] as [JenisTransaksi, string][]).map(([v, l]) => (
                <Chip key={v} aktif={jenisRiwayat === v} onClick={() => setJenisRiwayat(v)}>{l}</Chip>
              ))}
            </div>
            {(() => {
              const list = jenisRiwayat === 'penyesuaian' ? data.list : data.list.filter((t) => t.jenis === jenisRiwayat);
              return list.length === 0 ? <Kosong judul="Tidak ada transaksi" /> : (
                <div className="mt-2 divide-y divide-line">
                  {list.slice(0, 200).map((t) => (
                    <div key={t.id}>
                      <BarisTransaksi t={t} />
                      {denganCabang && <p className="-mt-1.5 pb-2 pl-[52px] text-[11px] font-semibold text-primary-600">{namaCabang.get(t.cabangId)}</p>}
                    </div>
                  ))}
                  {list.length > 200 && <p className="py-3 text-center text-xs text-ink-400">Menampilkan 200 terbaru. Ekspor untuk data lengkap.</p>}
                </div>
              );
            })()}
          </section>
        )}
      </div>
    </Page>
  );
}

function Stat({ ikon, warna, label, nilai }: { ikon: React.ReactNode; warna: string; label: string; nilai: string }) {
  return (
    <div className="card p-3.5">
      <span className={`grid size-9 place-items-center rounded-xl ${warna}`}>{ikon}</span>
      <p className="mt-2 text-xs text-ink-600">{label}</p>
      <p className="truncate font-display text-lg font-bold">{nilai}</p>
    </div>
  );
}
