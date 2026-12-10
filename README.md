# Manajemen Stok Barang

*Kelola stok, lebih mudah!* Aplikasi web mobile-first untuk mencatat stok, barang masuk/keluar, batas minimum, jadwal belanja, dan laporan. Mendukung **multi cabang** dan **multi pengguna**.

## Menjalankan

Butuh Node.js 20 atau lebih baru.

```bash
npm install
```

```bash
npm run dev
```

Buka alamat yang muncul (mis. `http://localhost:5173`). Untuk mencoba di HP, buka `http://IP-KOMPUTER:5173` dari HP di jaringan Wi-Fi yang sama.

Build produksi (hasil di `dist/`, bisa di-hosting di hosting statis mana pun, mis. Netlify, Vercel, GitHub Pages):

```bash
npm run build
```

Versi satu file HTML mandiri (hasil di `dist-single/index.html`):

```bash
SINGLE=1 npm run build
```

## Teknologi

| Bagian | Pilihan | Alasan |
|---|---|---|
| UI | React 18 + TypeScript + Vite | Stabil, cepat, mudah dikembangkan |
| Gaya | Tailwind CSS 4 + ikon lucide-react | Desain konsisten, ringan |
| Database | IndexedDB lewat Dexie | Data tersimpan permanen di perangkat, jalan offline, tanpa server/API key |
| Ekspor | SheetJS (Excel), jsPDF + autotable (PDF) | Dimuat hanya saat ekspor |
| Routing | React Router (HashRouter) | Bisa di-hosting statis tanpa konfigurasi server |

## Peran pengguna

| Peran | Cabang | Hak akses |
|---|---|---|
| **Pemilik** | Semua | Semua fitur, ganti cabang, laporan gabungan, kelola cabang & pengguna, backup/restore, reset |
| **Admin Cabang** | Satu | Tambah/edit/hapus barang, limit, koreksi stok, transaksi, belanja |
| **Staf** | Satu | Catat barang masuk/keluar, jadwal belanja, lihat stok & laporan cabangnya |

Hak akses diperiksa di lapisan data (`src/data/repo.ts`), bukan hanya disembunyikan di tampilan. PIN disimpan sebagai hash SHA-256 bergaram. Setelah 5 kali salah PIN, login dikunci 30 detik.

Data contoh berisi 2 cabang dan 3 akun: `pemilik`/1234, `admin.pusat`/1111, `staf.timur`/2222.

## Aturan stok

- Stok hanya berubah lewat transaksi: **masuk** (+), **keluar** (−), **koreksi** (stok opname). Setiap transaksi menyimpan stok sebelum/sesudah dan siapa yang mencatat.
- Barang keluar ditolak bila melebihi stok.
- Status: **Aman** (hijau), **Hampir habis** (kuning, ≤ minimum + 50%, ambang bisa diatur), **Kritis** (merah, stok ≤ minimum), **Habis** (stok 0).
- Hapus barang = diarsipkan, sehingga riwayat & laporan tetap utuh.
- Nama & kode barang unik per cabang. Tombol simpan dikunci saat menyimpan untuk mencegah data ganda.

## Struktur kode

```
src/
  data/db.ts      skema database & tipe
  data/repo.ts    SEMUA operasi tulis: validasi, hak akses, stok, notifikasi
  data/auth.tsx   sesi login & cabang aktif
  data/hooks.ts   query reaktif (otomatis difilter per cabang)
  lib/            format tanggal/angka, status stok, ekspor, sha256
  components/     UI bersama (toast, dialog, sheet, app bar, nav)
  pages/          satu file per layar
```

## Keterbatasan & langkah lanjut: sinkron antar-HP (Supabase)

Saat ini data tersimpan **di perangkat/browser yang dipakai**. Banyak pengguna & cabang bisa memakai **satu perangkat bersama** (mis. tablet di toko), dan data bisa dipindah antar perangkat lewat *Profil → Unduh/Pulihkan Cadangan*.

Agar staf di HP masing-masing dan pemilik dari rumah melihat **data yang sama secara langsung**, dibutuhkan server database. Integrasi ini **belum dikonfigurasi**. Langkahnya:

1. Buat proyek gratis di https://supabase.com, lalu buka *Project Settings → API*.
2. Salin **Project URL** dan **anon public key** ke file `.env.local` (jangan di-commit):
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```
3. Jalankan `supabase/schema.sql` di *SQL Editor* Supabase. File ini membuat tabel & Row Level Security per cabang/peran.
4. Ganti isi `src/data/repo.ts` dan `src/data/hooks.ts` agar memakai `@supabase/supabase-js` (Supabase Auth menggantikan login PIN lokal). Halaman UI tidak perlu diubah karena semua akses data lewat dua modul itu.

`supabase/schema.sql` adalah rancangan awal dan belum diuji terhadap proyek Supabase sungguhan.
