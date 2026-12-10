/**
 * Satu-satunya pintu untuk mengubah data. Halaman UI tidak menulis ke tabel
 * secara langsung, sehingga aturan bisnis (stok, hak akses, cabang,
 * notifikasi, validasi) selalu dijalankan. Untuk pindah ke backend
 * (mis. Supabase), cukup ganti modul ini.
 */
import {
  db,
  PENGATURAN_DEFAULT,
  type Barang,
  type Cabang,
  type JenisNotifikasi,
  type Notifikasi,
  type Pengaturan,
  type Pengguna,
  type Peran,
  type Prioritas,
  type Transaksi,
} from './db';
import { bulat, besok, hariIni, labelHari, qty, tambahHari, tanggal, uid } from '../lib/format';
import { isKritis, saranBeli, statusBarang, tingkat } from '../lib/status';
import { sha256Hex } from '../lib/sha256';
import { AWAN, gantiSandi, login as loginAwan, rpc, sb, sesudah, setPembuatGalat, terjemahkan } from './awan';

export { AWAN };
/** Mode online memakai kata sandi (min. 6 karakter), mode perangkat memakai PIN 4–6 angka. */
export const LABEL_SANDI = AWAN ? 'Kata sandi' : 'PIN';
export const validSandi = (v: string) => (AWAN ? v.length >= 6 : /^\d{4,6}$/.test(v));
export const ATURAN_SANDI = AWAN ? 'minimal 6 karakter' : '4–6 angka';

export class ValidasiError extends Error {
  constructor(message: string, public field?: string) {
    super(message);
  }
}

setPembuatGalat((p, f) => new ValidasiError(p, f));

const sekarang = () => new Date().toISOString();
const bersih = (s?: string) => (s ?? '').trim().replace(/\s+/g, ' ');
const samaNama = (a: string, b: string) => a.toLocaleLowerCase('id') === b.toLocaleLowerCase('id');

// ───────────────────────── Sesi & hak akses ─────────────────────────

export interface Sesi {
  penggunaId: string;
  nama: string;
  peran: Peran;
  cabangId: string;
}

let sesi: Sesi | null = null;
export const setSesi = (s: Sesi | null) => {
  sesi = s;
};
export const getSesi = () => sesi;

export type Aksi =
  | 'transaksi'
  | 'belanja'
  | 'kelolaBarang'
  | 'koreksi'
  | 'limit'
  | 'kelolaPengguna'
  | 'kelolaCabang'
  | 'semuaCabang'
  | 'kelolaData';

const IZIN: Record<Peran, Aksi[]> = {
  pemilik: ['transaksi', 'belanja', 'kelolaBarang', 'koreksi', 'limit', 'kelolaPengguna', 'kelolaCabang', 'semuaCabang', 'kelolaData'],
  admin: ['transaksi', 'belanja', 'kelolaBarang', 'koreksi', 'limit'],
  staf: ['transaksi', 'belanja'],
};

export const PERAN_LABEL: Record<Peran, string> = { pemilik: 'Pemilik', admin: 'Admin Cabang', staf: 'Staf' };
export const PERAN_DESK: Record<Peran, string> = {
  pemilik: 'Semua cabang, kelola pengguna & cabang, laporan gabungan',
  admin: 'Satu cabang: kelola barang, limit, koreksi stok, transaksi',
  staf: 'Satu cabang: catat barang masuk/keluar & jadwal belanja',
};

export const boleh = (peran: Peran | undefined, aksi: Aksi) => !!peran && IZIN[peran].includes(aksi);

/** Pastikan ada sesi dan peran boleh melakukan aksi. Mengembalikan sesi aktif. */
function butuh(aksi?: Aksi): Sesi {
  if (!sesi) throw new ValidasiError('Sesi berakhir. Silakan masuk kembali.');
  if (aksi && !boleh(sesi.peran, aksi))
    throw new ValidasiError(`Peran ${PERAN_LABEL[sesi.peran]} tidak boleh melakukan ini. Hubungi pemilik.`);
  return sesi;
}

// ───────────────────────── Pengaturan ─────────────────────────

export async function getPengaturan(): Promise<Pengaturan> {
  return (await db.pengaturan.get('app')) ?? PENGATURAN_DEFAULT;
}

export async function simpanPengaturan(p: Partial<Omit<Pengaturan, 'id' | 'sudahSetup'>>) {
  butuh('kelolaData');
  const lama = await getPengaturan();
  if (AWAN) {
    await rpc('simpan_pengaturan', { p_nama_usaha: p.namaUsaha ?? lama.namaUsaha, p_ambang: p.ambangHampirPersen ?? lama.ambangHampirPersen });
    return sesudah('pengaturan');
  }
  if (p.namaUsaha !== undefined && !bersih(p.namaUsaha)) throw new ValidasiError('Nama usaha wajib diisi.', 'namaUsaha');
  if (p.ambangHampirPersen !== undefined && !(p.ambangHampirPersen >= 0 && p.ambangHampirPersen <= 500))
    throw new ValidasiError('Ambang harus antara 0 dan 500%.', 'ambangHampirPersen');
  await db.pengaturan.put({ ...lama, ...p, id: 'app' });
}

// ───────────────────────── Pengguna & login ─────────────────────────

const hashPin = (salt: string, pin: string) => sha256Hex(`${salt}:${pin}`);
const validPin = (pin: string) => /^\d{4,6}$/.test(pin);

const gagalLogin = new Map<string, { n: number; sampai: number }>();

export async function masuk(username: string, pin: string): Promise<Pengguna> {
  if (AWAN) return loginAwan(username, pin);
  const u = bersih(username).toLowerCase();
  const g = gagalLogin.get(u);
  if (g && g.sampai > Date.now())
    throw new ValidasiError(`Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil((g.sampai - Date.now()) / 1000)} detik.`);
  const p = await db.pengguna.where('username').equals(u).first();
  if (!p || !p.aktif || (await hashPin(p.salt, pin)) !== p.pinHash) {
    const n = (g?.n ?? 0) + 1;
    gagalLogin.set(u, { n, sampai: n >= 5 ? Date.now() + 30_000 : 0 });
    throw new ValidasiError(p && !p.aktif ? 'Akun ini dinonaktifkan.' : 'Username atau PIN salah.', 'pin');
  }
  gagalLogin.delete(u);
  return p;
}

export interface InputPengguna {
  nama: string;
  username: string;
  pin?: string;
  peran: Peran;
  cabangId?: string;
}

async function validasiPengguna(i: InputPengguna, id?: string) {
  const nama = bersih(i.nama);
  const username = bersih(i.username).toLowerCase();
  if (!nama) throw new ValidasiError('Nama wajib diisi.', 'nama');
  if (!/^[a-z0-9._-]{3,20}$/.test(username))
    throw new ValidasiError('Username 3–20 karakter: huruf kecil, angka, titik, garis.', 'username');
  const ada = await db.pengguna.where('username').equals(username).first();
  if (ada && ada.id !== id) throw new ValidasiError(`Username ${username} sudah dipakai.`, 'username');
  if (i.pin !== undefined && !validPin(i.pin)) throw new ValidasiError('PIN harus 4–6 angka.', 'pin');
  if (i.peran !== 'pemilik') {
    if (!i.cabangId || !(await db.cabang.get(i.cabangId))) throw new ValidasiError('Pilih cabang untuk pengguna ini.', 'cabangId');
  }
  return { nama, username };
}

export async function tambahPengguna(i: InputPengguna) {
  butuh('kelolaPengguna');
  if (AWAN) {
    if (!i.pin || !validSandi(i.pin)) throw new ValidasiError(`Kata sandi ${ATURAN_SANDI}.`, 'pin');
    await rpc('buat_pengguna', { p_nama: i.nama, p_username: i.username, p_sandi: i.pin, p_peran: i.peran, p_cabang: i.peran === 'pemilik' ? null : i.cabangId || null });
    return sesudah('profil');
  }
  if (!i.pin) throw new ValidasiError('PIN wajib diisi.', 'pin');
  const { nama, username } = await validasiPengguna(i);
  const salt = uid();
  await db.pengguna.add({
    id: uid(), nama, username, salt, pinHash: await hashPin(salt, i.pin), peran: i.peran,
    cabangId: i.peran === 'pemilik' ? undefined : i.cabangId, aktif: 1, dibuat: sekarang(),
  });
}

async function sisaPemilikAktif(kecuali: string) {
  return db.pengguna.filter((p) => p.peran === 'pemilik' && p.aktif === 1 && p.id !== kecuali).count();
}

export async function ubahPengguna(id: string, i: InputPengguna & { aktif: boolean }) {
  const s = butuh('kelolaPengguna');
  const lama = await db.pengguna.get(id);
  if (!lama) throw new ValidasiError('Pengguna tidak ditemukan.');
  if (AWAN) {
    if (bersih(i.username).toLowerCase() !== lama.username)
      throw new ValidasiError('Username tidak bisa diubah. Buat pengguna baru bila perlu.', 'username');
    if (i.pin && !validSandi(i.pin)) throw new ValidasiError(`Kata sandi ${ATURAN_SANDI}.`, 'pin');
    await rpc('ubah_profil', { p_id: id, p_nama: i.nama, p_peran: i.peran, p_cabang: i.peran === 'pemilik' ? null : i.cabangId || null, p_aktif: i.aktif });
    if (i.pin) await rpc('atur_sandi', { p_id: id, p_sandi: i.pin });
    return sesudah('profil');
  }
  const { nama, username } = await validasiPengguna({ ...i, pin: i.pin || undefined }, id);
  if (lama.peran === 'pemilik' && (i.peran !== 'pemilik' || !i.aktif) && (await sisaPemilikAktif(id)) === 0)
    throw new ValidasiError('Harus ada minimal satu pemilik yang aktif.');
  if (id === s.penggunaId && !i.aktif) throw new ValidasiError('Anda tidak bisa menonaktifkan akun sendiri.');
  const patch: Partial<Pengguna> = {
    nama, username, peran: i.peran, cabangId: i.peran === 'pemilik' ? undefined : i.cabangId, aktif: i.aktif ? 1 : 0,
  };
  if (i.pin) {
    patch.salt = uid();
    patch.pinHash = await hashPin(patch.salt, i.pin);
  }
  await db.pengguna.update(id, patch);
}

export async function hapusPengguna(id: string) {
  const s = butuh('kelolaPengguna');
  if (id === s.penggunaId) throw new ValidasiError('Anda tidak bisa menghapus akun sendiri.');
  if (AWAN) {
    await rpc('hapus_profil', { p_id: id });
    return sesudah('profil');
  }
  const p = await db.pengguna.get(id);
  if (p?.peran === 'pemilik' && (await sisaPemilikAktif(id)) === 0) throw new ValidasiError('Harus ada minimal satu pemilik.');
  await db.pengguna.delete(id);
}

export async function gantiPinSendiri(pinLama: string, pinBaru: string) {
  const s = butuh();
  if (AWAN) {
    if (!validSandi(pinBaru)) throw new ValidasiError(`Kata sandi baru ${ATURAN_SANDI}.`, 'pinBaru');
    return gantiSandi(pinLama, pinBaru);
  }
  const p = await db.pengguna.get(s.penggunaId);
  if (!p || (await hashPin(p.salt, pinLama)) !== p.pinHash) throw new ValidasiError('PIN lama salah.', 'pinLama');
  if (!validPin(pinBaru)) throw new ValidasiError('PIN baru harus 4–6 angka.', 'pinBaru');
  const salt = uid();
  await db.pengguna.update(p.id, { salt, pinHash: await hashPin(salt, pinBaru) });
}

// ───────────────────────── Cabang ─────────────────────────

export async function tambahCabang(nama: string, alamat: string) {
  butuh('kelolaCabang');
  const n = bersih(nama);
  if (!n) throw new ValidasiError('Nama cabang wajib diisi.', 'nama');
  if ((await db.cabang.toArray()).some((c) => samaNama(c.nama, n))) throw new ValidasiError(`Cabang ${n} sudah ada.`, 'nama');
  if (AWAN) {
    const c = await rpc<Cabang>('tambah_cabang', { p_nama: n, p_alamat: alamat });
    await sesudah('cabang');
    return c;
  }
  const c: Cabang = { id: uid(), nama: n, alamat: bersih(alamat), dibuat: sekarang(), aktif: 1 };
  await db.cabang.add(c);
  return c;
}

export async function ubahCabang(id: string, nama: string, alamat: string) {
  butuh('kelolaCabang');
  const n = bersih(nama);
  if (!n) throw new ValidasiError('Nama cabang wajib diisi.', 'nama');
  if ((await db.cabang.toArray()).some((c) => c.id !== id && samaNama(c.nama, n))) throw new ValidasiError(`Cabang ${n} sudah ada.`, 'nama');
  if (AWAN) {
    await rpc('ubah_cabang', { p_id: id, p_nama: n, p_alamat: alamat });
    return sesudah('cabang');
  }
  await db.cabang.update(id, { nama: n, alamat: bersih(alamat) });
}

/** Cabang hanya bisa dihapus bila belum punya barang, transaksi, dan pengguna. */
export async function hapusCabang(id: string) {
  const s = butuh('kelolaCabang');
  if ((await db.cabang.count()) <= 1) throw new ValidasiError('Minimal harus ada satu cabang.');
  if (id === s.cabangId) throw new ValidasiError('Pindah ke cabang lain dulu sebelum menghapus cabang ini.');
  if (AWAN) {
    await rpc('hapus_cabang', { p_id: id });
    return sesudah('cabang');
  }
  const [b, t, p] = await Promise.all([
    db.barang.where('cabangId').equals(id).count(),
    db.transaksi.where('cabangId').equals(id).count(),
    db.pengguna.where('cabangId').equals(id).count(),
  ]);
  if (b || t || p)
    throw new ValidasiError(`Cabang masih punya ${b} barang, ${t} transaksi, ${p} pengguna. Riwayat tidak boleh hilang, jadi cabang ini tidak bisa dihapus.`);
  await db.transaction('rw', [db.cabang, db.belanja, db.notifikasi], async () => {
    await db.belanja.where('cabangId').equals(id).delete();
    await db.notifikasi.where('cabangId').equals(id).delete();
    await db.cabang.delete(id);
  });
}

// ───────────────────────── Notifikasi ─────────────────────────

async function buatNotif(cabangId: string, n: {
  jenis: JenisNotifikasi; judul: string; pesan: string; barangId?: string; tautan?: string; kunci?: string; waktu?: string;
}) {
  if (n.kunci) {
    const ada = await db.notifikasi.where('kunci').equals(n.kunci).first();
    if (ada) {
      await db.notifikasi.update(ada.id, { pesan: n.pesan, judul: n.judul });
      return;
    }
  }
  const data: Notifikasi = { id: uid(), cabangId, waktu: n.waktu ?? sekarang(), dibaca: 0, ...n };
  await db.notifikasi.add(data);
}

/** Buat notifikasi bila status stok memburuk; tandai dibaca bila pulih. */
async function evaluasiPeringatan(lama: Pick<Barang, 'stok' | 'stokMinimum'> | null, baru: Barang) {
  const { ambangHampirPersen } = await getPengaturan();
  const sBaru = statusBarang(baru, ambangHampirPersen);
  const sLama = lama ? statusBarang(lama, ambangHampirPersen) : 'aman';
  const tautan = `/stok/${baru.id}`;

  if (tingkat[sBaru] > tingkat[sLama]) {
    if (isKritis(sBaru)) {
      await buatNotif(baru.cabangId, {
        jenis: 'kritis',
        judul: sBaru === 'habis' ? 'Stok habis!' : 'Stok kritis!',
        pesan: sBaru === 'habis'
          ? `${baru.nama} habis. Segera belanja ulang.`
          : `${baru.nama} tinggal ${qty(baru.stok, baru.satuan)} (minimum ${qty(baru.stokMinimum, baru.satuan)}).`,
        barangId: baru.id, tautan,
      });
    } else if (sBaru === 'hampir') {
      await buatNotif(baru.cabangId, {
        jenis: 'hampir_habis', judul: 'Stok hampir habis',
        pesan: `${baru.nama} tinggal ${qty(baru.stok, baru.satuan)}, mendekati batas minimum.`,
        barangId: baru.id, tautan,
      });
    }
  } else if (sBaru === 'aman' && sLama !== 'aman') {
    await db.notifikasi
      .where('barangId').equals(baru.id)
      .filter((n) => (n.jenis === 'kritis' || n.jenis === 'hampir_habis') && n.dibaca === 0)
      .modify({ dibaca: 1 });
  }
}

/** Mode online: ubah notifikasi di server (diizinkan RLS) dan langsung di cache agar terasa instan. */
async function notifServer(q: PromiseLike<{ error: unknown }>) {
  const { error } = await q;
  if (error) throw terjemahkan(error);
}

export async function tandaiDibaca(id: string) {
  await db.notifikasi.update(id, { dibaca: 1 });
  if (AWAN) await notifServer(sb().from('notifikasi').update({ dibaca: 1 }).eq('id', id));
}
export async function tandaiSemuaDibaca() {
  const { cabangId } = butuh();
  await db.notifikasi.where('[cabangId+dibaca]').equals([cabangId, 0]).modify({ dibaca: 1 });
  if (AWAN) await notifServer(sb().from('notifikasi').update({ dibaca: 1 }).eq('cabangId', cabangId).eq('dibaca', 0));
}
export async function hapusNotifikasi(id: string) {
  await db.notifikasi.delete(id);
  if (AWAN) await notifServer(sb().from('notifikasi').delete().eq('id', id));
}
export async function hapusNotifikasiDibaca() {
  const { cabangId } = butuh();
  await db.notifikasi.where('[cabangId+dibaca]').equals([cabangId, 1]).delete();
  if (AWAN) await notifServer(sb().from('notifikasi').delete().eq('cabangId', cabangId).eq('dibaca', 1));
}

/** Pengingat jadwal belanja hari ini & besok untuk cabang aktif (satu notifikasi per tanggal). */
export async function cekJadwalBelanja(cabangId = sesi?.cabangId) {
  if (!cabangId) return;
  if (AWAN) {
    try {
      await rpc('cek_jadwal_belanja', { p_cabang: cabangId });
      await sesudah('notifikasi');
    } catch {
      /* offline: coba lagi nanti */
    }
    return;
  }
  // Satu transaksi: pemanggilan bersamaan diserialkan sehingga tidak membuat notifikasi ganda.
  await db.transaction('rw', [db.belanja, db.notifikasi], () => cekJadwalBelanjaTx(cabangId));
}

async function cekJadwalBelanjaTx(cabangId: string) {
  for (const tgl of [hariIni(), besok()]) {
    const items = await db.belanja.where('[cabangId+tanggal]').equals([cabangId, tgl]).filter((i) => i.sudahDibeli === 0).toArray();
    if (!items.length) continue;
    const nama = items.map((i) => i.nama);
    await buatNotif(cabangId, {
      jenis: 'jadwal_belanja',
      judul: `Jadwal belanja ${labelHari(tgl).toLowerCase()}`,
      pesan: `${items.length} barang perlu dibeli ${tanggal(tgl)}: ${nama.slice(0, 4).join(', ')}${nama.length > 4 ? ', …' : ''}.`,
      tautan: `/belanja?tanggal=${tgl}`,
      kunci: `belanja-${cabangId}-${tgl}`,
    });
  }
}

// ───────────────────────── Barang ─────────────────────────

export interface InputBarang {
  kode: string;
  nama: string;
  kategori: string;
  satuan: string;
  stokMinimum: number;
  lokasi: string;
  hargaBeli?: number;
  /** hanya saat tambah */
  stokAwal?: number;
}

const barangAktif = (cabangId: string) => db.barang.where('[cabangId+diarsipkan]').equals([cabangId, 0]).toArray();

export async function kodeBerikutnya() {
  const { cabangId } = butuh();
  const semua = await db.barang.where('cabangId').equals(cabangId).toArray();
  const max = semua.reduce((m, b) => {
    const n = /^BRG-(\d+)$/i.exec(b.kode)?.[1];
    return n ? Math.max(m, Number(n)) : m;
  }, 0);
  return `BRG-${String(max + 1).padStart(4, '0')}`;
}

async function validasiBarang(cabangId: string, input: InputBarang, idSendiri?: string) {
  const nama = bersih(input.nama);
  const kode = bersih(input.kode).toUpperCase();
  if (!kode) throw new ValidasiError('Kode barang wajib diisi.', 'kode');
  if (!nama) throw new ValidasiError('Nama barang wajib diisi.', 'nama');
  if (nama.length > 60) throw new ValidasiError('Nama barang maksimal 60 karakter.', 'nama');
  if (!bersih(input.satuan)) throw new ValidasiError('Satuan wajib diisi.', 'satuan');
  if (!Number.isFinite(input.stokMinimum) || input.stokMinimum < 0)
    throw new ValidasiError('Batas minimum tidak boleh negatif.', 'stokMinimum');
  if (input.hargaBeli !== undefined && (!Number.isFinite(input.hargaBeli) || input.hargaBeli < 0))
    throw new ValidasiError('Harga beli tidak valid.', 'hargaBeli');
  if (input.stokAwal !== undefined && (!Number.isFinite(input.stokAwal) || input.stokAwal < 0))
    throw new ValidasiError('Stok awal tidak boleh negatif.', 'stokAwal');

  const aktif = await barangAktif(cabangId);
  if (aktif.some((b) => b.id !== idSendiri && samaNama(b.nama, nama)))
    throw new ValidasiError(`Barang "${nama}" sudah ada di cabang ini. Gunakan nama lain atau edit barang tersebut.`, 'nama');
  if (aktif.some((b) => b.id !== idSendiri && b.kode.toUpperCase() === kode))
    throw new ValidasiError(`Kode ${kode} sudah dipakai barang lain.`, 'kode');
  return { nama, kode };
}

const jejak = (s: Sesi) => ({ penggunaId: s.penggunaId, namaPengguna: s.nama });

export async function tambahBarang(input: InputBarang): Promise<Barang> {
  const s = butuh('kelolaBarang');
  if (AWAN) {
    await validasiBarang(s.cabangId, input);
    const b = await rpc<Barang>('tambah_barang', { p: { ...input, cabangId: s.cabangId } });
    await sesudah('barang', 'transaksi', 'notifikasi');
    return (await db.barang.get(b.id)) ?? b;
  }
  return db.transaction('rw', [db.barang, db.transaksi, db.notifikasi, db.pengaturan], async () => {
    const { nama, kode } = await validasiBarang(s.cabangId, input);
    const now = sekarang();
    const stokAwal = bulat(input.stokAwal ?? 0);
    const barang: Barang = {
      id: uid(), cabangId: s.cabangId, kode, nama,
      kategori: bersih(input.kategori) || 'Umum',
      satuan: bersih(input.satuan),
      stok: stokAwal,
      stokMinimum: bulat(input.stokMinimum),
      lokasi: bersih(input.lokasi),
      hargaBeli: input.hargaBeli,
      dibuat: now, diubah: now, diarsipkan: 0,
    };
    await db.barang.add(barang);
    if (stokAwal > 0) {
      await db.transaksi.add({
        id: uid(), cabangId: s.cabangId, ...jejak(s), barangId: barang.id, namaBarang: nama, satuan: barang.satuan,
        jenis: 'masuk', jumlah: stokAwal, stokSebelum: 0, stokSetelah: stokAwal, waktu: now, dicatat: now,
        hargaBeli: input.hargaBeli, keterangan: 'Stok awal',
      });
    }
    await buatNotif(s.cabangId, {
      jenis: 'barang_baru', judul: 'Barang baru ditambahkan',
      pesan: `${nama} (${kode}) ditambahkan oleh ${s.nama} dengan stok ${qty(stokAwal, barang.satuan)}.`,
      barangId: barang.id, tautan: `/stok/${barang.id}`,
    });
    await evaluasiPeringatan(null, barang);
    return barang;
  });
}

/** Ambil barang milik cabang aktif (mencegah akses lintas cabang). */
async function barangCabang(id: string, s: Sesi) {
  const b = await db.barang.get(id);
  if (!b || b.diarsipkan || b.cabangId !== s.cabangId) throw new ValidasiError('Barang tidak ditemukan di cabang ini.', 'barang');
  return b;
}

export async function ubahBarang(id: string, input: InputBarang) {
  const s = butuh('kelolaBarang');
  if (AWAN) {
    await barangCabang(id, s);
    await validasiBarang(s.cabangId, input, id);
    await rpc('ubah_barang', { p_id: id, p: input });
    return sesudah('barang', 'belanja', 'notifikasi');
  }
  return db.transaction('rw', [db.barang, db.transaksi, db.notifikasi, db.pengaturan, db.belanja], async () => {
    const lama = await barangCabang(id, s);
    const { nama, kode } = await validasiBarang(s.cabangId, input, id);
    const baru: Barang = {
      ...lama, kode, nama,
      kategori: bersih(input.kategori) || 'Umum',
      satuan: bersih(input.satuan),
      stokMinimum: bulat(input.stokMinimum),
      lokasi: bersih(input.lokasi),
      hargaBeli: input.hargaBeli,
      diubah: sekarang(),
    };
    await db.barang.put(baru);
    await db.belanja.where('barangId').equals(id).filter((i) => i.sudahDibeli === 0).modify({ nama: baru.nama, satuan: baru.satuan });
    await evaluasiPeringatan(lama, baru);
    return baru;
  });
}

/** Ubah banyak batas minimum sekaligus (halaman Limit Barang). */
export async function simpanLimit(perubahan: Record<string, number>) {
  const s = butuh('limit');
  const entri = Object.entries(perubahan);
  for (const [, v] of entri) if (!Number.isFinite(v) || v < 0) throw new ValidasiError('Batas minimum harus angka 0 atau lebih.');
  if (AWAN) {
    for (const [id] of entri) await barangCabang(id, s);
    await rpc('simpan_limit', { p: perubahan });
    await sesudah('barang', 'notifikasi');
    return entri.length;
  }
  await db.transaction('rw', [db.barang, db.notifikasi, db.pengaturan], async () => {
    for (const [id, min] of entri) {
      const lama = await barangCabang(id, s);
      const baru = { ...lama, stokMinimum: bulat(min), diubah: sekarang() };
      await db.barang.put(baru);
      await evaluasiPeringatan(lama, baru);
    }
  });
  return entri.length;
}

/** Hapus = arsipkan. Riwayat transaksi tetap ada untuk laporan. */
export async function hapusBarang(id: string) {
  const s = butuh('kelolaBarang');
  if (AWAN) {
    await barangCabang(id, s);
    await rpc('hapus_barang', { p_id: id });
    return sesudah('barang', 'belanja', 'notifikasi');
  }
  await db.transaction('rw', [db.barang, db.belanja, db.notifikasi], async () => {
    await barangCabang(id, s);
    await db.barang.update(id, { diarsipkan: 1, diubah: sekarang() });
    await db.belanja.where('barangId').equals(id).filter((i) => i.sudahDibeli === 0).delete();
    await db.notifikasi.where('barangId').equals(id).modify({ dibaca: 1 });
  });
}

// ───────────────────────── Transaksi ─────────────────────────

export interface InfoTransaksi {
  waktu?: string;
  hargaBeli?: number;
  pemasok?: string;
  keperluan?: string;
  keterangan?: string;
}

/**
 * Satu-satunya fungsi yang mengubah stok lewat masuk/keluar. Berjalan dalam
 * satu transaksi database: validasi → simpan transaksi → perbarui stok →
 * evaluasi peringatan.
 */
export async function catatTransaksi(barangId: string, jenis: 'masuk' | 'keluar', jumlahInput: number, info: InfoTransaksi = {}): Promise<Transaksi> {
  const s = butuh('transaksi');
  const jumlah = bulat(jumlahInput);
  if (!Number.isFinite(jumlah) || jumlah <= 0) throw new ValidasiError('Jumlah harus lebih dari 0.', 'jumlah');
  if (jumlah > 1_000_000_000) throw new ValidasiError('Jumlah terlalu besar.', 'jumlah');
  const waktu = info.waktu ? new Date(info.waktu) : new Date();
  if (Number.isNaN(waktu.getTime())) throw new ValidasiError('Tanggal tidak valid.', 'waktu');
  if (waktu.getTime() > Date.now() + 5 * 60_000) throw new ValidasiError('Tanggal tidak boleh di masa depan.', 'waktu');
  if (info.hargaBeli !== undefined && (!Number.isFinite(info.hargaBeli) || info.hargaBeli < 0))
    throw new ValidasiError('Harga beli tidak valid.', 'hargaBeli');

  if (AWAN) {
    await barangCabang(barangId, s);
    const t = await rpc<Transaksi>('catat_transaksi', {
      p_barang: barangId, p_jenis: jenis, p_jumlah: jumlah,
      p_info: { ...info, waktu: waktu.toISOString() },
    });
    await sesudah('barang', 'transaksi', 'notifikasi');
    return (await db.transaksi.get(t.id)) ?? t;
  }

  return db.transaction('rw', [db.barang, db.transaksi, db.notifikasi, db.pengaturan], async () => {
    const b = await barangCabang(barangId, s);
    if (jenis === 'keluar' && jumlah > b.stok) {
      throw new ValidasiError(
        b.stok <= 0
          ? `Stok ${b.nama} habis. Catat barang masuk terlebih dahulu.`
          : `Stok ${b.nama} hanya ${qty(b.stok, b.satuan)}. Kurangi jumlah keluar.`,
        'jumlah',
      );
    }
    const stokSetelah = bulat(jenis === 'masuk' ? b.stok + jumlah : b.stok - jumlah);
    const now = sekarang();
    const t: Transaksi = {
      id: uid(), cabangId: s.cabangId, ...jejak(s), barangId: b.id, namaBarang: b.nama, satuan: b.satuan, jenis, jumlah,
      stokSebelum: b.stok, stokSetelah, waktu: waktu.toISOString(), dicatat: now,
      hargaBeli: jenis === 'masuk' ? info.hargaBeli : undefined,
      pemasok: jenis === 'masuk' ? bersih(info.pemasok) || undefined : undefined,
      keperluan: jenis === 'keluar' ? bersih(info.keperluan) || undefined : undefined,
      keterangan: bersih(info.keterangan) || undefined,
    };
    await db.transaksi.add(t);
    const baru: Barang = {
      ...b, stok: stokSetelah, diubah: now,
      hargaBeli: jenis === 'masuk' && info.hargaBeli !== undefined ? info.hargaBeli : b.hargaBeli,
    };
    await db.barang.put(baru);
    await buatNotif(s.cabangId, {
      jenis,
      judul: jenis === 'masuk' ? 'Barang masuk tercatat' : 'Barang keluar tercatat',
      pesan: `${b.nama} ${jenis === 'masuk' ? '+' : '−'}${qty(jumlah, b.satuan)} oleh ${s.nama}. Stok sekarang ${qty(stokSetelah, b.satuan)}.`,
      barangId: b.id, tautan: `/stok/${b.id}`,
    });
    await evaluasiPeringatan(b, baru);
    return t;
  });
}

/** Koreksi stok (stok opname): set stok ke hasil hitung fisik. */
export async function koreksiStok(barangId: string, stokFisik: number, alasan: string) {
  const s = butuh('koreksi');
  const target = bulat(stokFisik);
  if (!Number.isFinite(target) || target < 0) throw new ValidasiError('Stok fisik harus 0 atau lebih.', 'stok');
  if (!bersih(alasan)) throw new ValidasiError('Tuliskan alasan koreksi.', 'alasan');
  if (AWAN) {
    await barangCabang(barangId, s);
    await rpc('koreksi_stok', { p_barang: barangId, p_stok: target, p_alasan: alasan });
    return sesudah('barang', 'transaksi', 'notifikasi');
  }
  return db.transaction('rw', [db.barang, db.transaksi, db.notifikasi, db.pengaturan], async () => {
    const b = await barangCabang(barangId, s);
    const selisih = bulat(target - b.stok);
    if (selisih === 0) throw new ValidasiError('Stok fisik sama dengan stok tercatat.', 'stok');
    const now = sekarang();
    await db.transaksi.add({
      id: uid(), cabangId: s.cabangId, ...jejak(s), barangId: b.id, namaBarang: b.nama, satuan: b.satuan,
      jenis: 'penyesuaian', jumlah: selisih, stokSebelum: b.stok, stokSetelah: target, waktu: now, dicatat: now,
      keterangan: bersih(alasan),
    });
    const baru = { ...b, stok: target, diubah: now };
    await db.barang.put(baru);
    await evaluasiPeringatan(b, baru);
  });
}

// ───────────────────────── Jadwal Belanja ─────────────────────────

export interface InputBelanja {
  barangId?: string;
  nama: string;
  jumlah: number;
  satuan: string;
  prioritas: Prioritas;
  catatan: string;
  tanggal: string;
}

function validasiBelanja(i: InputBelanja) {
  if (!bersih(i.nama)) throw new ValidasiError('Nama barang wajib diisi.', 'nama');
  if (!Number.isFinite(i.jumlah) || i.jumlah <= 0) throw new ValidasiError('Jumlah harus lebih dari 0.', 'jumlah');
  if (!bersih(i.satuan)) throw new ValidasiError('Satuan wajib diisi.', 'satuan');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.tanggal)) throw new ValidasiError('Tanggal belanja wajib diisi.', 'tanggal');
}

async function cariDuplikatBelanja(cabangId: string, i: { barangId?: string; nama: string; tanggal: string }, kecuali?: string) {
  return db.belanja
    .where('[cabangId+tanggal]').equals([cabangId, i.tanggal])
    .filter((x) => x.id !== kecuali && x.sudahDibeli === 0 && (i.barangId ? x.barangId === i.barangId : samaNama(x.nama, bersih(i.nama))))
    .first();
}

async function belanjaCabang(id: string, s: Sesi) {
  const i = await db.belanja.get(id);
  if (!i || i.cabangId !== s.cabangId) throw new ValidasiError('Item belanja tidak ditemukan.');
  return i;
}

export async function tambahBelanja(i: InputBelanja) {
  const s = butuh('belanja');
  validasiBelanja(i);
  const dup = await cariDuplikatBelanja(s.cabangId, i);
  if (dup) throw new ValidasiError(`${dup.nama} sudah ada di daftar belanja ${tanggal(i.tanggal)}.`, 'nama');
  if (AWAN) {
    await rpc('simpan_belanja', { p_id: null, p: { ...i, cabangId: s.cabangId } });
    return sesudah('belanja', 'notifikasi');
  }
  await db.belanja.add({
    id: uid(), cabangId: s.cabangId, barangId: i.barangId, nama: bersih(i.nama), jumlah: bulat(i.jumlah),
    satuan: bersih(i.satuan), prioritas: i.prioritas, catatan: bersih(i.catatan), tanggal: i.tanggal,
    sudahDibeli: 0, dibuat: sekarang(),
  });
  await cekJadwalBelanja(s.cabangId);
}

export async function ubahBelanja(id: string, i: InputBelanja) {
  const s = butuh('belanja');
  await belanjaCabang(id, s);
  validasiBelanja(i);
  const dup = await cariDuplikatBelanja(s.cabangId, i, id);
  if (dup) throw new ValidasiError(`${dup.nama} sudah ada di daftar belanja ${tanggal(i.tanggal)}.`, 'nama');
  if (AWAN) {
    await rpc('simpan_belanja', { p_id: id, p: i });
    return sesudah('belanja', 'notifikasi');
  }
  await db.belanja.update(id, {
    barangId: i.barangId, nama: bersih(i.nama), jumlah: bulat(i.jumlah), satuan: bersih(i.satuan),
    prioritas: i.prioritas, catatan: bersih(i.catatan), tanggal: i.tanggal,
  });
  await cekJadwalBelanja(s.cabangId);
}

export async function setSudahDibeli(id: string, sudah: boolean) {
  const s = butuh('belanja');
  await belanjaCabang(id, s);
  if (AWAN) {
    await db.belanja.update(id, { sudahDibeli: sudah ? 1 : 0 });
    await rpc('set_dibeli', { p_id: id, p_sudah: sudah });
    return sesudah('belanja');
  }
  await db.belanja.update(id, { sudahDibeli: sudah ? 1 : 0, dibeliPada: sudah ? sekarang() : undefined });
}

export async function hapusBelanja(id: string) {
  const s = butuh('belanja');
  await belanjaCabang(id, s);
  if (AWAN) {
    await rpc('hapus_belanja', { p_id: id });
    return sesudah('belanja', 'notifikasi');
  }
  await db.belanja.delete(id);
}

/** Tambah satu barang ke jadwal belanja (default besok). Return false bila sudah ada. */
export async function tambahKeBelanja(b: Barang, tgl = besok()): Promise<boolean> {
  const s = butuh('belanja');
  const dup = await cariDuplikatBelanja(s.cabangId, { barangId: b.id, nama: b.nama, tanggal: tgl });
  if (dup) return false;
  if (AWAN) {
    const ok = await rpc<boolean>('tambah_ke_belanja', { p_barang: b.id, p_tanggal: tgl });
    await sesudah('belanja', 'notifikasi');
    return ok;
  }
  const { ambangHampirPersen } = await getPengaturan();
  await tambahBelanja({
    barangId: b.id, nama: b.nama, jumlah: saranBeli(b), satuan: b.satuan,
    prioritas: isKritis(statusBarang(b, ambangHampirPersen)) ? 'tinggi' : 'sedang',
    catatan: `Stok tinggal ${qty(b.stok, b.satuan)}`, tanggal: tgl,
  });
  return true;
}

/** Tambah semua barang kritis cabang aktif yang belum ada di jadwal. */
export async function tambahSemuaKritisKeBelanja(tgl = besok()) {
  const s = butuh('belanja');
  if (AWAN) {
    const n = await rpc<number>('tambah_kritis_ke_belanja', { p_cabang: s.cabangId, p_tanggal: tgl });
    await sesudah('belanja', 'notifikasi');
    return n;
  }
  const { ambangHampirPersen } = await getPengaturan();
  const kritis = (await barangAktif(s.cabangId)).filter((b) => isKritis(statusBarang(b, ambangHampirPersen)));
  let n = 0;
  for (const b of kritis) if (await tambahKeBelanja(b, tgl)) n++;
  return n;
}

// ───────────────────────── Setup, seed, backup, reset ─────────────────────────

const SEMUA_TABEL = () => [db.barang, db.transaksi, db.belanja, db.notifikasi, db.pengaturan, db.cabang, db.pengguna];

async function kosongkanSemua() {
  await db.transaction('rw', SEMUA_TABEL(), async () => {
    await Promise.all(SEMUA_TABEL().map((t) => t.clear()));
  });
}

export interface InputSetup {
  namaUsaha: string;
  namaCabang: string;
  namaPemilik: string;
  username: string;
  pin: string;
  /** Mode online: isi contoh barang ke cabang pertama. */
  contoh?: boolean;
}

/** Penyiapan pertama: usaha, cabang pertama, dan akun pemilik. */
export async function setupAwal(i: InputSetup, penggunaId = uid(), siap?: (id: string) => void): Promise<string> {
  if (AWAN) {
    if (!validSandi(i.pin)) throw new ValidasiError(`Kata sandi ${ATURAN_SANDI}.`, 'pin');
    await rpc('setup_awal', { p_nama_usaha: i.namaUsaha, p_nama_cabang: i.namaCabang, p_nama: i.namaPemilik, p_username: i.username, p_sandi: i.pin });
    const p = await loginAwan(i.username, i.pin, siap);
    const cabang = await db.cabang.toCollection().first();
    if (i.contoh && cabang) {
      await rpc('isi_contoh', { p_cabang: cabang.id });
      await sesudah('barang', 'transaksi', 'notifikasi', 'belanja');
    }
    return p.id;
  }
  if ((await getPengaturan()).sudahSetup) throw new ValidasiError('Aplikasi sudah disiapkan.');
  if (!bersih(i.namaUsaha)) throw new ValidasiError('Nama usaha wajib diisi.', 'namaUsaha');
  if (!bersih(i.namaCabang)) throw new ValidasiError('Nama cabang wajib diisi.', 'namaCabang');
  if (!bersih(i.namaPemilik)) throw new ValidasiError('Nama pemilik wajib diisi.', 'namaPemilik');
  const username = bersih(i.username).toLowerCase();
  if (!/^[a-z0-9._-]{3,20}$/.test(username)) throw new ValidasiError('Username 3–20 karakter: huruf kecil, angka, titik, garis.', 'username');
  if (!validPin(i.pin)) throw new ValidasiError('PIN harus 4–6 angka.', 'pin');
  await kosongkanSemua();
  const salt = uid();
  const pinHash = await hashPin(salt, i.pin);
  const now = sekarang();
  await db.transaction('rw', SEMUA_TABEL(), async () => {
    await db.cabang.add({ id: uid(), nama: bersih(i.namaCabang), alamat: '', dibuat: now, aktif: 1 });
    await db.pengguna.add({ id: penggunaId, nama: bersih(i.namaPemilik), username, salt, pinHash, peran: 'pemilik', aktif: 1, dibuat: now });
    await db.pengaturan.put({ ...PENGATURAN_DEFAULT, namaUsaha: bersih(i.namaUsaha), sudahSetup: true });
  });
  return penggunaId;
}

/** Akun data contoh (ditampilkan di layar masuk). */
export const AKUN_CONTOH = [
  { username: 'pemilik', pin: '1234', nama: 'Budi (Pemilik)', peran: 'pemilik' as Peran, cabang: null },
  { username: 'admin.pusat', pin: '1111', nama: 'Sari', peran: 'admin' as Peran, cabang: 'Cabang Pusat' },
  { username: 'staf.timur', pin: '2222', nama: 'Andi', peran: 'staf' as Peran, cabang: 'Cabang Timur' },
];

type SeedBarang = [string, string, string, number, number, string, number];
type SeedRiwayat = [number, string, string, 'masuk' | 'keluar', number, InfoTransaksi];

async function seedCabang(cabangId: string, barang: SeedBarang[], riwayat: SeedRiwayat[], belanja: [string, number, Prioritas][], pencatat: { penggunaId: string; namaPengguna: string }) {
  const awal = new Map(barang.map((c) => [c[0], c[3]]));
  for (const [, , nama, jenis, jml] of riwayat) awal.set(nama, awal.get(nama)! + (jenis === 'masuk' ? -jml : jml));
  const tglAwal = tambahHari(hariIni(), -7);
  const pada = (hari: number, j: string) => new Date(`${tambahHari(hariIni(), hari)}T${j}:00`).toISOString();
  const ids = new Map<string, string>();
  let n = 1;
  for (const [nama, kategori, satuan, , min, lokasi, harga] of barang) {
    const id = uid();
    ids.set(nama, id);
    const s = awal.get(nama)!;
    const waktu = new Date(`${tglAwal}T08:00:00`).toISOString();
    await db.barang.add({ id, cabangId, kode: `BRG-${String(n++).padStart(4, '0')}`, nama, kategori, satuan, stok: s, stokMinimum: min, lokasi, hargaBeli: harga, dibuat: waktu, diubah: waktu, diarsipkan: 0 });
    await db.transaksi.add({ id: uid(), cabangId, ...pencatat, barangId: id, namaBarang: nama, satuan, jenis: 'masuk', jumlah: s, stokSebelum: 0, stokSetelah: s, waktu, dicatat: waktu, hargaBeli: harga, keterangan: 'Stok awal' });
  }
  for (const [hari, j, nama, jenis, jml, info] of riwayat) {
    const b = (await db.barang.get(ids.get(nama)!))!;
    const setelah = bulat(jenis === 'masuk' ? b.stok + jml : b.stok - jml);
    const waktu = pada(hari, j);
    await db.transaksi.add({ id: uid(), cabangId, ...pencatat, barangId: b.id, namaBarang: b.nama, satuan: b.satuan, jenis, jumlah: jml, stokSebelum: b.stok, stokSetelah: setelah, waktu, dicatat: waktu, hargaBeli: info.hargaBeli, pemasok: info.pemasok, keperluan: info.keperluan });
    await db.barang.update(b.id, { stok: setelah, diubah: waktu });
  }
  for (const b of await db.barang.where('cabangId').equals(cabangId).toArray()) {
    const st = statusBarang(b, PENGATURAN_DEFAULT.ambangHampirPersen);
    if (st !== 'aman')
      await db.notifikasi.add({
        id: uid(), cabangId, jenis: isKritis(st) ? 'kritis' : 'hampir_habis', judul: isKritis(st) ? 'Stok kritis!' : 'Stok hampir habis',
        pesan: `${b.nama} tinggal ${qty(b.stok, b.satuan)} (minimum ${qty(b.stokMinimum, b.satuan)}).`,
        barangId: b.id, tautan: `/stok/${b.id}`, waktu: b.diubah, dibaca: 0,
      });
  }
  for (const [nama, jml, prio] of belanja) {
    const b = (await db.barang.get(ids.get(nama)!))!;
    await db.belanja.add({ id: uid(), cabangId, barangId: b.id, nama, jumlah: jml, satuan: b.satuan, prioritas: prio, catatan: '', tanggal: besok(), sudahDibeli: 0, dibuat: sekarang() });
  }
}

/** Isi database dengan data contoh 2 cabang + 3 akun (stok = akumulasi transaksi). */
/** Mode online: isi contoh barang ke cabang aktif yang masih kosong. */
export async function isiContohCabang() {
  const s = butuh('kelolaBarang');
  const n = await rpc<number>('isi_contoh', { p_cabang: s.cabangId });
  await sesudah('barang', 'transaksi', 'notifikasi', 'belanja');
  return n;
}

export async function isiDataContoh(namaUsaha = 'Toko Saya') {
  await kosongkanSemua();
  const now = sekarang();
  const pusat: Cabang = { id: uid(), nama: 'Cabang Pusat', alamat: 'Jl. Merdeka No. 1', dibuat: now, aktif: 1 };
  const timur: Cabang = { id: uid(), nama: 'Cabang Timur', alamat: 'Jl. Melati No. 8', dibuat: now, aktif: 1 };
  const akun: Pengguna[] = [];
  for (const a of AKUN_CONTOH) {
    const salt = uid();
    akun.push({
      id: uid(), nama: a.nama.replace(' (Pemilik)', ''), username: a.username, salt, pinHash: await hashPin(salt, a.pin), peran: a.peran,
      cabangId: a.cabang === 'Cabang Pusat' ? pusat.id : a.cabang === 'Cabang Timur' ? timur.id : undefined, aktif: 1, dibuat: now,
    });
  }
  const jejakPusat = { penggunaId: akun[1].id, namaPengguna: akun[1].nama };
  const jejakTimur = { penggunaId: akun[2].id, namaPengguna: akun[2].nama };

  await db.transaction('rw', SEMUA_TABEL(), async () => {
    await db.pengaturan.put({ ...PENGATURAN_DEFAULT, namaUsaha: bersih(namaUsaha) || 'Toko Saya', sudahSetup: true, dataContoh: true });
    await db.cabang.bulkAdd([pusat, timur]);
    await db.pengguna.bulkAdd(akun);
    await seedCabang(
      pusat.id,
      [
        ['Gula Pasir', 'Bahan Pokok', 'kg', 2, 5, 'Rak A1', 14500],
        ['Susu', 'Minuman', 'pcs', 30, 12, 'Kulkas', 6000],
        ['Kopi', 'Minuman', 'pack', 4, 6, 'Rak B2', 18000],
        ['Roti', 'Roti & Kue', 'pcs', 5, 10, 'Etalase', 4000],
        ['Beras', 'Bahan Pokok', 'kg', 50, 20, 'Gudang', 13000],
        ['Minyak Goreng', 'Bahan Pokok', 'liter', 18, 6, 'Rak A2', 17000],
        ['Telur', 'Bahan Pokok', 'kg', 12, 5, 'Rak A3', 28000],
        ['Teh Celup', 'Minuman', 'dus', 4, 3, 'Rak B1', 9000],
      ],
      [
        [-6, '09:10', 'Beras', 'keluar', 5, { keperluan: 'Penjualan' }],
        [-5, '10:30', 'Kopi', 'keluar', 2, { keperluan: 'Pemakaian' }],
        [-4, '15:00', 'Telur', 'keluar', 3, { keperluan: 'Penjualan' }],
        [-3, '08:45', 'Minyak Goreng', 'masuk', 6, { pemasok: 'Toko Jaya', hargaBeli: 17000 }],
        [-2, '13:20', 'Gula Pasir', 'keluar', 6, { keperluan: 'Penjualan' }],
        [-1, '14:15', 'Roti', 'keluar', 20, { keperluan: 'Penjualan' }],
        [-1, '16:20', 'Susu', 'masuk', 10, { pemasok: 'CV Segar Abadi', hargaBeli: 6000 }],
      ],
      [['Gula Pasir', 10, 'tinggi'], ['Susu', 12, 'sedang'], ['Kopi', 8, 'tinggi']],
      jejakPusat,
    );
    await seedCabang(
      timur.id,
      [
        ['Gula Pasir', 'Bahan Pokok', 'kg', 15, 5, 'Rak 1', 14500],
        ['Kopi', 'Minuman', 'pack', 10, 4, 'Rak 2', 18000],
        ['Air Mineral', 'Minuman', 'dus', 3, 5, 'Gudang', 42000],
        ['Mi Instan', 'Makanan', 'dus', 7, 4, 'Rak 3', 110000],
      ],
      [
        [-3, '11:00', 'Air Mineral', 'keluar', 4, { keperluan: 'Penjualan' }],
        [-1, '09:30', 'Kopi', 'masuk', 5, { pemasok: 'Toko Jaya', hargaBeli: 18000 }],
      ],
      [['Air Mineral', 10, 'tinggi']],
      jejakTimur,
    );
  });
}

const VERSI_BACKUP = 2;

export async function eksporBackup() {
  butuh('kelolaData');
  const [barang, transaksi, belanja, notifikasi, pengaturan, cabang, pengguna] = await Promise.all(SEMUA_TABEL().map((t) => t.toArray()));
  return { aplikasi: 'manajemen-stok-barang', versi: VERSI_BACKUP, dibuat: sekarang(), barang, transaksi, belanja, notifikasi, pengaturan, cabang, pengguna };
}

export async function imporBackup(json: unknown) {
  butuh('kelolaData');
  if (AWAN) throw new ValidasiError('Pulihkan cadangan hanya tersedia di mode perangkat. Data online sudah tersimpan aman di server.');
  const d = json as Record<string, unknown[]> & { aplikasi?: string; versi?: number };
  if (!d || d.aplikasi !== 'manajemen-stok-barang' || d.versi !== VERSI_BACKUP || !Array.isArray(d.barang) || !Array.isArray(d.cabang) || !Array.isArray(d.pengguna))
    throw new ValidasiError('File cadangan tidak dikenali atau versinya tidak cocok.');
  if (!(d.pengguna as Pengguna[]).some((p) => p.peran === 'pemilik' && p.aktif)) throw new ValidasiError('File cadangan tidak memiliki akun pemilik.');
  await db.transaction('rw', SEMUA_TABEL(), async () => {
    await Promise.all(SEMUA_TABEL().map((t) => t.clear()));
    await db.barang.bulkAdd(d.barang as never[]);
    await db.transaksi.bulkAdd((d.transaksi ?? []) as never[]);
    await db.belanja.bulkAdd((d.belanja ?? []) as never[]);
    await db.notifikasi.bulkAdd((d.notifikasi ?? []) as never[]);
    await db.cabang.bulkAdd(d.cabang as never[]);
    await db.pengguna.bulkAdd(d.pengguna as never[]);
    await db.pengaturan.bulkPut((d.pengaturan?.length ? d.pengaturan : [{ ...PENGATURAN_DEFAULT, sudahSetup: true }]) as never[]);
  });
}

/** Hapus semua data dan kembali ke layar penyiapan. Hanya pemilik. */
export async function resetAplikasi() {
  butuh('kelolaData');
  if (AWAN) {
    await rpc('reset_data');
    return sesudah('barang', 'transaksi', 'belanja', 'notifikasi');
  }
  await kosongkanSemua();
}
