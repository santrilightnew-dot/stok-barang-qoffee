import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Loader2, Save } from 'lucide-react';
import { AppBar, Field, Kosong, Loading, Page, Stepper, parseAngka, useSubmit, useToast } from '../components/ui';
import { useBarang, useBarangById, useKategori } from '../data/hooks';
import { kodeBerikutnya, tambahBarang, ubahBarang, ValidasiError } from '../data/repo';
import { useAuth } from '../data/auth';

export const SATUAN = ['pcs', 'kg', 'gram', 'liter', 'ml', 'dus', 'pack', 'botol', 'sak', 'karung', 'lusin', 'kaleng'];
const KATEGORI_DEFAULT = ['Bahan Pokok', 'Minuman', 'Makanan', 'Roti & Kue', 'Bumbu', 'Kebersihan', 'Alat Tulis', 'Umum'];

type Form = { kode: string; nama: string; kategori: string; satuan: string; stokAwal: string; stokMinimum: string; lokasi: string; hargaBeli: string };

export default function BarangForm() {
  const { id } = useParams();
  const edit = Boolean(id);
  const b = useBarangById(id);
  const semua = useBarang();
  const kategori = [...new Set([...KATEGORI_DEFAULT, ...useKategori(semua)])];
  const nav = useNavigate();
  const toast = useToast();
  const { busy, run } = useSubmit();
  const [f, setF] = useState<Form | null>(edit ? null : { kode: '', nama: '', kategori: '', satuan: 'pcs', stokAwal: '0', stokMinimum: '0', lokasi: '', hargaBeli: '' });
  const [err, setErr] = useState<Record<string, string>>({});
  const { boleh } = useAuth();

  useEffect(() => {
    if (!edit) kodeBerikutnya().then((k) => setF((x) => (x && !x.kode ? { ...x, kode: k } : x)));
  }, [edit]);
  useEffect(() => {
    if (edit && b && !f)
      setF({
        kode: b.kode, nama: b.nama, kategori: b.kategori, satuan: b.satuan, stokAwal: String(b.stok),
        stokMinimum: String(b.stokMinimum), lokasi: b.lokasi, hargaBeli: b.hargaBeli != null ? String(b.hargaBeli) : '',
      });
  }, [edit, b, f]);

  if (!boleh('kelolaBarang')) return <Page><AppBar title={edit ? 'Edit Barang' : 'Tambah Barang'} /><Kosong judul="Akses terbatas" pesan="Hanya admin cabang atau pemilik yang dapat menambah dan mengubah barang." /></Page>;
  if (edit && b === null) return <Page><AppBar title="Edit Barang" /><Kosong judul="Barang tidak ditemukan" /></Page>;
  if (!f) return <Page><AppBar title={edit ? 'Edit Barang' : 'Tambah Barang'} /><Loading /></Page>;

  const set = (k: keyof Form) => (v: string) => {
    setF({ ...f, [k]: v });
    if (err[k]) setErr({ ...err, [k]: '' });
  };

  const simpan = (e: FormEvent) => {
    e.preventDefault();
    const e2: Record<string, string> = {};
    const min = parseAngka(f.stokMinimum);
    const awal = parseAngka(f.stokAwal);
    const harga = f.hargaBeli.trim() ? parseAngka(f.hargaBeli.replace(/\./g, '')) : undefined;
    if (!f.nama.trim()) e2.nama = 'Nama barang wajib diisi.';
    if (!f.kode.trim()) e2.kode = 'Kode barang wajib diisi.';
    if (!f.satuan.trim()) e2.satuan = 'Pilih satuan.';
    if (Number.isNaN(min) || min < 0) e2.stokMinimum = 'Isi angka 0 atau lebih.';
    if (!edit && (Number.isNaN(awal) || awal < 0)) e2.stokAwal = 'Isi angka 0 atau lebih.';
    if (harga !== undefined && (Number.isNaN(harga) || harga < 0)) e2.hargaBeli = 'Harga tidak valid.';
    setErr(e2);
    if (Object.values(e2).some(Boolean)) return toast('gagal', 'Periksa kembali isian yang ditandai merah.');

    run(async () => {
      try {
        const input = { kode: f.kode, nama: f.nama, kategori: f.kategori, satuan: f.satuan, stokMinimum: min, lokasi: f.lokasi, hargaBeli: harga };
        if (edit) {
          await ubahBarang(id!, input);
          toast('sukses', 'Perubahan barang disimpan.');
          nav(`/stok/${id}`, { replace: true });
        } else {
          const baru = await tambahBarang({ ...input, stokAwal: awal });
          toast('sukses', `${baru.nama} berhasil ditambahkan.`);
          nav(`/stok/${baru.id}`, { replace: true });
        }
      } catch (ex) {
        if (ex instanceof ValidasiError && ex.field) setErr({ [ex.field]: ex.message });
        toast('gagal', (ex as Error).message);
      }
    });
  };

  return (
    <Page>
      <AppBar title={edit ? 'Edit Barang' : 'Tambah Barang'} subtitle={edit ? b?.nama : 'Isi data barang baru'} />
      <form onSubmit={simpan} className="space-y-4 p-4" noValidate>
        <div className="card space-y-4 p-4">
          <div className="grid grid-cols-[1fr_1.6fr] gap-3">
            <Field label="Kode" error={err.kode} htmlFor="kode">
              <input id="kode" className={`input uppercase ${err.kode ? 'input-error' : ''}`} value={f.kode} onChange={(e) => set('kode')(e.target.value)} maxLength={20} />
            </Field>
            <Field label="Nama barang" error={err.nama} htmlFor="nama">
              <input id="nama" className={`input ${err.nama ? 'input-error' : ''}`} value={f.nama} onChange={(e) => set('nama')(e.target.value)} placeholder="mis. Gula Pasir" maxLength={60} autoFocus={!edit} />
            </Field>
          </div>
          <Field label="Kategori" htmlFor="kategori" hint="Pilih atau ketik kategori baru">
            <input id="kategori" className="input" list="daftar-kategori" value={f.kategori} onChange={(e) => set('kategori')(e.target.value)} placeholder="mis. Bahan Pokok" maxLength={30} />
            <datalist id="daftar-kategori">{kategori.map((k) => <option key={k} value={k} />)}</datalist>
          </Field>
          <Field label="Satuan" error={err.satuan} htmlFor="satuan">
            <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {SATUAN.map((s) => (
                <button type="button" key={s} onClick={() => set('satuan')(s)} className={`chip ${f.satuan === s ? 'border-primary-600 bg-primary-600 text-white' : 'border-line bg-white text-ink-600'}`} aria-pressed={f.satuan === s}>
                  {s}
                </button>
              ))}
            </div>
            <input id="satuan" className={`input mt-2 ${err.satuan ? 'input-error' : ''}`} value={f.satuan} onChange={(e) => set('satuan')(e.target.value)} placeholder="atau ketik satuan lain" maxLength={15} />
          </Field>
          <Field label="Lokasi penyimpanan" htmlFor="lokasi" opsional>
            <input id="lokasi" className="input" value={f.lokasi} onChange={(e) => set('lokasi')(e.target.value)} placeholder="mis. Rak A1, Gudang, Kulkas" maxLength={40} />
          </Field>
        </div>

        <div className="card space-y-4 p-4">
          {edit ? (
            <div className="rounded-2xl bg-primary-50 p-3 text-sm text-ink-600">
              Stok saat ini <b className="text-ink-900">{f.stokAwal} {f.satuan}</b>. Stok berubah lewat Barang Masuk, Barang Keluar, atau Koreksi Stok di halaman detail agar riwayat tetap akurat.
            </div>
          ) : (
            <Field label="Stok awal" error={err.stokAwal} hint="Dicatat sebagai transaksi barang masuk “Stok awal”." htmlFor="stokAwal">
              <Stepper id="stokAwal" value={f.stokAwal} onChange={set('stokAwal')} satuan={f.satuan} invalid={!!err.stokAwal} />
            </Field>
          )}
          <Field label="Batas minimum stok" error={err.stokMinimum} hint="Status KRITIS bila stok mencapai/di bawah angka ini. Isi 0 bila tidak dipantau." htmlFor="stokMinimum">
            <Stepper id="stokMinimum" value={f.stokMinimum} onChange={set('stokMinimum')} satuan={f.satuan} invalid={!!err.stokMinimum} />
          </Field>
          <Field label="Harga beli per satuan (Rp)" error={err.hargaBeli} htmlFor="hargaBeli" opsional>
            <input id="hargaBeli" inputMode="numeric" className={`input ${err.hargaBeli ? 'input-error' : ''}`} value={f.hargaBeli} onChange={(e) => set('hargaBeli')(e.target.value.replace(/[^0-9]/g, ''))} placeholder="mis. 14500" />
          </Field>
        </div>

        <button type="submit" className="btn-primary w-full" disabled={busy}>
          {busy ? <Loader2 className="size-5 animate-spin" /> : <Save className="size-5" />}
          {busy ? 'Menyimpan…' : edit ? 'Simpan Perubahan' : 'Simpan Barang'}
        </button>
      </form>
    </Page>
  );
}
