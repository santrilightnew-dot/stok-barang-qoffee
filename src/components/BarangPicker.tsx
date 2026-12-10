import { useMemo, useState } from 'react';
import { ChevronDown, Package, Search } from 'lucide-react';
import { Sheet, StatusPill, Kosong } from './ui';
import type { BarangStatus } from '../data/hooks';
import { qty } from '../lib/format';

/** Pemilih barang dengan pencarian (bottom sheet). */
export function BarangPicker({
  barang,
  value,
  onChange,
  invalid,
  id,
}: {
  barang: BarangStatus[];
  value?: string;
  onChange: (b: BarangStatus) => void;
  invalid?: boolean;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const pilihan = barang.find((b) => b.id === value);
  const hasil = useMemo(() => {
    const k = q.trim().toLowerCase();
    return k ? barang.filter((b) => b.nama.toLowerCase().includes(k) || b.kode.toLowerCase().includes(k)) : barang;
  }, [barang, q]);

  return (
    <>
      <button
        id={id}
        type="button"
        onClick={() => setOpen(true)}
        className={`input flex items-center gap-3 text-left ${invalid ? 'input-error' : ''}`}
      >
        <Package className="size-5 shrink-0 text-ink-400" />
        {pilihan ? (
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{pilihan.nama}</span>
            <span className="block text-xs text-ink-400">
              {pilihan.kode} · Stok {qty(pilihan.stok, pilihan.satuan)}
            </span>
          </span>
        ) : (
          <span className="flex-1 text-ink-400">Pilih barang…</span>
        )}
        <ChevronDown className="size-5 text-ink-400" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Pilih Barang">
        <div className="sticky top-0 z-10 bg-white pb-3">
          <label className="relative block">
            <Search className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-400" />
            <input autoFocus className="input pl-12" placeholder="Cari nama atau kode…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari barang" />
          </label>
        </div>
        {hasil.length === 0 ? (
          <Kosong judul="Barang tidak ditemukan" pesan="Tambahkan barang baru di menu Stok Barang." />
        ) : (
          <ul className="divide-y divide-line">
            {hasil.map((b) => (
              <li key={b.id}>
                <button
                  type="button"
                  className={`flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left hover:bg-bg ${b.id === value ? 'bg-primary-50' : ''}`}
                  onClick={() => {
                    onChange(b);
                    setOpen(false);
                    setQ('');
                  }}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{b.nama}</span>
                    <span className="block text-xs text-ink-400">{b.kode} · {b.kategori}</span>
                  </span>
                  <span className="text-right">
                    <span className="block text-sm font-bold">{qty(b.stok, b.satuan)}</span>
                    <StatusPill status={b.status} small />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
    </>
  );
}
