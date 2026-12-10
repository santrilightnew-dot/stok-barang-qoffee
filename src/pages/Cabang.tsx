import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, MapPin, Plus, Trash2 } from 'lucide-react';
import { AppBar, Field, Kosong, Loading, Page, Sheet, useKonfirmasi, useSubmit, useToast } from '../components/ui';
import { useAuth } from '../data/auth';
import { db, type Cabang as C } from '../data/db';
import { hapusCabang, tambahCabang, ubahCabang, ValidasiError } from '../data/repo';
import { usePengaturan } from '../data/hooks';
import { statusBarang, isKritis } from '../lib/status';

export default function Cabang() {
  const { cabang: aktif, gantiCabang, boleh } = useAuth();
  const p = usePengaturan();
  const toast = useToast();
  const [form, setForm] = useState<C | 'baru' | null>(null);
  // Ringkasan per cabang untuk perbandingan cepat
  const data = useLiveQuery(async () => {
    const [cabang, barang, pengguna] = await Promise.all([db.cabang.orderBy('nama').toArray(), db.barang.where('diarsipkan').equals(0).toArray(), db.pengguna.toArray()]);
    return { cabang, barang, pengguna };
  }, []);

  if (!boleh('kelolaCabang')) return <Page><AppBar title="Kelola Cabang" /><Kosong judul="Akses terbatas" pesan="Hanya pemilik yang dapat mengelola cabang." /></Page>;
  if (!data || !p) return <Page><AppBar title="Kelola Cabang" /><Loading /></Page>;

  return (
    <Page>
      <AppBar title="Kelola Cabang" subtitle={`${data.cabang.length} cabang`} back="/profil" />
      <div className="space-y-3 p-4 pb-28">
        {data.cabang.map((c) => {
          const barang = data.barang.filter((b) => b.cabangId === c.id);
          const kritis = barang.filter((b) => isKritis(statusBarang(b, p.ambangHampirPersen))).length;
          const staf = data.pengguna.filter((u) => u.cabangId === c.id).length;
          const ini = c.id === aktif.id;
          return (
            <div key={c.id} className={`card p-4 ${ini ? 'border-primary-500' : ''}`}>
              <button className="flex w-full items-start gap-3 text-left" onClick={() => setForm(c)} aria-label={`Edit ${c.nama}`}>
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary-50 text-primary-600"><MapPin className="size-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 font-semibold">{c.nama}{ini && <span className="rounded-full bg-primary-600 px-2 text-[11px] text-white">Aktif</span>}</span>
                  <span className="block truncate text-xs text-ink-400">{c.alamat || 'Alamat belum diisi'}</span>
                </span>
              </button>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-bg p-2"><b className="block font-display text-base">{barang.length}</b>barang</div>
                <div className={`rounded-xl p-2 ${kritis ? 'bg-danger-100 text-danger-600' : 'bg-success-100 text-success-600'}`}><b className="block font-display text-base">{kritis}</b>kritis</div>
                <div className="rounded-xl bg-bg p-2"><b className="block font-display text-base">{staf}</b>pengguna</div>
              </div>
              {!ini && (
                <button className="btn-ghost mt-3 min-h-11 w-full text-sm" onClick={() => { gantiCabang(c.id); toast('sukses', `Pindah ke ${c.nama}.`); }}>
                  <Check className="size-4" /> Buka cabang ini
                </button>
              )}
            </div>
          );
        })}
      </div>
      <button className="btn-primary fixed bottom-[max(env(safe-area-inset-bottom),20px)] left-1/2 z-30 -translate-x-1/2 whitespace-nowrap px-6 shadow-lg" onClick={() => setForm('baru')}>
        <Plus className="size-5" /> Tambah Cabang
      </button>
      <FormCabang item={form} onClose={() => setForm(null)} />
    </Page>
  );
}

function FormCabang({ item, onClose }: { item: C | 'baru' | null; onClose: () => void }) {
  const [nama, setNama] = useState('');
  const [alamat, setAlamat] = useState('');
  const [err, setErr] = useState('');
  const toast = useToast();
  const konfirmasi = useKonfirmasi();
  const { busy, run } = useSubmit();
  useEffect(() => {
    if (!item) return;
    setErr('');
    setNama(item === 'baru' ? '' : item.nama);
    setAlamat(item === 'baru' ? '' : item.alamat);
  }, [item]);

  const simpan = () =>
    run(async () => {
      try {
        if (item === 'baru') await tambahCabang(nama, alamat);
        else if (item) await ubahCabang(item.id, nama, alamat);
        toast('sukses', item === 'baru' ? `Cabang ${nama.trim()} ditambahkan.` : 'Cabang disimpan.');
        onClose();
      } catch (e) {
        if (e instanceof ValidasiError && e.field) setErr(e.message);
        toast('gagal', (e as Error).message);
      }
    });

  const hapus = async () => {
    if (!item || item === 'baru') return;
    if (!(await konfirmasi({ judul: `Hapus ${item.nama}?`, pesan: 'Cabang hanya bisa dihapus bila belum memiliki barang, transaksi, atau pengguna.', ok: 'Hapus', bahaya: true }))) return;
    try {
      await hapusCabang(item.id);
      toast('sukses', `${item.nama} dihapus.`);
      onClose();
    } catch (e) {
      toast('gagal', (e as Error).message);
    }
  };

  return (
    <Sheet
      open={!!item}
      onClose={onClose}
      title={item === 'baru' ? 'Tambah Cabang' : 'Edit Cabang'}
      footer={
        <div className="flex gap-3">
          {item && item !== 'baru' && <button className="icon-btn size-12 shrink-0 rounded-full bg-danger-100 text-danger-600" onClick={hapus} aria-label="Hapus cabang"><Trash2 className="size-5" /></button>}
          <button className="btn-primary flex-1" disabled={busy} onClick={simpan}>Simpan</button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="Nama cabang" error={err} htmlFor="c-nama">
          <input id="c-nama" className={`input ${err ? 'input-error' : ''}`} value={nama} onChange={(e) => { setNama(e.target.value); setErr(''); }} placeholder="mis. Cabang Timur" maxLength={40} />
        </Field>
        <Field label="Alamat" htmlFor="c-alamat" opsional>
          <input id="c-alamat" className="input" value={alamat} onChange={(e) => setAlamat(e.target.value)} maxLength={80} />
        </Field>
        {item === 'baru' && <p className="text-xs text-ink-400">Setelah dibuat, buka cabang lalu tambahkan barangnya. Tambahkan admin/staf cabang di Kelola Pengguna.</p>}
      </div>
    </Sheet>
  );
}
