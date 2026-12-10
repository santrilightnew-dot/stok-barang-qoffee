import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, Loader2, Plus } from 'lucide-react';
import { AppBar, Field, Kosong, Loading, Page, Stepper, parseAngka, useSubmit, useToast } from '../components/ui';
import { BarangPicker } from '../components/BarangPicker';
import { IlusKeluar, IlusMasuk } from '../components/Illustrations';
import { useBarang } from '../data/hooks';
import { catatTransaksi, ValidasiError } from '../data/repo';
import { bulat, qty, toLocalInput } from '../lib/format';

const KEPERLUAN = ['Penjualan', 'Pemakaian', 'Rusak / Kedaluwarsa', 'Retur ke supplier', 'Lainnya'];

export default function TransaksiForm({ jenis }: { jenis: 'masuk' | 'keluar' }) {
  const masuk = jenis === 'masuk';
  const barang = useBarang();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const { busy, run } = useSubmit();

  const kosong = () => ({
    barangId: sp.get('barang') ?? '',
    jumlah: sp.get('jumlah') ?? '',
    waktu: toLocalInput(),
    harga: '',
    pemasok: '',
    keperluan: 'Penjualan',
    keterangan: sp.get('ket') ?? '',
  });
  const [f, setF] = useState(kosong);
  const [err, setErr] = useState<Record<string, string>>({});
  const [lanjut, setLanjut] = useState(false);

  // Form baru tiap pindah Masuk ↔ Keluar
  useEffect(() => {
    setF(kosong());
    setErr({});
  }, [jenis]); // eslint-disable-line react-hooks/exhaustive-deps

  const b = barang?.find((x) => x.id === f.barangId);
  const n = parseAngka(f.jumlah);
  const valid = !Number.isNaN(n) && n > 0;
  const stokBaru = b && valid ? bulat(masuk ? b.stok + n : b.stok - n) : undefined;
  const melebihi = !masuk && b && valid && n > b.stok;

  const set = (k: keyof typeof f) => (v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    if (err[k]) setErr((e) => ({ ...e, [k]: '' }));
  };

  const simpan = (e: FormEvent) => {
    e.preventDefault();
    const e2: Record<string, string> = {};
    if (!b) e2.barang = 'Pilih barang terlebih dahulu.';
    if (!valid) e2.jumlah = 'Jumlah harus lebih dari 0.';
    else if (melebihi) e2.jumlah = `Stok ${b!.nama} hanya ${qty(b!.stok, b!.satuan)}. Kurangi jumlah keluar.`;
    if (!f.waktu) e2.waktu = 'Tanggal wajib diisi.';
    else if (new Date(f.waktu).getTime() > Date.now() + 5 * 60_000) e2.waktu = 'Tanggal tidak boleh di masa depan.';
    const harga = f.harga ? Number(f.harga) : undefined;
    if (!masuk && !f.keperluan) e2.keperluan = 'Pilih keperluan.';
    setErr(e2);
    if (Object.keys(e2).length) return toast('gagal', Object.values(e2)[0]);

    run(async () => {
      try {
        const t = await catatTransaksi(b!.id, jenis, n, {
          waktu: new Date(f.waktu).toISOString(),
          hargaBeli: masuk ? harga : undefined,
          pemasok: masuk ? f.pemasok : undefined,
          keperluan: masuk ? undefined : f.keperluan,
          keterangan: f.keterangan,
        });
        toast('sukses', `${masuk ? 'Barang masuk' : 'Barang keluar'} tercatat. Stok ${t.namaBarang} sekarang ${qty(t.stokSetelah, t.satuan)}.`);
        if (lanjut) {
          setF({ ...kosong(), barangId: '', jumlah: '', keterangan: '' });
          setErr({});
        } else nav(-1);
      } catch (ex) {
        if (ex instanceof ValidasiError && ex.field) setErr({ [ex.field]: ex.message });
        toast('gagal', (ex as Error).message);
      }
    });
  };

  const title = masuk ? 'Barang Masuk' : 'Barang Keluar';
  if (!barang) return <Page><AppBar title={title} tone={masuk ? 'success' : 'orange'} /><Loading /></Page>;

  return (
    <Page>
      <AppBar title={title} subtitle={masuk ? 'Catat barang masuk · stok bertambah' : 'Catat barang keluar · stok berkurang'} tone={masuk ? 'success' : 'orange'} />
      {barang.length === 0 ? (
        <Kosong judul="Belum ada barang" pesan="Tambahkan barang dulu sebelum mencatat transaksi." aksi={<Link to="/stok/baru" className="btn-primary"><Plus className="size-5" /> Tambah Barang</Link>} />
      ) : (
        <form onSubmit={simpan} className="space-y-4 p-4" noValidate>
          <div className="card space-y-4 p-4">
            <Field label="Nama barang" error={err.barang} htmlFor="pilih-barang">
              <BarangPicker id="pilih-barang" barang={barang} value={f.barangId} onChange={(x) => set('barangId')(x.id)} invalid={!!err.barang} />
            </Field>
            <Field label={`Jumlah barang ${jenis}`} error={err.jumlah} htmlFor="jumlah" hint={b ? `Satuan: ${b.satuan}` : undefined}>
              <Stepper id="jumlah" value={f.jumlah} onChange={set('jumlah')} satuan={b?.satuan} invalid={!!err.jumlah || !!melebihi} />
            </Field>

            {b && (
              <div className={`flex items-center gap-3 rounded-2xl p-3 ${melebihi ? 'bg-danger-100' : masuk ? 'bg-success-100' : 'bg-orange-100'}`}>
                {masuk ? <IlusMasuk className="h-10 w-12 shrink-0" /> : <IlusKeluar className="h-10 w-12 shrink-0" />}
                <div className="text-sm">
                  <p className="text-ink-600">Stok {b.nama}</p>
                  <p className="flex flex-wrap items-center gap-1.5 font-display text-lg font-bold">
                    {qty(b.stok, b.satuan)} <ArrowRight className="size-4" />
                    <span className={melebihi ? 'text-danger-600' : masuk ? 'text-success-600' : 'text-orange-600'}>
                      {stokBaru !== undefined ? qty(stokBaru, b.satuan) : '…'}
                    </span>
                  </p>
                  {melebihi && <p className="text-xs font-semibold text-danger-600">Melebihi stok tersedia</p>}
                </div>
              </div>
            )}

            <Field label="Tanggal & jam" error={err.waktu} htmlFor="waktu">
              <input id="waktu" type="datetime-local" className={`input ${err.waktu ? 'input-error' : ''}`} value={f.waktu} max={toLocalInput()} onChange={(e) => set('waktu')(e.target.value)} />
            </Field>
          </div>

          <div className="card space-y-4 p-4">
            {masuk ? (
              <>
                <Field label={`Harga beli per ${b?.satuan ?? 'satuan'} (Rp)`} htmlFor="harga" opsional>
                  <input id="harga" inputMode="numeric" className="input" value={f.harga} onChange={(e) => set('harga')(e.target.value.replace(/[^0-9]/g, ''))} placeholder={b?.hargaBeli ? String(b.hargaBeli) : 'mis. 14500'} />
                </Field>
                <Field label="Supplier" htmlFor="pemasok" opsional>
                  <input id="pemasok" className="input" value={f.pemasok} onChange={(e) => set('pemasok')(e.target.value)} placeholder="mis. Toko Jaya" maxLength={50} />
                </Field>
              </>
            ) : (
              <Field label="Keperluan" error={err.keperluan}>
                <div className="flex flex-wrap gap-2">
                  {KEPERLUAN.map((k) => (
                    <button type="button" key={k} onClick={() => set('keperluan')(k)} className={`chip ${f.keperluan === k ? 'border-orange-600 bg-orange-600 text-white' : 'border-line bg-white text-ink-600'}`} aria-pressed={f.keperluan === k}>
                      {k}
                    </button>
                  ))}
                </div>
              </Field>
            )}
            <Field label="Keterangan" htmlFor="keterangan" opsional>
              <textarea id="keterangan" rows={2} className="input py-3" value={f.keterangan} onChange={(e) => set('keterangan')(e.target.value)} placeholder="Catatan tambahan" maxLength={120} />
            </Field>
          </div>

          <label className="flex min-h-11 cursor-pointer items-center gap-3 px-1 text-sm text-ink-600">
            <input type="checkbox" className="size-5 accent-primary-600" checked={lanjut} onChange={(e) => setLanjut(e.target.checked)} />
            Tetap di halaman ini untuk input berikutnya
          </label>

          <button type="submit" className={`${masuk ? 'btn-success' : 'btn-orange'} w-full`} disabled={busy || !!melebihi}>
            {busy ? <Loader2 className="size-5 animate-spin" /> : <Check className="size-5" />}
            {busy ? 'Menyimpan…' : `Simpan ${title}`}
          </button>
        </form>
      )}
    </Page>
  );
}
