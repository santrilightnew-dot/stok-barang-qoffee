import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, ClipboardCheck, Pencil, ShoppingCart, Trash2 } from 'lucide-react';
import { AppBar, BarisTransaksi, Field, Kosong, Loading, Page, Sheet, StatusPill, StokBar, Stepper, parseAngka, useKonfirmasi, useSubmit, useToast } from '../components/ui';
import { useBarangById, useTransaksiBarang } from '../data/hooks';
import { hapusBarang, koreksiStok, tambahKeBelanja } from '../data/repo';
import { useAuth } from '../data/auth';
import { STATUS_UI, isKritis } from '../lib/status';
import { qty, rupiah, tanggalJam } from '../lib/format';

export default function BarangDetail() {
  const { id } = useParams();
  const b = useBarangById(id);
  const riwayat = useTransaksiBarang(id);
  const nav = useNavigate();
  const toast = useToast();
  const konfirmasi = useKonfirmasi();
  const [koreksi, setKoreksi] = useState(false);
  const { boleh } = useAuth();

  if (b === undefined) return <Page><AppBar title="Detail Barang" /><Loading /></Page>;
  if (b === null || b.diarsipkan)
    return (
      <Page>
        <AppBar title="Detail Barang" />
        <Kosong judul="Barang tidak ditemukan" pesan="Barang mungkin sudah dihapus." aksi={<Link to="/stok" className="btn-primary">Ke Stok Barang</Link>} />
      </Page>
    );

  const hapus = async () => {
    const ok = await konfirmasi({
      judul: `Hapus ${b.nama}?`,
      pesan: 'Barang hilang dari daftar stok. Riwayat transaksinya tetap tersimpan di laporan.',
      ok: 'Hapus',
      bahaya: true,
    });
    if (!ok) return;
    try {
      await hapusBarang(b.id);
      toast('sukses', `${b.nama} dihapus.`);
      nav('/stok', { replace: true });
    } catch (e) {
      toast('gagal', (e as Error).message);
    }
  };

  const keBelanja = async () => {
    const ok = await tambahKeBelanja(b);
    toast(ok ? 'sukses' : 'info', ok ? `${b.nama} ditambahkan ke jadwal belanja besok.` : `${b.nama} sudah ada di jadwal belanja besok.`);
  };

  const s = STATUS_UI[b.status];
  const info: [string, string][] = [
    ['Kode barang', b.kode],
    ['Kategori', b.kategori],
    ['Satuan', b.satuan],
    ['Lokasi penyimpanan', b.lokasi || '—'],
    ['Batas minimum', qty(b.stokMinimum, b.satuan)],
    ['Harga beli', b.hargaBeli != null ? `${rupiah(b.hargaBeli)} / ${b.satuan}` : '—'],
    ['Nilai stok', b.hargaBeli != null ? rupiah(b.stok * b.hargaBeli) : '—'],
    ['Terakhir diperbarui', tanggalJam(b.diubah)],
  ];

  return (
    <Page>
      <AppBar
        title={b.nama}
        subtitle={`${b.kode} · ${b.kategori}`}
        right={
          boleh('kelolaBarang') && <>
            <Link to={`/stok/${b.id}/edit`} className="icon-btn hover:bg-white/15" aria-label="Edit barang"><Pencil className="size-5" /></Link>
            <button className="icon-btn hover:bg-white/15" onClick={hapus} aria-label="Hapus barang"><Trash2 className="size-5" /></button>
          </>
        }
      />
      <div className="space-y-4 p-4">
        <section className={`card overflow-hidden`}>
          <div className={`${s.bg} p-5`}>
            <div className="flex items-start justify-between">
              <p className="text-sm font-semibold text-ink-600">Stok saat ini</p>
              <StatusPill status={b.status} />
            </div>
            <p className={`mt-1 font-display text-4xl font-bold ${s.text}`}>{qty(b.stok, b.satuan)}</p>
            <div className="mt-3"><StokBar stok={b.stok} min={b.stokMinimum} status={b.status} /></div>
            <p className="mt-2 text-xs text-ink-600">
              {b.stokMinimum > 0 ? `Batas minimum ${qty(b.stokMinimum, b.satuan)}` : 'Batas minimum belum diatur'}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 p-3">
            <Link to={`/masuk?barang=${b.id}`} className="btn-success min-h-12 text-sm"><ArrowDown className="size-4" strokeWidth={3} /> Barang Masuk</Link>
            <Link to={`/keluar?barang=${b.id}`} className="btn-orange min-h-12 text-sm"><ArrowUp className="size-4" strokeWidth={3} /> Barang Keluar</Link>
            <button className={`btn min-h-12 text-sm ${isKritis(b.status) ? 'bg-primary-600 text-white' : 'border border-line bg-white'}`} onClick={keBelanja}><ShoppingCart className="size-4" /> Ke Belanja</button>
            <button className="btn min-h-12 border border-line bg-white text-sm" disabled={!boleh('koreksi')} title={boleh('koreksi') ? undefined : 'Hanya admin/pemilik'} onClick={() => setKoreksi(true)}><ClipboardCheck className="size-4" /> Koreksi Stok</button>
          </div>
        </section>

        <section className="card p-4">
          <h2 className="font-display font-bold">Informasi Barang</h2>
          <dl className="mt-2 divide-y divide-line text-sm">
            {info.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2.5">
                <dt className="text-ink-600">{k}</dt>
                <dd className="text-right font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="card p-4">
          <h2 className="font-display font-bold">Riwayat Stok</h2>
          {!riwayat ? <Loading /> : riwayat.length === 0 ? (
            <Kosong judul="Belum ada transaksi" />
          ) : (
            <div className="mt-1 divide-y divide-line">
              {riwayat.map((t) => (
                <div key={t.id}>
                  <BarisTransaksi t={t} />
                  <p className="-mt-1.5 pb-2 pl-[52px] text-[11px] text-ink-400">
                    Stok {qty(t.stokSebelum, t.satuan)} → {qty(t.stokSetelah, t.satuan)}
                    {t.hargaBeli != null && t.jenis === 'masuk' ? ` · ${rupiah(t.hargaBeli)}/${t.satuan}` : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
      <KoreksiSheet open={koreksi} onClose={() => setKoreksi(false)} barangId={b.id} stok={b.stok} satuan={b.satuan} />
    </Page>
  );
}

function KoreksiSheet({ open, onClose, barangId, stok, satuan }: { open: boolean; onClose: () => void; barangId: string; stok: number; satuan: string }) {
  const [nilai, setNilai] = useState(String(stok));
  const [alasan, setAlasan] = useState('Stok opname');
  const [err, setErr] = useState('');
  const { busy, run } = useSubmit();
  const toast = useToast();
  useEffect(() => {
    if (open) {
      setNilai(String(stok));
      setAlasan('Stok opname');
      setErr('');
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = parseAngka(nilai);
  const selisih = Number.isNaN(n) ? 0 : Math.round((n - stok) * 1000) / 1000;

  const simpan = () =>
    run(async () => {
      try {
        await koreksiStok(barangId, n, alasan);
        toast('sukses', 'Koreksi stok tersimpan.');
        onClose();
      } catch (e) {
        setErr((e as Error).message);
      }
    });

  return (
    <Sheet open={open} onClose={onClose} title="Koreksi Stok" footer={<button className="btn-primary w-full" disabled={busy} onClick={simpan}>Simpan Koreksi</button>}>
      <p className="mb-4 text-sm text-ink-600">Gunakan bila hasil hitung fisik berbeda dengan stok tercatat (rusak, hilang, salah catat). Selisih dicatat di riwayat.</p>
      <div className="space-y-4">
        <Field label="Stok fisik sebenarnya" error={err} htmlFor="stokFisik">
          <Stepper id="stokFisik" value={nilai} onChange={(v) => { setNilai(v); setErr(''); }} satuan={satuan} invalid={!!err} />
        </Field>
        <p className="rounded-2xl bg-bg p-3 text-sm">
          Tercatat {qty(stok, satuan)} → {Number.isNaN(n) ? '—' : qty(n, satuan)}{' '}
          <b className={selisih > 0 ? 'text-success-600' : selisih < 0 ? 'text-danger-600' : ''}>({selisih > 0 ? '+' : ''}{selisih} {satuan})</b>
        </p>
        <Field label="Alasan" htmlFor="alasan">
          <input id="alasan" className="input" value={alasan} onChange={(e) => setAlasan(e.target.value)} maxLength={80} />
        </Field>
      </div>
    </Sheet>
  );
}
