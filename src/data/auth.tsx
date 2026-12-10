import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Cabang, type Pengguna } from './db';
import { boleh as bolehPeran, setSesi, type Aksi } from './repo';
import { AWAN, hentikanSinkron, idSesiServer, logout, mulaiSinkron } from './awan';

/**
 * Sesi login disimpan di localStorage (hanya id pengguna & cabang aktif),
 * jadi tetap masuk setelah halaman direfresh. PIN tidak pernah disimpan.
 */
const KUNCI = 'msb-sesi';
type Tersimpan = { penggunaId: string; cabangId?: string };

const baca = (): Tersimpan | null => {
  try {
    return JSON.parse(localStorage.getItem(KUNCI) ?? 'null');
  } catch {
    return null;
  }
};
const tulis = (v: Tersimpan | null) => {
  try {
    if (v) localStorage.setItem(KUNCI, JSON.stringify(v));
    else localStorage.removeItem(KUNCI);
  } catch {
    /* mode privat: sesi hanya bertahan di memori */
  }
};

interface AuthCtx {
  pengguna: Pengguna;
  cabang: Cabang;
  /** Cabang yang boleh diakses pengguna ini. */
  cabangList: Cabang[];
  gantiCabang: (id: string) => void;
  keluar: () => void;
  boleh: (a: Aksi) => boolean;
}

const Ctx = createContext<AuthCtx | null>(null);
const LoginCtx = createContext<(p: Pengguna) => void>(() => undefined);

export const useAuth = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth di luar AuthProvider');
  return c;
};
export const useAuthOpsional = () => useContext(Ctx);
export const useLogin = () => useContext(LoginCtx);

/** Render `login` bila belum masuk, `children` bila sudah. */
export function AuthProvider({ children, login, loading }: { children: ReactNode; login: ReactNode; loading: ReactNode }) {
  const [simpan, setSimpan] = useState<Tersimpan | null>(baca);
  const hasil = useLiveQuery(async () => {
    if (!simpan) return { untuk: null, pengguna: null, cabangList: [] as Cabang[] };
    const pengguna = (await db.pengguna.get(simpan.penggunaId)) ?? null;
    const semua = await db.cabang.orderBy('nama').toArray();
    const cabangList = !pengguna ? [] : pengguna.peran === 'pemilik' ? semua : semua.filter((c) => c.id === pengguna.cabangId);
    return { untuk: simpan.penggunaId, pengguna, cabangList };
  }, [simpan?.penggunaId]);
  // useLiveQuery mengembalikan hasil lama saat dependensi berubah; abaikan sampai hasil baru tiba.
  const data = hasil && hasil.untuk === (simpan?.penggunaId ?? null) ? hasil : undefined;

  const set = useCallback((v: Tersimpan | null) => {
    tulis(v);
    setSimpan(v);
    if (!v && AWAN) logout();
  }, []);

  // Mode online: pastikan sesi server masih berlaku, lalu sinkron + dengarkan perubahan dari HP lain.
  const penggunaId = simpan?.penggunaId;
  useEffect(() => {
    if (!AWAN || !penggunaId) return;
    let batal = false;
    (async () => {
      const id = await idSesiServer();
      if (batal) return;
      if (id !== penggunaId) return set(null);
      await mulaiSinkron();
    })();
    return () => {
      batal = true;
      hentikanSinkron();
    };
  }, [penggunaId, set]);

  const pengguna = data?.pengguna && data.pengguna.aktif ? data.pengguna : null;
  const cabang = data?.cabangList.find((c) => c.id === simpan?.cabangId) ?? data?.cabangList[0];

  // Sesi tidak valid lagi (akun dihapus/dinonaktifkan/cabang dihapus) → keluar.
  useEffect(() => {
    if (simpan && data && (!pengguna || !cabang)) set(null);
  }, [simpan, data, pengguna, cabang, set]);

  const nilai = useMemo<AuthCtx | null>(() => {
    if (!pengguna || !cabang || !data) return null;
    return {
      pengguna,
      cabang,
      cabangList: data.cabangList,
      gantiCabang: (id) => set({ penggunaId: pengguna.id, cabangId: id }),
      keluar: () => set(null),
      boleh: (a) => bolehPeran(pengguna.peran, a),
    };
  }, [pengguna, cabang, data, set]);

  // Sinkronkan sesi ke lapisan data sebelum anak-anak merender.
  setSesi(nilai ? { penggunaId: nilai.pengguna.id, nama: nilai.pengguna.nama, peran: nilai.pengguna.peran, cabangId: nilai.cabang.id } : null);

  const masuk = useCallback((p: Pengguna) => set({ penggunaId: p.id, cabangId: p.cabangId }), [set]);

  if (simpan && data === undefined) return <>{loading}</>;
  return (
    <LoginCtx.Provider value={masuk}>
      {nilai ? <Ctx.Provider value={nilai}>{children}</Ctx.Provider> : login}
    </LoginCtx.Provider>
  );
}

/** Dipakai setelah penyiapan awal agar pemilik langsung masuk. */
export const simpanSesiAwal = (penggunaId: string) => tulis({ penggunaId });
