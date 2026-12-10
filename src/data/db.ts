import Dexie, { type Table } from 'dexie';

// Mode online memakai database lokal terpisah (hanya cache dari server).
const NAMA_DB = import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY ? 'msb-awan' : 'manajemen-stok-barang';

/** Status stok sebuah barang terhadap batas minimum. */
export type StatusStok = 'aman' | 'hampir' | 'kritis' | 'habis';
export type JenisTransaksi = 'masuk' | 'keluar' | 'penyesuaian';
export type Prioritas = 'tinggi' | 'sedang' | 'rendah';
export type Peran = 'pemilik' | 'admin' | 'staf';
export type JenisNotifikasi =
  | 'kritis'
  | 'hampir_habis'
  | 'barang_baru'
  | 'masuk'
  | 'keluar'
  | 'jadwal_belanja';

export interface Cabang {
  id: string;
  nama: string;
  alamat: string;
  dibuat: string;
  aktif: 0 | 1;
}

export interface Pengguna {
  id: string;
  nama: string;
  username: string;
  /** SHA-256(salt + PIN). PIN tidak pernah disimpan apa adanya. */
  pinHash: string;
  salt: string;
  peran: Peran;
  /** Kosong untuk pemilik (akses semua cabang). */
  cabangId?: string;
  aktif: 0 | 1;
  dibuat: string;
}

export interface Barang {
  id: string;
  cabangId: string;
  kode: string;
  nama: string;
  kategori: string;
  satuan: string;
  /** Cache stok; selalu sama dengan akumulasi transaksi. */
  stok: number;
  stokMinimum: number;
  lokasi: string;
  hargaBeli?: number;
  dibuat: string;
  diubah: string;
  /** 1 = dihapus (diarsipkan) agar riwayat transaksi tetap utuh. */
  diarsipkan: 0 | 1;
}

export interface Transaksi {
  id: string;
  cabangId: string;
  /** Siapa yang mencatat (audit). */
  penggunaId?: string;
  namaPengguna?: string;
  barangId: string;
  /** Snapshot nama & satuan saat transaksi, agar riwayat tetap terbaca. */
  namaBarang: string;
  satuan: string;
  jenis: JenisTransaksi;
  /** Positif untuk masuk/keluar; bertanda (+/-) untuk penyesuaian. */
  jumlah: number;
  stokSebelum: number;
  stokSetelah: number;
  /** Tanggal & jam transaksi (dipilih pengguna). */
  waktu: string;
  /** Kapan dicatat di aplikasi. */
  dicatat: string;
  hargaBeli?: number;
  pemasok?: string;
  keperluan?: string;
  keterangan?: string;
}

export interface ItemBelanja {
  id: string;
  cabangId: string;
  barangId?: string;
  nama: string;
  jumlah: number;
  satuan: string;
  prioritas: Prioritas;
  catatan: string;
  /** YYYY-MM-DD */
  tanggal: string;
  sudahDibeli: 0 | 1;
  dibuat: string;
  dibeliPada?: string;
}

export interface Notifikasi {
  id: string;
  cabangId: string;
  jenis: JenisNotifikasi;
  judul: string;
  pesan: string;
  barangId?: string;
  tautan?: string;
  /** Kunci unik untuk mencegah notifikasi ganda. */
  kunci?: string;
  waktu: string;
  dibaca: 0 | 1;
}

export interface Pengaturan {
  id: 'app';
  namaUsaha: string;
  namaPemilik: string;
  /** Persentase di atas minimum yang dianggap "hampir habis". */
  ambangHampirPersen: number;
  sudahSetup: boolean;
  /** true bila database diisi data contoh (menampilkan akun demo di layar masuk). */
  dataContoh?: boolean;
}

class StokDB extends Dexie {
  barang!: Table<Barang, string>;
  transaksi!: Table<Transaksi, string>;
  belanja!: Table<ItemBelanja, string>;
  notifikasi!: Table<Notifikasi, string>;
  pengaturan!: Table<Pengaturan, string>;
  cabang!: Table<Cabang, string>;
  pengguna!: Table<Pengguna, string>;

  constructor() {
    super(NAMA_DB);
    this.version(1).stores({
      barang: 'id, cabangId, diarsipkan, [cabangId+diarsipkan], kode, nama, kategori, diubah',
      transaksi: 'id, cabangId, barangId, jenis, waktu, [cabangId+waktu]',
      belanja: 'id, cabangId, barangId, [cabangId+tanggal], sudahDibeli',
      notifikasi: 'id, cabangId, barangId, [cabangId+dibaca], [cabangId+waktu], &kunci',
      pengaturan: 'id',
      cabang: 'id, nama',
      pengguna: 'id, &username, cabangId',
    });
  }
}

export const db = new StokDB();

export const PENGATURAN_DEFAULT: Pengaturan = {
  id: 'app',
  namaUsaha: 'Toko Saya',
  namaPemilik: '',
  ambangHampirPersen: 50,
  sudahSetup: false,
};

// Minta penyimpanan permanen agar browser tidak menghapus data saat ruang penuh.
if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
  navigator.storage.persist().catch(() => undefined);
}
