import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sheet } from './ui';
import { useKategori, type BarangStatus } from '../data/hooks';

export type FilterNilai = { kategori: string; status: string; urut: string };
export const FILTER_DEFAULT: FilterNilai = { kategori: '', status: '', urut: 'nama-asc' };

export const OPSI_STATUS = [
  ['', 'Semua'],
  ['aman', 'Aman'],
  ['hampir', 'Hampir habis'],
  ['kritis', 'Kritis'],
] as const;

export const OPSI_URUT = [
  ['nama-asc', 'Nama A–Z'],
  ['nama-desc', 'Nama Z–A'],
  ['stok-asc', 'Stok paling sedikit'],
  ['stok-desc', 'Stok paling banyak'],
  ['baru', 'Terakhir diperbarui'],
] as const;

/** Bottom sheet filter. Tanpa onApply → navigasi ke /stok dengan parameter. */
export function FilterSheet({
  open,
  onClose,
  barang,
  nilai = FILTER_DEFAULT,
  onApply,
}: {
  open: boolean;
  onClose: () => void;
  barang: BarangStatus[];
  nilai?: FilterNilai;
  onApply?: (f: FilterNilai) => void;
}) {
  const nav = useNavigate();
  const kategori = useKategori(barang);
  const [f, setF] = useState(nilai);
  useEffect(() => {
    if (open) setF(nilai);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const terapkan = () => {
    if (onApply) onApply(f);
    else {
      const p = new URLSearchParams();
      if (f.kategori) p.set('kategori', f.kategori);
      if (f.status) p.set('status', f.status);
      if (f.urut !== 'nama-asc') p.set('urut', f.urut);
      nav(`/stok?${p}`);
    }
    onClose();
  };

  const Chip = ({ aktif, onClick, children }: { aktif: boolean; onClick: () => void; children: string }) => (
    <button type="button" onClick={onClick} className={`chip ${aktif ? 'border-primary-600 bg-primary-600 text-white' : 'border-line bg-white text-ink-600'}`} aria-pressed={aktif}>
      {children}
    </button>
  );

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Filter & Urutkan"
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button className="btn-ghost" onClick={() => setF(FILTER_DEFAULT)}>Reset</button>
          <button className="btn-primary" onClick={terapkan}>Terapkan</button>
        </div>
      }
    >
      <h3 className="label mt-2">Status stok</h3>
      <div className="flex flex-wrap gap-2">
        {OPSI_STATUS.map(([v, l]) => (
          <Chip key={v} aktif={f.status === v} onClick={() => setF({ ...f, status: v })}>{l}</Chip>
        ))}
      </div>
      <h3 className="label mt-5">Kategori</h3>
      <div className="flex flex-wrap gap-2">
        <Chip aktif={!f.kategori} onClick={() => setF({ ...f, kategori: '' })}>Semua</Chip>
        {kategori.map((k) => (
          <Chip key={k} aktif={f.kategori === k} onClick={() => setF({ ...f, kategori: k })}>{k}</Chip>
        ))}
      </div>
      <h3 className="label mt-5">Urutkan</h3>
      <div className="flex flex-wrap gap-2">
        {OPSI_URUT.map(([v, l]) => (
          <Chip key={v} aktif={f.urut === v} onClick={() => setF({ ...f, urut: v })}>{l}</Chip>
        ))}
      </div>
    </Sheet>
  );
}
