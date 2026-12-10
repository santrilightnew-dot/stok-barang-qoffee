import { lazy, Suspense, useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { AWAN, muatStatus } from './data/awan';
import { HashRouter, Route, Routes, useLocation } from 'react-router-dom';
import { BottomNav } from './components/BottomNav';
import { Loading, UiProvider } from './components/ui';
import { AuthProvider, useAuth } from './data/auth';
import { usePengaturan } from './data/hooks';
import { cekJadwalBelanja } from './data/repo';
import Beranda from './pages/Beranda';
import { Masuk, Sambutan } from './pages/Masuk';

const StokList = lazy(() => import('./pages/StokList'));
const BarangForm = lazy(() => import('./pages/BarangForm'));
const BarangDetail = lazy(() => import('./pages/BarangDetail'));
const Transaksi = lazy(() => import('./pages/TransaksiForm'));
const Limit = lazy(() => import('./pages/Limit'));
const Belanja = lazy(() => import('./pages/Belanja'));
const Riwayat = lazy(() => import('./pages/Riwayat'));
const Laporan = lazy(() => import('./pages/Laporan'));
const Notifikasi = lazy(() => import('./pages/Notifikasi'));
const Profil = lazy(() => import('./pages/Profil'));
const Pengguna = lazy(() => import('./pages/Pengguna'));
const CabangPage = lazy(() => import('./pages/Cabang'));

const TAB = ['/', '/laporan', '/notifikasi', '/profil'];

function Rute() {
  const loc = useLocation();
  const { cabang } = useAuth();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [loc.pathname]);
  useEffect(() => {
    cekJadwalBelanja(cabang.id);
    const t = setInterval(() => cekJadwalBelanja(cabang.id), 10 * 60_000);
    return () => clearInterval(t);
  }, [cabang.id]);

  return (
    <>
      <Suspense fallback={<Loading />}>
        {/* key: remount halaman saat cabang berganti agar state form tidak terbawa */}
        <Routes key={cabang.id}>
          <Route path="/" element={<Beranda />} />
          <Route path="/stok" element={<StokList />} />
          <Route path="/stok/baru" element={<BarangForm />} />
          <Route path="/stok/:id" element={<BarangDetail />} />
          <Route path="/stok/:id/edit" element={<BarangForm />} />
          <Route path="/masuk" element={<Transaksi jenis="masuk" />} />
          <Route path="/keluar" element={<Transaksi jenis="keluar" />} />
          <Route path="/limit" element={<Limit />} />
          <Route path="/belanja" element={<Belanja />} />
          <Route path="/riwayat" element={<Riwayat />} />
          <Route path="/laporan" element={<Laporan />} />
          <Route path="/notifikasi" element={<Notifikasi />} />
          <Route path="/profil" element={<Profil />} />
          <Route path="/pengguna" element={<Pengguna />} />
          <Route path="/cabang" element={<CabangPage />} />
          <Route path="*" element={<Beranda />} />
        </Routes>
      </Suspense>
      {TAB.includes(loc.pathname) && <BottomNav />}
    </>
  );
}

function Shell() {
  const pengaturan = usePengaturan();
  // Mode online: cek ke server apakah aplikasi sudah disiapkan (pakai status tersimpan bila offline).
  const [galat, setGalat] = useState<string | null | undefined>(AWAN ? undefined : null);
  const muat = () => {
    setGalat(undefined);
    muatStatus().then(setGalat);
  };
  useEffect(() => {
    if (AWAN) muatStatus().then(setGalat);
  }, []);
  if (galat === undefined) return <Loading label="Menghubungkan ke server…" />;
  if (galat)
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-8 text-center">
        <WifiOff className="size-12 text-ink-400" />
        <p className="font-semibold">Belum bisa terhubung</p>
        <p className="text-sm text-ink-600">{galat}</p>
        <button className="btn-primary" onClick={muat}>Coba Lagi</button>
      </div>
    );
  if (!pengaturan) return <Loading label="Membuka database…" />;
  if (!pengaturan.sudahSetup) return <Sambutan />;
  return (
    <AuthProvider login={<Masuk />} loading={<Loading label="Memulihkan sesi…" />}>
      <Rute />
    </AuthProvider>
  );
}

export default function App() {
  return (
    <UiProvider>
      <HashRouter>
        <div className="relative mx-auto min-h-dvh w-full max-w-[480px] bg-bg md:max-w-[520px] md:shadow-[0_0_60px_rgba(20,60,140,0.12)]">
          <Shell />
        </div>
      </HashRouter>
    </UiProvider>
  );
}
