import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { MapPin, Plus, Search, ShoppingCart, SlidersHorizontal } from 'lucide-react';
import { AppBar, Kosong, Loading, Page, StatusPill, StokBar, useToast } from '../components/ui';
import { FilterSheet, OPSI_STATUS, OPSI_URUT, type FilterNilai } from '../components/FilterSheet';
import { useBarang, useKategori, type BarangStatus } from '../data/hooks';
import { tambahKeBelanja } from '../data/repo';
import { useAuth } from '../data/auth';
import { isKritis } from '../lib/status';
import { qty, tanggal } from '../lib/format';

export default function StokList() {
  const barang = useBarang();
  const kategoriList = useKategori(barang);
  const [sp, setSp] = useSearchParams();
  const [filterOpen, setFilterOpen] = useState(false);
  const toast = useToast();
  const nav = useNavigate();
  const { boleh } = useAuth();

  const q = sp.get('q') ?? '';
  const f: FilterNilai = { status: sp.get('status') ?? '', kategori: sp.get('kategori') ?? '', urut: sp.get('urut') ?? 'nama-asc' };

  const setParam = (patch: Record<string, string>) => {
    const n = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) v ? n.set(k, v) : n.delete(k);
    setSp(n, { replace: true });
  };

  const hasil = useMemo(() => {
    if (!barang) return [];
    const k = q.trim().toLowerCase();
    const list = barang.filter(
      (b) =>
        (!k || b.nama.toLowerCase().includes(k) || b.kode.toLowerCase().includes(k) || b.lokasi.toLowerCase().includes(k)) &&
        (!f.kategori || b.kategori === f.kategori) &&
        (!f.status || (f.status === 'kritis' ? isKritis(b.status) : b.status === f.status)),
    );
    const cmp: Record<string, (a: BarangStatus, b: BarangStatus) => number> = {
      'nama-asc': (a, b) => a.nama.localeCompare(b.nama, 'id'),
      'nama-desc': (a, b) => b.nama.localeCompare(a.nama, 'id'),
      'stok-asc': (a, b) => a.stok - b.stok,
      'stok-desc': (a, b) => b.stok - a.stok,
      baru: (a, b) => b.diubah.localeCompare(a.diubah),
    };
    return list.sort(cmp[f.urut] ?? cmp['nama-asc']);
  }, [barang, q, f.kategori, f.status, f.urut]);

  const keBelanja = async (b: BarangStatus) => {
    const ok = await tambahKeBelanja(b);
    toast(ok ? 'sukses' : 'info', ok ? `${b.nama} masuk jadwal belanja besok.` : `${b.nama} sudah ada di jadwal belanja besok.`);
  };

  const labelUrut = OPSI_URUT.find(([v]) => v === f.urut)?.[1];

  return (
    <Page>
      <AppBar title="Stok Barang" subtitle={barang ? `${barang.length} jenis barang` : undefined} back="/" />
      <div className="sticky top-16 z-20 space-y-3 bg-bg px-4 pt-4 pb-2">
        <div className="flex gap-3">
          <label className="relative flex-1">
            <Search className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-400" />
            <input type="search" className="input rounded-full pl-12" placeholder="Cari nama, kode, lokasi…" value={q} onChange={(e) => setParam({ q: e.target.value })} aria-label="Cari barang" />
          </label>
          <button className="icon-btn relative size-12 rounded-2xl border border-line bg-white" onClick={() => setFilterOpen(true)} aria-label="Filter dan urutkan">
            <SlidersHorizontal className="size-5" />
            {(f.kategori || f.urut !== 'nama-asc') && <span className="absolute top-2 right-2 size-2.5 rounded-full bg-primary-600" />}
          </button>
        </div>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
          {OPSI_STATUS.map(([v, l]) => (
            <button key={v} className={`chip ${f.status === v ? 'border-primary-600 bg-primary-600 text-white' : 'border-line bg-white text-ink-600'}`} onClick={() => setParam({ status: v })} aria-pressed={f.status === v}>
              {l}
            </button>
          ))}
          <span className="w-px shrink-0 bg-line" />
          {kategoriList.map((k) => (
            <button key={k} className={`chip ${f.kategori === k ? 'border-primary-600 bg-primary-50 text-primary-600' : 'border-line bg-white text-ink-600'}`} onClick={() => setParam({ kategori: f.kategori === k ? '' : k })} aria-pressed={f.kategori === k}>
              {k}
            </button>
          ))}
        </div>
        {barang && (
          <p className="text-xs text-ink-400">
            Menampilkan {hasil.length} barang · Urut: {labelUrut}
          </p>
        )}
      </div>

      <div className="space-y-3 px-4 pb-24">
        {!barang ? (
          <Loading />
        ) : barang.length === 0 ? (
          <Kosong judul="Belum ada barang" pesan="Tambahkan barang pertama Anda untuk mulai mencatat stok." aksi={boleh('kelolaBarang') ? <Link to="/stok/baru" className="btn-primary"><Plus className="size-5" /> Tambah Barang</Link> : undefined} />
        ) : hasil.length === 0 ? (
          <Kosong judul="Tidak ada hasil" pesan="Coba kata kunci atau filter lain." aksi={<button className="btn-ghost" onClick={() => setSp({}, { replace: true })}>Hapus filter</button>} />
        ) : (
          hasil.map((b) => (
            <div key={b.id} className="card flex items-center gap-3 p-3.5 transition active:scale-[0.99]" role="button" tabIndex={0} onClick={() => nav(`/stok/${b.id}`)} onKeyDown={(e) => e.key === 'Enter' && nav(`/stok/${b.id}`)}>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="truncate font-semibold">{b.nama}</h3>
                  <StatusPill status={b.status} small />
                </div>
                <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-ink-400">
                  {b.kode} · {b.kategori}
                  {b.lokasi && (<><MapPin className="ml-1 size-3" />{b.lokasi}</>)}
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <StokBar stok={b.stok} min={b.stokMinimum} status={b.status} />
                  <span className="shrink-0 text-[11px] text-ink-400">min {qty(b.stokMinimum, b.satuan)}</span>
                </div>
                <p className="mt-1 text-[11px] text-ink-400">Diperbarui {tanggal(b.diubah)}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <span className={`font-display text-xl font-bold ${isKritis(b.status) ? 'text-danger-600' : ''}`}>{qty(b.stok, b.satuan)}</span>
                {isKritis(b.status) && (
                  <button
                    className="flex min-h-9 items-center gap-1 rounded-full bg-primary-50 px-3 text-xs font-bold text-primary-600"
                    onClick={(e) => {
                      e.stopPropagation();
                      keBelanja(b);
                    }}
                    aria-label={`Tambahkan ${b.nama} ke jadwal belanja`}
                  >
                    <ShoppingCart className="size-3.5" /> Belanja
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {boleh('kelolaBarang') && <Link to="/stok/baru" className="btn-primary fixed bottom-[max(env(safe-area-inset-bottom),20px)] left-1/2 z-30 -translate-x-1/2 whitespace-nowrap px-6 shadow-lg">
        <Plus className="size-5" /> Tambah Barang
      </Link>}

      <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} barang={barang ?? []} nilai={f} onApply={(n) => setParam({ status: n.status, kategori: n.kategori, urut: n.urut === 'nama-asc' ? '' : n.urut })} />
    </Page>
  );
}
