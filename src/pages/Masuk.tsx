import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Building2, KeyRound, Loader2, LogIn, Store, UserRound } from 'lucide-react';
import { IlusGudang } from '../components/Illustrations';
import { Field, useSubmit, useToast } from '../components/ui';
import { simpanSesiAwal, useLogin } from '../data/auth';
import { useCabangSemua, usePengaturan, usePenggunaSemua } from '../data/hooks';
import { AKUN_CONTOH, ATURAN_SANDI, AWAN, LABEL_SANDI, PERAN_LABEL, isiDataContoh, masuk, setupAwal, ValidasiError } from '../data/repo';
import type { Pengguna } from '../data/db';
import { uid } from '../lib/format';

function Hero({ kecil }: { kecil?: boolean }) {
  return (
    <div className={`relative overflow-hidden rounded-b-[40px] bg-gradient-to-br from-primary-700 to-primary-500 px-6 text-white ${kecil ? 'pt-10 pb-6' : 'pt-14 pb-10'}`}>
      <div className="absolute -top-16 -right-10 size-56 rounded-full bg-white/10" aria-hidden />
      <h1 className="relative font-display text-3xl leading-tight font-bold">Manajemen<br />Stok Barang</h1>
      <p className="relative mt-1 font-display italic">Kelola stok, lebih mudah!</p>
      {!kecil && <IlusGudang className="relative mx-auto mt-6 h-40 w-full max-w-xs" />}
    </div>
  );
}

/** Penyiapan pertama kali: buat usaha, cabang pertama, dan akun pemilik. */
export function Sambutan() {
  const [mode, setMode] = useState<'pilih' | 'baru'>('pilih');
  const toast = useToast();
  const { busy, run } = useSubmit();
  const [f, setF] = useState({ namaUsaha: '', namaCabang: 'Cabang Utama', namaPemilik: '', username: '', pin: '', pin2: '', contoh: false });
  const [err, setErr] = useState<Record<string, string>>({});
  const set = (k: Exclude<keyof typeof f, 'contoh'>) => (v: string) => {
    setF({ ...f, [k]: v });
    setErr({ ...err, [k]: '' });
  };

  const contoh = () =>
    run(async () => {
      try {
        await isiDataContoh('Toko Berkah');
        toast('sukses', 'Data contoh dimuat. Pilih akun untuk masuk.');
      } catch (e) {
        toast('gagal', (e as Error).message);
      }
    });

  const buat = (e: FormEvent) => {
    e.preventDefault();
    if (f.pin !== f.pin2) return setErr({ pin2: `Konfirmasi ${LABEL_SANDI.toLowerCase()} tidak sama.` });
    run(async () => {
      try {
        // Simpan sesi lebih dulu: aplikasi langsung masuk begitu penyiapan tersimpan.
        if (AWAN) await setupAwal(f, undefined, simpanSesiAwal);
        else {
          const id = uid();
          simpanSesiAwal(id);
          await setupAwal(f, id);
        }
        toast('sukses', 'Siap digunakan. Tambahkan barang pertama Anda.');
      } catch (ex) {
        if (ex instanceof ValidasiError && ex.field) setErr({ [ex.field]: ex.message });
        toast('gagal', (ex as Error).message);
      }
    });
  };

  if (mode === 'pilih')
    return (
      <div className="flex min-h-dvh flex-col">
        <Hero />
        <div className="flex flex-1 flex-col gap-4 p-6">
          <p className="text-sm text-ink-600">
            Kelola stok untuk satu atau banyak cabang, dengan akun terpisah untuk pemilik, admin cabang, dan staf.{' '}
            {AWAN ? 'Data tersimpan online sehingga bisa dipakai bersama dari banyak HP.' : 'Data disimpan di perangkat ini.'}
          </p>
          <button className="btn-primary" disabled={busy} onClick={() => setMode('baru')}>
            <Store className="size-5" /> Mulai Usaha Baru
          </button>
          {!AWAN && (
            <>
              <button className="btn-ghost" disabled={busy} onClick={contoh}>
                {busy ? <Loader2 className="size-5 animate-spin" /> : null} Coba dengan Data Contoh
              </button>
              <p className="text-center text-xs text-ink-400">Data contoh berisi 2 cabang dan 3 akun. Bisa dihapus kapan saja di Profil.</p>
            </>
          )}
          {AWAN && <p className="text-center text-xs text-ink-400">Penyiapan ini hanya dilakukan sekali oleh pemilik usaha.</p>}
        </div>
      </div>
    );

  return (
    <div className="min-h-dvh">
      <Hero kecil />
      <form onSubmit={buat} className="space-y-4 p-5" noValidate>
        <button type="button" className="flex min-h-11 items-center gap-1 text-sm font-semibold text-primary-600" onClick={() => setMode('pilih')}>
          <ArrowLeft className="size-4" /> Kembali
        </button>
        <div className="card space-y-4 p-4">
          <h2 className="flex items-center gap-2 font-display font-bold"><Building2 className="size-5 text-primary-600" /> Usaha</h2>
          <Field label="Nama usaha" error={err.namaUsaha} htmlFor="namaUsaha">
            <input id="namaUsaha" className={`input ${err.namaUsaha ? 'input-error' : ''}`} value={f.namaUsaha} onChange={(e) => set('namaUsaha')(e.target.value)} placeholder="mis. Warung Berkah" maxLength={50} autoFocus />
          </Field>
          <Field label="Nama cabang pertama" error={err.namaCabang} htmlFor="namaCabang" hint="Cabang lain bisa ditambahkan nanti di Profil.">
            <input id="namaCabang" className={`input ${err.namaCabang ? 'input-error' : ''}`} value={f.namaCabang} onChange={(e) => set('namaCabang')(e.target.value)} maxLength={40} />
          </Field>
        </div>
        <div className="card space-y-4 p-4">
          <h2 className="flex items-center gap-2 font-display font-bold"><UserRound className="size-5 text-primary-600" /> Akun Pemilik</h2>
          <Field label="Nama Anda" error={err.namaPemilik} htmlFor="namaPemilik">
            <input id="namaPemilik" className={`input ${err.namaPemilik ? 'input-error' : ''}`} value={f.namaPemilik} onChange={(e) => set('namaPemilik')(e.target.value)} maxLength={40} />
          </Field>
          <Field label="Username" error={err.username} htmlFor="username" hint="Huruf kecil/angka, mis. budi">
            <input id="username" autoCapitalize="none" className={`input ${err.username ? 'input-error' : ''}`} value={f.username} onChange={(e) => set('username')(e.target.value.toLowerCase())} maxLength={20} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`${LABEL_SANDI} (${ATURAN_SANDI})`} error={err.pin} htmlFor="pin">
              <input id="pin" type="password" autoComplete="new-password" inputMode={AWAN ? undefined : 'numeric'} className={`input ${AWAN ? '' : 'tracking-[0.3em]'} ${err.pin ? 'input-error' : ''}`} value={f.pin} onChange={(e) => set('pin')(saring(e.target.value))} />
            </Field>
            <Field label={`Ulangi ${LABEL_SANDI.toLowerCase()}`} error={err.pin2} htmlFor="pin2">
              <input id="pin2" type="password" autoComplete="new-password" inputMode={AWAN ? undefined : 'numeric'} className={`input ${AWAN ? '' : 'tracking-[0.3em]'} ${err.pin2 ? 'input-error' : ''}`} value={f.pin2} onChange={(e) => set('pin2')(saring(e.target.value))} />
            </Field>
          </div>
        </div>
        {AWAN && (
          <label className="card flex items-start gap-3 p-4 text-sm">
            <input type="checkbox" className="mt-0.5 size-5 accent-primary-600" checked={f.contoh} onChange={(e) => setF({ ...f, contoh: e.target.checked })} />
            <span><b>Isi contoh barang</b><br /><span className="text-ink-400">8 barang contoh (gula, kopi, susu, …) untuk mencoba. Bisa dihapus nanti di Profil.</span></span>
          </label>
        )}
        <button type="submit" className="btn-primary w-full" disabled={busy}>
          {busy ? <Loader2 className="size-5 animate-spin" /> : null} Simpan & Mulai
        </button>
      </form>
    </div>
  );
}

/** PIN hanya angka (mode perangkat); kata sandi bebas (mode online). */
const saring = (v: string) => (AWAN ? v.slice(0, 72) : v.replace(/\D/g, '').slice(0, 6));

/** Layar masuk mode online: username + kata sandi (daftar akun tidak ditampilkan demi keamanan). */
function MasukAwan() {
  const p = usePengaturan();
  const login = useLogin();
  const nav = useNavigate();
  const toast = useToast();
  const { busy, run } = useSubmit();
  const [f, setF] = useState({ username: '', sandi: '' });
  const [err, setErr] = useState<Record<string, string>>({});

  const kirim = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      try {
        const u = await masuk(f.username, f.sandi);
        toast('sukses', `Selamat datang, ${u.nama}!`);
        nav('/', { replace: true });
        login(u);
      } catch (ex) {
        const field = ex instanceof ValidasiError && ex.field === 'username' ? 'username' : 'sandi';
        setErr({ [field]: (ex as Error).message });
        setF((x) => ({ ...x, sandi: '' }));
      }
    });
  };

  return (
    <div className="min-h-dvh">
      <Hero kecil />
      <form onSubmit={kirim} className="space-y-4 p-5" noValidate>
        <div>
          <p className="text-xs font-semibold tracking-wide text-ink-400 uppercase">{p?.namaUsaha}</p>
          <h2 className="mt-1 font-display text-xl font-bold">Masuk ke akun Anda</h2>
        </div>
        <Field label="Username" error={err.username} htmlFor="m-user">
          <div className="relative">
            <UserRound className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-400" />
            <input id="m-user" autoCapitalize="none" autoComplete="username" autoFocus className={`input pl-12 ${err.username ? 'input-error' : ''}`} value={f.username} onChange={(e) => { setF({ ...f, username: e.target.value.toLowerCase().trim() }); setErr({}); }} placeholder="mis. budi" />
          </div>
        </Field>
        <Field label="Kata sandi" error={err.sandi} htmlFor="m-sandi">
          <div className="relative">
            <KeyRound className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-400" />
            <input id="m-sandi" type="password" autoComplete="current-password" className={`input pl-12 ${err.sandi ? 'input-error' : ''}`} value={f.sandi} onChange={(e) => { setF({ ...f, sandi: e.target.value }); setErr({}); }} />
          </div>
        </Field>
        <button type="submit" className="btn-primary w-full" disabled={busy || !f.username || !f.sandi}>
          {busy ? <Loader2 className="size-5 animate-spin" /> : <LogIn className="size-5" />} Masuk
        </button>
        <p className="text-center text-xs text-ink-400">Belum punya akun atau lupa kata sandi? Minta pemilik membuatkan / mengatur ulang di menu Pengguna.</p>
      </form>
    </div>
  );
}

/** Layar masuk: pilih akun lalu masukkan PIN. */
export function Masuk() {
  return AWAN ? <MasukAwan /> : <MasukLokal />;
}

function MasukLokal() {
  const pengguna = usePenggunaSemua();
  const cabang = useCabangSemua();
  const p = usePengaturan();
  const login = useLogin();
  const nav = useNavigate();
  const toast = useToast();
  const { busy, run } = useSubmit();
  const [pilih, setPilih] = useState<Pengguna | null>(null);
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');

  const aktif = (pengguna ?? []).filter((x) => x.aktif);
  const namaCabang = (id?: string) => (id ? cabang?.find((c) => c.id === id)?.nama ?? '-' : 'Semua cabang');

  const kirim = (e: FormEvent) => {
    e.preventDefault();
    if (!pilih) return;
    run(async () => {
      try {
        const u = await masuk(pilih.username, pin);
        toast('sukses', `Selamat datang, ${u.nama}!`);
        // Selalu mulai dari Beranda, bukan halaman terakhir pengguna sebelumnya.
        nav('/', { replace: true });
        login(u);
      } catch (ex) {
        setErr((ex as Error).message);
        setPin('');
      }
    });
  };

  return (
    <div className="min-h-dvh">
      <Hero kecil />
      <div className="p-5">
        <p className="text-xs font-semibold tracking-wide text-ink-400 uppercase">{p?.namaUsaha}</p>
        {!pilih ? (
          <>
            <h2 className="mt-1 font-display text-xl font-bold">Siapa yang masuk?</h2>
            <div className="mt-4 space-y-3">
              {aktif.map((u) => (
                <button key={u.id} className="card flex w-full items-center gap-3 p-4 text-left transition active:scale-[0.99]" onClick={() => { setPilih(u); setPin(''); setErr(''); }}>
                  <span className="grid size-12 shrink-0 place-items-center rounded-full bg-primary-50 font-display text-lg font-bold text-primary-600">{u.nama.charAt(0).toUpperCase()}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{u.nama}</span>
                    <span className="block truncate text-xs text-ink-400">@{u.username} · {PERAN_LABEL[u.peran]} · {namaCabang(u.cabangId)}</span>
                  </span>
                  <LogIn className="size-5 text-ink-400" />
                </button>
              ))}
            </div>
            {p?.dataContoh && (
              <div className="mt-5 rounded-2xl bg-warning-100 p-4 text-sm">
                <p className="font-semibold">Akun data contoh:</p>
                <ul className="mt-1 space-y-0.5 text-ink-600">
                  {AKUN_CONTOH.map((a) => (
                    <li key={a.username}>@{a.username} — PIN <b>{a.pin}</b> ({PERAN_LABEL[a.peran]}{a.cabang ? `, ${a.cabang}` : ''})</li>
                  ))}
                </ul>
              </div>
            )}
          </>
        ) : (
          <form onSubmit={kirim} className="mt-2 space-y-4">
            <button type="button" className="flex min-h-11 items-center gap-1 text-sm font-semibold text-primary-600" onClick={() => setPilih(null)}>
              <ArrowLeft className="size-4" /> Ganti akun
            </button>
            <div className="card flex items-center gap-3 p-4">
              <span className="grid size-12 place-items-center rounded-full bg-primary-50 font-display text-lg font-bold text-primary-600">{pilih.nama.charAt(0).toUpperCase()}</span>
              <div>
                <p className="font-semibold">{pilih.nama}</p>
                <p className="text-xs text-ink-400">{PERAN_LABEL[pilih.peran]} · {namaCabang(pilih.cabangId)}</p>
              </div>
            </div>
            <Field label="PIN" error={err} htmlFor="pin-masuk">
              <div className="relative">
                <KeyRound className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-400" />
                <input id="pin-masuk" type="password" inputMode="numeric" autoComplete="current-password" autoFocus className={`input pl-12 text-xl tracking-[0.5em] ${err ? 'input-error' : ''}`} value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, '').slice(0, 6)); setErr(''); }} placeholder="••••" />
              </div>
            </Field>
            <button type="submit" className="btn-primary w-full" disabled={busy || pin.length < 4}>
              {busy ? <Loader2 className="size-5 animate-spin" /> : <LogIn className="size-5" />} Masuk
            </button>
            <p className="text-center text-xs text-ink-400">Lupa PIN? Minta pemilik mengatur ulang PIN di menu Pengguna.</p>
          </form>
        )}
      </div>
    </div>
  );
}
