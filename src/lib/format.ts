const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const BULAN_PANJANG = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

/** Pembulatan 3 desimal agar 0.1 + 0.2 tidak menjadi 0.30000000000000004. */
export const bulat = (n: number) => Math.round(n * 1000) / 1000;

const angkaFmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 });
export const angka = (n: number) => angkaFmt.format(n);
export const qty = (n: number, satuan: string) => `${angka(n)} ${satuan}`;
export const qtyBertanda = (n: number, satuan: string) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${angka(Math.abs(n))} ${satuan}`;

const rupiahFmt = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
export const rupiah = (n: number) => rupiahFmt.format(n);

const pad = (n: number) => String(n).padStart(2, '0');

/** YYYY-MM-DD menurut zona waktu lokal. */
export const tglKey = (d: Date | string = new Date()) => {
  const x = typeof d === 'string' ? new Date(d) : d;
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};
export const blnKey = (d: Date | string) => tglKey(d).slice(0, 7);

export const tambahHari = (key: string, n: number) => {
  const [y, m, d] = key.split('-').map(Number);
  return tglKey(new Date(y, m - 1, d + n));
};

export const hariIni = () => tglKey();
export const besok = () => tambahHari(hariIni(), 1);

/** "10 Okt 2025" dari Date/ISO/YYYY-MM-DD */
export const tanggal = (d: Date | string) => {
  const x = typeof d === 'string' && d.length === 10 ? new Date(`${d}T00:00:00`) : new Date(d);
  return `${x.getDate()} ${BULAN[x.getMonth()]} ${x.getFullYear()}`;
};
export const jam = (d: Date | string) => {
  const x = new Date(d);
  return `${pad(x.getHours())}:${pad(x.getMinutes())}`;
};
/** "10 Okt 2025, 16:20" */
export const tanggalJam = (d: Date | string) => `${tanggal(d)}, ${jam(d)}`;
export const namaBulan = (key: string) => {
  const [y, m] = key.split('-').map(Number);
  return `${BULAN_PANJANG[m - 1]} ${y}`;
};

/** Label relatif: Hari Ini / Besok / Kemarin / tanggal. */
export const labelHari = (key: string) => {
  if (key === hariIni()) return 'Hari Ini';
  if (key === besok()) return 'Besok';
  if (key === tambahHari(hariIni(), -1)) return 'Kemarin';
  return tanggal(key);
};

/** Nilai untuk <input type="datetime-local"> */
export const toLocalInput = (d: Date = new Date()) =>
  `${tglKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const relatif = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'Baru saja';
  if (s < 3600) return `${Math.floor(s / 60)} menit lalu`;
  if (s < 86400 && tglKey(iso) === hariIni()) return `${Math.floor(s / 3600)} jam lalu`;
  return tanggalJam(iso);
};

/** "9 Des, 16:20" (tahun ditampilkan bila bukan tahun ini) — untuk baris riwayat yang sempit. */
export const waktuPendek = (d: Date | string) => {
  const x = new Date(d);
  const t = x.getFullYear() === new Date().getFullYear() ? `${x.getDate()} ${BULAN[x.getMonth()]}` : tanggal(x);
  return `${t}, ${jam(x)}`;
};
