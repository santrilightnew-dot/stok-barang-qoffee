import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Box, CalendarDays, Check, ChevronDown, ChevronRight, Clock, MapPin, Search, ShieldAlert, ShieldCheck, SlidersHorizontal, ShoppingCart, TriangleAlert, Plus } from 'lucide-react';
import { IlusGudang, IlusKardus, IlusKeluar, IlusLimit, IlusMasuk } from '../components/Illustrations';
import { BarisTransaksi, Kosong, Loading, Page, Sheet, StatusPill, useToast } from '../components/ui';
import { useAuth } from '../data/auth';
import { PERAN_LABEL } from '../data/repo';
import { FilterSheet } from '../components/FilterSheet';
import { useBarang, useJadwalDashboard, usePengaturan, useRingkasan, useTransaksiTerbaru } from '../data/hooks';
import { tambahSemuaKritisKeBelanja } from '../data/repo';
import { angka, labelHari, qty, tanggal } from '../lib/format';

export default function Beranda() {
  const nav = useNavigate();
  const toast = useToast();
  const p = usePengaturan();
  const barang = useBarang();
  const r = useRingkasan();
  const jadwal = useJadwalDashboard();
  const riwayat = useTransaksiTerbaru(5);
  const [q, setQ] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [pilihCabang, setPilihCabang] = useState(false);
  const { pengguna, cabang, cabangList, gantiCabang, boleh } = useAuth();

  const hasilCari = useMemo(() => {
    const k = q.trim().toLowerCase();
    if (!k || !barang) return [];
    return barang.filter((b) => b.nama.toLowerCase().includes(k) || b.kode.toLowerCase().includes(k)).slice(0, 5);
  }, [q, barang]);

  if (!r || !p) return <Loading />;

  const statusPill = {
    Aman: { cls: 'bg-success-100 text-success-600', Icon: ShieldCheck, ic: 'text-success-600' },
    Perhatian: { cls: 'bg-warning-100 text-warning-600', Icon: ShieldAlert, ic: 'text-warning-500' },
    Kritis: { cls: 'bg-danger-100 text-danger-600', Icon: ShieldAlert, ic: 'text-danger-600' },
  }[r.statusUmum];
  const utama = r.kritis[0];

  const tambahBelanja = async () => {
    const n = await tambahSemuaKritisKeBelanja();
    toast(n ? 'sukses' : 'info', n ? `${n} barang kritis ditambahkan ke jadwal belanja besok.` : 'Semua barang kritis sudah ada di jadwal belanja besok.');
  };

  return (
    <Page nav>
      {/* Header */}
      <header className="relative overflow-hidden bg-gradient-to-br from-primary-700 via-primary-600 to-primary-500 px-5 pt-[max(env(safe-area-inset-top),20px)] pb-16 text-white">
        <svg className="absolute right-0 bottom-0 left-0 w-full text-bg" viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden>
          <path d="M0 40V22C90 2 170 40 260 24S370 6 400 14v26z" fill="currentColor" />
        </svg>
        <div className="absolute -top-16 -right-10 size-56 rounded-full bg-white/10" aria-hidden />
        <div className="relative flex items-center justify-between gap-2">
          <p className="truncate text-xs font-semibold tracking-wide text-white/80 uppercase">{p.namaUsaha}</p>
          <button
            className="flex min-h-9 max-w-[60%] items-center gap-1 rounded-full bg-white/15 px-3 text-xs font-semibold backdrop-blur disabled:opacity-100"
            onClick={() => setPilihCabang(true)}
            disabled={cabangList.length < 2}
            aria-label={`Cabang aktif ${cabang.nama}${cabangList.length > 1 ? ', ketuk untuk ganti' : ''}`}
          >
            <MapPin className="size-3.5 shrink-0" />
            <span className="truncate">{cabang.nama}</span>
            {cabangList.length > 1 && <ChevronDown className="size-3.5 shrink-0" />}
          </button>
        </div>
        <div className="relative mt-2 flex items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Box className="size-10 shrink-0 min-[400px]:size-12" strokeWidth={1.6} aria-hidden />
            <span className="h-14 w-0.5 shrink-0 rounded bg-white/70" aria-hidden />
            <div className="min-w-0">
              <h1 className="font-display text-[23px] leading-[1.1] font-bold whitespace-nowrap min-[400px]:text-[26px] sm:text-3xl">
                Manajemen
                <br />
                Stok Barang
              </h1>
              <p className="relative mt-1 inline-block font-display text-[13px] italic sm:text-sm">
                Kelola stok, lebih mudah!
                <span className="absolute -bottom-1 left-6 h-[3px] w-24 rounded-full bg-warning-500" />
              </p>
            </div>
          </div>
          <IlusGudang className="-mr-3 h-20 w-24 shrink-0 min-[400px]:h-24 min-[400px]:w-32 sm:h-28 sm:w-40" />
        </div>
      </header>

      <main className="relative -mt-12 space-y-4 px-4">
        {/* Kartu ringkasan */}
        <section className="card p-3" aria-label="Ringkasan stok">
          <div className="grid grid-cols-3 divide-x divide-line">
            <Link to="/stok" className="flex flex-col items-center gap-1 px-1 py-1 text-center">
              <span className="flex items-center gap-1 text-[11px] font-semibold text-ink-600 sm:text-xs">
                <Box className="size-4 text-primary-600" /> Total Barang
              </span>
              <span className="font-display text-2xl leading-none font-bold">
                {r.totalJenis} <span className="text-base">Item</span>
              </span>
            </Link>
            <Link to="/limit" className="flex flex-col items-center gap-1 px-1 py-1 text-center">
              <span className="flex items-center gap-1 text-[11px] font-semibold text-ink-600 sm:text-xs">
                <statusPill.Icon className={`size-4 ${statusPill.ic}`} /> Status Stok
              </span>
              <span className={`rounded-full px-3 py-1 text-sm font-bold ${statusPill.cls}`}>{r.statusUmum}</span>
            </Link>
            <Link to="/stok?status=kritis" className="flex flex-col items-center gap-1 px-1 py-1 text-center">
              <span className="flex items-center gap-1 text-[11px] font-semibold text-ink-600 sm:text-xs">
                <TriangleAlert className="size-4 text-danger-600" /> Stok Menipis
              </span>
              <span className={`flex items-center font-display text-2xl leading-none font-bold ${r.kritis.length ? 'text-danger-600' : 'text-success-600'}`}>
                {r.kritis.length} <span className="ml-1 text-base">Item</span>
                <ChevronRight className="size-5 text-ink-400" />
              </span>
            </Link>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-3 text-center">
            <Mini to="/stok?status=aman" dot="bg-success-600" label="Aman" n={r.aman} />
            <Mini to="/stok?status=hampir" dot="bg-warning-500" label="Hampir habis" n={r.hampir.length} />
            <Mini to="/stok?status=kritis" dot="bg-danger-600" label="Kritis" n={r.kritis.length} />
          </div>
          <p className="mt-2 text-center text-xs text-ink-400">
            Total stok keseluruhan: <b className="text-ink-600">{angka(r.totalStok)}</b>
            {r.satuanSama && barang?.[0] ? ` ${barang[0].satuan}` : ' (gabungan semua satuan)'}
          </p>
        </section>

        {/* Pencarian */}
        <section className="relative">
          <form
            className="flex gap-3"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              nav(`/stok?q=${encodeURIComponent(q.trim())}`);
            }}
          >
            <label className="relative flex-1">
              <Search className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-600" />
              <input
                type="search"
                className="input rounded-full pl-12 shadow-card"
                placeholder="Cari nama barang…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                aria-label="Cari nama barang"
              />
            </label>
            <button type="button" className="icon-btn size-12 rounded-2xl border border-line bg-white text-ink-900 shadow-card" aria-label="Filter barang" onClick={() => setFilterOpen(true)}>
              <SlidersHorizontal className="size-5" />
            </button>
          </form>
          {q.trim() && (
            <div className="card absolute inset-x-0 top-14 z-20 overflow-hidden p-1">
              {hasilCari.length === 0 ? (
                <p className="p-4 text-center text-sm text-ink-600">Tidak ada barang “{q}”.</p>
              ) : (
                hasilCari.map((b) => (
                  <Link key={b.id} to={`/stok/${b.id}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-bg">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{b.nama}</span>
                      <span className="text-xs text-ink-400">{b.kode} · {b.lokasi || b.kategori}</span>
                    </span>
                    <span className="text-sm font-bold">{qty(b.stok, b.satuan)}</span>
                    <StatusPill status={b.status} small />
                  </Link>
                ))
              )}
            </div>
          )}
        </section>

        {/* Menu */}
        <nav className="grid grid-cols-2 gap-3" aria-label="Menu utama">
          <MenuCard to="/stok" judul="Stok Barang" desk="Lihat stok & detail barang" cls="bg-primary-50 border-primary-100" btn="bg-primary-100 text-primary-600" ilus={<IlusKardus className="h-14 w-16" />} />
          <MenuCard to="/masuk" judul="Barang Masuk" desk="Catat barang masuk" cls="bg-success-100 border-[#BDEBCB]" btn="bg-[#BDEBCB] text-success-600" ilus={<IlusMasuk className="h-14 w-16" />} />
          <MenuCard to="/keluar" judul="Barang Keluar" desk="Catat barang keluar" cls="bg-orange-100 border-[#FBD3AE]" btn="bg-[#FBD3AE] text-orange-600" ilus={<IlusKeluar className="h-14 w-16" />} />
          <MenuCard to="/limit" judul="Limit Barang" desk="Atur batas stok minimum" cls="bg-purple-100 border-[#D8D0FF]" btn="bg-[#D8D0FF] text-purple-600" ilus={<IlusLimit className="h-14 w-16" />} />
        </nav>

        {/* Peringatan */}
        {utama && (
          <section className="rounded-[20px] border border-[#FBE3A0] bg-warning-100 p-4" aria-label="Peringatan stok kritis">
            <div className="flex items-center gap-3">
              <span className="relative shrink-0">
                <Bell className="size-10 text-warning-500" fill="currentColor" />
                <span className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-danger-600 text-[11px] font-bold text-white">{r.kritis.length}</span>
              </span>
              <span className="h-10 w-px bg-warning-500/50" />
              <div className="min-w-0 flex-1">
                <p className="font-display font-bold">Peringatan Stok Menipis!</p>
                <p className="truncate text-sm">
                  {utama.nama} tinggal <b className="text-danger-600">{qty(utama.stok, utama.satuan)}</b>
                  {r.kritis.length > 1 && <span className="text-ink-600"> · +{r.kritis.length - 1} lainnya</span>}
                </p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button className="btn min-h-11 bg-white text-sm text-ink-900" onClick={tambahBelanja}>
                <ShoppingCart className="size-4" /> Ke Belanja
              </button>
              <Link to={r.kritis.length > 1 ? '/stok?status=kritis' : `/stok/${utama.id}`} className="btn min-h-11 bg-warning-500 text-sm text-ink-900">
                Lihat Detail <ChevronRight className="size-4" />
              </Link>
            </div>
          </section>
        )}

        {/* Jadwal belanja */}
        <section className="card border-primary-100 p-4" aria-label="Jadwal belanja">
          <div className="flex items-start gap-3">
            <span className="relative grid size-12 shrink-0 place-items-center rounded-2xl bg-primary-50 text-primary-600">
              <CalendarDays className="size-6" />
              <ShoppingCart className="absolute -right-1 -bottom-1 size-5 rounded-full bg-white p-0.5 text-primary-600" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold">Jadwal Belanja {jadwal ? labelHari(jadwal.tanggal) : 'Besok'}</h2>
                {jadwal && (
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-primary-50 px-2.5 py-1 text-xs font-semibold text-primary-600">
                    <CalendarDays className="size-3.5" /> {tanggal(jadwal.tanggal)}
                  </span>
                )}
              </div>
              <p className="mt-1 line-clamp-2 text-ink-600">
                {jadwal?.items.length ? jadwal.items.map((i) => i.nama).join(', ') : 'Belum ada barang yang perlu dibeli.'}
              </p>
            </div>
          </div>
          <div className="mt-3 flex justify-end">
            <Link to={`/belanja${jadwal ? `?tanggal=${jadwal.tanggal}` : ''}`} className="btn-primary min-h-11 text-sm">
              {jadwal?.items.length ? <>Lihat Daftar ({jadwal.items.length}) <ChevronRight className="size-4" /></> : <><Plus className="size-4" /> Buat Daftar Belanja</>}
            </Link>
          </div>
        </section>

        {/* Riwayat */}
        <section className="card p-4" aria-label="Riwayat terbaru">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display font-bold">
              <Clock className="size-5 text-success-600" /> Riwayat Terbaru
            </h2>
            <Link to="/riwayat" className="flex items-center text-sm font-semibold text-primary-500">
              Lihat Semua <ChevronRight className="size-4" />
            </Link>
          </div>
          {!riwayat ? (
            <Loading />
          ) : riwayat.length === 0 ? (
            <Kosong judul="Belum ada transaksi" pesan="Catat barang masuk atau keluar untuk melihat riwayat." />
          ) : (
            <div className="mt-1 divide-y divide-line">
              {riwayat.map((t) => (
                <BarisTransaksi key={t.id} t={t} onClick={() => nav(`/stok/${t.barangId}`)} />
              ))}
            </div>
          )}
        </section>

        {r.totalJenis === 0 && boleh('kelolaBarang') && (
          <Link to="/stok/baru" className="btn-primary w-full">
            <Plus className="size-5" /> Tambah Barang Pertama
          </Link>
        )}
      </main>

      <Sheet open={pilihCabang} onClose={() => setPilihCabang(false)} title="Pilih Cabang">
        <p className="mb-3 text-sm text-ink-600">Masuk sebagai <b>{pengguna.nama}</b> ({PERAN_LABEL[pengguna.peran]}). Data stok, transaksi, dan belanja ditampilkan per cabang.</p>
        <ul className="space-y-2">
          {cabangList.map((c) => (
            <li key={c.id}>
              <button
                className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 px-4 text-left ${c.id === cabang.id ? 'border-primary-600 bg-primary-50' : 'border-line'}`}
                onClick={() => {
                  gantiCabang(c.id);
                  setPilihCabang(false);
                  toast('sukses', `Pindah ke ${c.nama}.`);
                }}
              >
                <MapPin className="size-5 text-primary-600" />
                <span className="flex-1">
                  <span className="block font-semibold">{c.nama}</span>
                  {c.alamat && <span className="block text-xs text-ink-400">{c.alamat}</span>}
                </span>
                {c.id === cabang.id && <Check className="size-5 text-primary-600" />}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>

      <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} barang={barang ?? []} />
    </Page>
  );
}

function Mini({ to, dot, label, n }: { to: string; dot: string; label: string; n: number }) {
  return (
    <Link to={to} className="rounded-xl py-1 hover:bg-bg">
      <span className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-ink-600">
        <span className={`size-2 rounded-full ${dot}`} /> {label}
      </span>
      <span className="font-display text-lg font-bold">{n}</span>
    </Link>
  );
}

function MenuCard({ to, judul, desk, cls, btn, ilus }: { to: string; judul: string; desk: string; cls: string; btn: string; ilus: ReactNode }) {
  const [a, b] = judul.split(' ');
  return (
    <Link to={to} className={`relative flex min-h-[132px] flex-col rounded-[20px] border-2 p-3 transition active:scale-[0.98] ${cls}`}>
      <div className="flex items-start justify-between">
        {ilus}
        <span className={`grid size-8 place-items-center rounded-full ${btn}`}>
          <ChevronRight className="size-5" strokeWidth={2.5} />
        </span>
      </div>
      <h3 className="mt-2 font-display text-[17px] leading-tight font-bold">
        {a} {b}
      </h3>
      <p className="text-xs text-ink-600">{desk}</p>
    </Link>
  );
}
