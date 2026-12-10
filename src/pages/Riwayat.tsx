import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { AppBar, BarisTransaksi, Kosong, Loading, Page } from '../components/ui';
import { useSemuaTransaksi } from '../data/hooks';
import { labelHari, tglKey } from '../lib/format';
import type { JenisTransaksi } from '../data/db';

const JENIS: [JenisTransaksi | '', string][] = [['', 'Semua'], ['masuk', 'Masuk'], ['keluar', 'Keluar'], ['penyesuaian', 'Koreksi']];

export default function Riwayat() {
  const semua = useSemuaTransaksi();
  const nav = useNavigate();
  const [jenis, setJenis] = useState<JenisTransaksi | ''>('');
  const [q, setQ] = useState('');
  const [dari, setDari] = useState('');
  const [sampai, setSampai] = useState('');
  const [batas, setBatas] = useState(60);

  const hasil = useMemo(() => {
    const k = q.trim().toLowerCase();
    return (semua ?? []).filter((t) => {
      const d = tglKey(t.waktu);
      return (!jenis || t.jenis === jenis) && (!k || t.namaBarang.toLowerCase().includes(k)) && (!dari || d >= dari) && (!sampai || d <= sampai);
    });
  }, [semua, jenis, q, dari, sampai]);

  const grup = useMemo(() => {
    const m = new Map<string, typeof hasil>();
    for (const t of hasil.slice(0, batas)) {
      const k = tglKey(t.waktu);
      m.set(k, [...(m.get(k) ?? []), t]);
    }
    return [...m.entries()];
  }, [hasil, batas]);

  const adaFilter = jenis || q || dari || sampai;

  return (
    <Page>
      <AppBar title="Riwayat Transaksi" subtitle={semua ? `${hasil.length} transaksi` : undefined} />
      <div className="space-y-3 p-4">
        <label className="relative block">
          <Search className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-400" />
          <input type="search" className="input rounded-full pl-12" placeholder="Filter nama barang…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter nama barang" />
        </label>
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {JENIS.map(([v, l]) => (
            <button key={v} className={`chip ${jenis === v ? 'border-primary-600 bg-primary-600 text-white' : 'border-line bg-white text-ink-600'}`} onClick={() => setJenis(v)} aria-pressed={jenis === v}>{l}</button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs font-semibold text-ink-600">Dari<input type="date" className="input mt-1" value={dari} max={sampai || undefined} onChange={(e) => setDari(e.target.value)} /></label>
          <label className="text-xs font-semibold text-ink-600">Sampai<input type="date" className="input mt-1" value={sampai} min={dari || undefined} onChange={(e) => setSampai(e.target.value)} /></label>
        </div>
        {adaFilter && (
          <button className="flex min-h-9 items-center gap-1 text-sm font-semibold text-primary-600" onClick={() => { setJenis(''); setQ(''); setDari(''); setSampai(''); }}>
            <X className="size-4" /> Hapus filter
          </button>
        )}

        {!semua ? <Loading /> : grup.length === 0 ? (
          <Kosong judul="Tidak ada transaksi" pesan={adaFilter ? 'Coba ubah filter.' : 'Transaksi barang masuk & keluar akan muncul di sini.'} />
        ) : (
          grup.map(([tgl, list]) => (
            <section key={tgl} className="card px-4 py-2">
              <h2 className="pt-1 text-xs font-bold tracking-wide text-ink-400 uppercase">{labelHari(tgl)}</h2>
              <div className="divide-y divide-line">
                {list.map((t) => <BarisTransaksi key={t.id} t={t} onClick={() => nav(`/stok/${t.barangId}`)} />)}
              </div>
            </section>
          ))
        )}
        {hasil.length > batas && (
          <button className="btn-ghost w-full" onClick={() => setBatas((b) => b + 60)}>Muat lebih banyak ({hasil.length - batas} lagi)</button>
        )}
      </div>
    </Page>
  );
}
