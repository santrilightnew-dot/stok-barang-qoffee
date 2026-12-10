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
  data/awan.ts    mode online: klien Supabase, login, sinkron & realtime ke cache lokal
  data/auth.tsx   sesi login & cabang aktif
  data/hooks.ts   query reaktif (otomatis difilter per cabang)
  lib/            format tanggal/angka, status stok, ekspor, sha256
  components/     UI bersama (toast, dialog, sheet, app bar, nav)
  pages/          satu file per layar
```

## Mode online: banyak pengguna di banyak HP (Supabase)

Tanpa konfigurasi, aplikasi berjalan di **mode perangkat** (data di HP itu saja, login PIN).
Bila dua variabel di bawah diisi, aplikasi otomatis memakai **mode online**: data di Supabase,
login username + kata sandi, dan perubahan dari satu HP langsung tampil di HP lain (realtime).

1. **Siapkan database.** Supabase → *SQL Editor* → *New query* → tempel seluruh isi
   `supabase/schema.sql` → *Run*. Skrip ini membuat tabel, keamanan baris (RLS) per cabang/peran,
   dan fungsi server untuk semua perubahan data (stok, transaksi, belanja, pengguna).
   **Menjalankan ulang skrip menghapus semua data aplikasi.**
2. **Isi variabel lingkungan** (Vercel → Project → *Settings → Environment Variables*, atau file `.env` saat pengembangan):
   ```
   VITE_SUPABASE_URL=https://<ref-proyek>.supabase.co
   VITE_SUPABASE_ANON_KEY=<anon / publishable key>
   ```
   Jangan pernah memakai *service_role / secret key* di aplikasi.
3. **Deploy ulang** (Vercel → *Deployments* → *Redeploy*), lalu buka aplikasi: layar pertama meminta
   pemilik membuat usaha, cabang pertama, dan akunnya. Akun staf/admin dibuat pemilik di *Profil → Kelola Pengguna*.
4. Disarankan: Supabase → *Authentication → Sign In / Providers* → matikan **Allow new users to sign up**.
   Akun aplikasi dibuat oleh fungsi database, jadi pendaftaran publik tidak diperlukan.

Cara kerja:
- Username disimpan di Supabase Auth sebagai `<username>@stokbarang.app` (tidak perlu email sungguhan, tidak ada email terkirim).
- Semua perubahan lewat fungsi server (`catat_transaksi`, `tambah_barang`, …) yang memeriksa peran & cabang dan
  mengunci baris barang, sehingga dua HP yang mencatat bersamaan tidak membuat stok salah.
- HP menyimpan salinan data terakhir (IndexedDB) untuk tampilan cepat dan bisa dilihat saat sinyal putus;
  mencatat transaksi butuh internet. Salinan dihapus saat keluar.
- Pemilik bisa mengatur ulang kata sandi pengguna lain di menu Pengguna.
