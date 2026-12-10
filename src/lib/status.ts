import type { Barang, StatusStok } from '../data/db';

/**
 * Aturan status:
 * - stok 0                     → habis   (merah tua, termasuk kritis)
 * - stok ≤ minimum             → kritis  (merah)
 * - stok ≤ minimum × (1+ambang)→ hampir  (kuning, hampir habis)
 * - selain itu / minimum 0     → aman    (hijau)
 */
export function statusBarang(b: Pick<Barang, 'stok' | 'stokMinimum'>, ambangPersen = 50): StatusStok {
  if (b.stok <= 0) return 'habis';
  if (b.stokMinimum <= 0) return 'aman';
  if (b.stok <= b.stokMinimum) return 'kritis';
  if (b.stok <= b.stokMinimum * (1 + ambangPersen / 100)) return 'hampir';
  return 'aman';
}

export const tingkat: Record<StatusStok, number> = { aman: 0, hampir: 1, kritis: 2, habis: 3 };

export const isKritis = (s: StatusStok) => s === 'kritis' || s === 'habis';

export const STATUS_UI: Record<StatusStok, { label: string; text: string; bg: string; bar: string; dot: string }> = {
  aman: { label: 'Aman', text: 'text-success-600', bg: 'bg-success-100', bar: 'bg-success-600', dot: 'bg-success-600' },
  hampir: { label: 'Hampir Habis', text: 'text-warning-600', bg: 'bg-warning-100', bar: 'bg-warning-500', dot: 'bg-warning-500' },
  kritis: { label: 'Kritis', text: 'text-danger-600', bg: 'bg-danger-100', bar: 'bg-danger-600', dot: 'bg-danger-600' },
  habis: { label: 'Habis', text: 'text-danger-700', bg: 'bg-danger-100', bar: 'bg-danger-700', dot: 'bg-danger-700' },
};

/** Jumlah saran belanja untuk barang menipis. */
export const saranBeli = (b: Pick<Barang, 'stok' | 'stokMinimum'>) =>
  Math.max(Math.ceil(b.stokMinimum * 2 - b.stok), Math.ceil(b.stokMinimum), 1);
