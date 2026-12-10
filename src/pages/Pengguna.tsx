import { useEffect, useState } from 'react';
import { Plus, ShieldCheck, Trash2, UserRound } from 'lucide-react';
import { AppBar, Field, Kosong, Loading, Page, Sheet, useKonfirmasi, useSubmit, useToast } from '../components/ui';
import { useAuth } from '../data/auth';
import { useCabangSemua, usePenggunaSemua } from '../data/hooks';
import { ATURAN_SANDI, AWAN, hapusPengguna, LABEL_SANDI, PERAN_DESK, PERAN_LABEL, tambahPengguna, ubahPengguna, ValidasiError } from '../data/repo';
import type { Pengguna as P, Peran } from '../data/db';

const WARNA: Record<Peran, string> = {
  pemilik: 'bg-primary-50 text-primary-600',
  admin: 'bg-purple-100 text-purple-600',
  staf: 'bg-success-100 text-success-600',
};

export default function Pengguna() {
  const { pengguna: saya, boleh } = useAuth();
  const list = usePenggunaSemua();
  const cabang = useCabangSemua();
  const [form, setForm] = useState<P | 'baru' | null>(null);

  if (!boleh('kelolaPengguna')) return <Page><AppBar title="Kelola Pengguna" /><Kosong judul="Akses terbatas" pesan="Hanya pemilik yang dapat mengelola pengguna." /></Page>;
  if (!list || !cabang) return <Page><AppBar title="Kelola Pengguna" /><Loading /></Page>;

  const namaCabang = (id?: string) => (id ? cabang.find((c) => c.id === id)?.nama ?? '(cabang dihapus)' : 'Semua cabang');
  const urut = [...list].sort((a, b) => a.peran.localeCompare(b.peran) || a.nama.localeCompare(b.nama, 'id'));

  return (
    <Page>
      <AppBar title="Kelola Pengguna" subtitle={`${list.length} akun`} back="/profil" />
      <div className="space-y-3 p-4 pb-28">
        <div className="space-y-1 rounded-2xl bg-primary-50 p-3 text-xs text-ink-600">
          {(Object.keys(PERAN_LABEL) as Peran[]).map((r) => (
            <p key={r}><b className="text-ink-900">{PERAN_LABEL[r]}:</b> {PERAN_DESK[r]}</p>
          ))}
        </div>
        {urut.map((u) => (
          <button key={u.id} className={`card flex w-full items-center gap-3 p-4 text-left ${u.aktif ? '' : 'opacity-60'}`} onClick={() => setForm(u)}>
            <span className={`grid size-12 shrink-0 place-items-center rounded-full font-display text-lg font-bold ${WARNA[u.peran]}`}>{u.nama.charAt(0).toUpperCase()}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="truncate font-semibold">{u.nama}</span>
                {u.id === saya.id && <span className="rounded-full bg-bg px-2 text-[11px] font-semibold text-ink-600">Anda</span>}
                {!u.aktif && <span className="rounded-full bg-danger-100 px-2 text-[11px] font-semibold text-danger-600">Nonaktif</span>}
              </span>
              <span className="block truncate text-xs text-ink-400">@{u.username} · {namaCabang(u.cabangId)}</span>
            </span>
            <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${WARNA[u.peran]}`}>{PERAN_LABEL[u.peran]}</span>
          </button>
        ))}
      </div>
      <button className="btn-primary fixed bottom-[max(env(safe-area-inset-bottom),20px)] left-1/2 z-30 -translate-x-1/2 whitespace-nowrap px-6 shadow-lg" onClick={() => setForm('baru')}>
        <Plus className="size-5" /> Tambah Pengguna
      </button>
      <FormPengguna item={form} onClose={() => setForm(null)} sayaId={saya.id} />
    </Page>
  );
}

function FormPengguna({ item, onClose, sayaId }: { item: P | 'baru' | null; onClose: () => void; sayaId: string }) {
  const cabang = useCabangSemua() ?? [];
  const toast = useToast();
  const konfirmasi = useKonfirmasi();
  const { busy, run } = useSubmit();
  const baru = item === 'baru';
  const [f, setF] = useState({ nama: '', username: '', pin: '', peran: 'staf' as Peran, cabangId: '', aktif: true });
  const [err, setErr] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!item) return;
    setErr({});
    setF(item === 'baru'
      ? { nama: '', username: '', pin: '', peran: 'staf', cabangId: cabang[0]?.id ?? '', aktif: true }
      : { nama: item.nama, username: item.username, pin: '', peran: item.peran, cabangId: item.cabangId ?? cabang[0]?.id ?? '', aktif: !!item.aktif });
  }, [item]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setF({ ...f, [k]: v });
    setErr({});
  };

  const simpan = () =>
    run(async () => {
      try {
        if (baru) await tambahPengguna(f);
        else if (item) await ubahPengguna(item.id, f);
        toast('sukses', baru ? `Akun ${f.nama} dibuat.` : 'Perubahan akun disimpan.');
        onClose();
      } catch (e) {
        if (e instanceof ValidasiError && e.field) setErr({ [e.field]: e.message });
        toast('gagal', (e as Error).message);
      }
    });

  const hapus = async () => {
    if (!item || item === 'baru') return;
    if (!(await konfirmasi({ judul: `Hapus akun ${item.nama}?`, pesan: 'Akun tidak bisa masuk lagi. Riwayat transaksi yang dicatatnya tetap tersimpan.', ok: 'Hapus', bahaya: true }))) return;
    try {
      await hapusPengguna(item.id);
      toast('sukses', `Akun ${item.nama} dihapus.`);
      onClose();
    } catch (e) {
      toast('gagal', (e as Error).message);
    }
  };

  return (
    <Sheet
      open={!!item}
      onClose={onClose}
      title={baru ? 'Tambah Pengguna' : 'Edit Pengguna'}
      footer={
        <div className="flex gap-3">
          {!baru && item && item.id !== sayaId && (
            <button className="icon-btn size-12 shrink-0 rounded-full bg-danger-100 text-danger-600" onClick={hapus} aria-label="Hapus pengguna"><Trash2 className="size-5" /></button>
          )}
          <button className="btn-primary flex-1" disabled={busy} onClick={simpan}>Simpan</button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="Nama" error={err.nama} htmlFor="u-nama">
          <div className="relative">
            <UserRound className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-400" />
            <input id="u-nama" className={`input pl-12 ${err.nama ? 'input-error' : ''}`} value={f.nama} onChange={(e) => set('nama', e.target.value)} maxLength={40} />
          </div>
        </Field>
        <Field label="Username" error={err.username} htmlFor="u-user" hint="Huruf kecil/angka, mis. andi.timur">
          <input id="u-user" autoCapitalize="none" disabled={AWAN && !baru} className={`input ${err.username ? 'input-error' : ''} disabled:opacity-60`} value={f.username} onChange={(e) => set('username', e.target.value.toLowerCase())} maxLength={20} />
        </Field>
        <Field label={baru ? `${LABEL_SANDI} (${ATURAN_SANDI})` : `${LABEL_SANDI} baru`} error={err.pin} htmlFor="u-pin" hint={baru ? 'Berikan ke pengguna ini untuk masuk.' : `Kosongkan bila tidak ingin mengubah ${LABEL_SANDI.toLowerCase()}.`}>
          <input id="u-pin" type="password" autoComplete="new-password" inputMode={AWAN ? undefined : 'numeric'} className={`input ${AWAN ? '' : 'tracking-[0.3em]'} ${err.pin ? 'input-error' : ''}`} value={f.pin} onChange={(e) => set('pin', AWAN ? e.target.value.slice(0, 72) : e.target.value.replace(/\D/g, '').slice(0, 6))} />
        </Field>
        <Field label="Peran">
          <div className="space-y-2">
            {(Object.keys(PERAN_LABEL) as Peran[]).map((r) => (
              <button key={r} type="button" onClick={() => set('peran', r)} className={`flex w-full items-start gap-3 rounded-2xl border-2 p-3 text-left ${f.peran === r ? 'border-primary-600 bg-primary-50' : 'border-line'}`} aria-pressed={f.peran === r}>
                <ShieldCheck className={`mt-0.5 size-5 shrink-0 ${f.peran === r ? 'text-primary-600' : 'text-ink-400'}`} />
                <span>
                  <span className="block font-semibold">{PERAN_LABEL[r]}</span>
                  <span className="block text-xs text-ink-600">{PERAN_DESK[r]}</span>
                </span>
              </button>
            ))}
          </div>
        </Field>
        {f.peran !== 'pemilik' && (
          <Field label="Cabang" error={err.cabangId} htmlFor="u-cabang">
            <select id="u-cabang" className={`input ${err.cabangId ? 'input-error' : ''}`} value={f.cabangId} onChange={(e) => set('cabangId', e.target.value)}>
              {cabang.map((c) => <option key={c.id} value={c.id}>{c.nama}</option>)}
            </select>
          </Field>
        )}
        {!baru && (
          <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
            <input type="checkbox" className="size-5 accent-primary-600" checked={f.aktif} onChange={(e) => set('aktif', e.target.checked)} />
            Akun aktif (boleh masuk)
          </label>
        )}
      </div>
    </Sheet>
  );
}
