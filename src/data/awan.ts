/**
 * Mode online (Supabase): data disimpan di server sehingga bisa dipakai banyak
 * pengguna di banyak HP sekaligus. Dexie dipakai sebagai salinan lokal (cache)
 * agar layar tetap cepat dan bisa dibaca saat sinyal putus; semua perubahan
 * dikirim ke fungsi server (RPC) yang memvalidasi hak akses & stok.
 *
 * Aktif bila VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY diisi.
 */
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { Table } from 'dexie';
import { db, PENGATURAN_DEFAULT, type Pengguna } from './db';

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const AWAN = !!(URL && KEY);
export const DOMAIN_AKUN = 'stokbarang.app';
export const emailDari = (username: string) => `${username.trim().toLowerCase()}@${DOMAIN_AKUN}`;

let _sb: SupabaseClient | null = null;
export const sb = () => {
  if (!_sb) _sb = createClient(URL!, KEY!, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'msb-auth' } });
  return _sb;
};

/** Galat dengan nama field (untuk menandai input yang salah). Dibuat di repo.ts. */
type BuatGalat = (pesan: string, field?: string) => Error;
let buatGalat: BuatGalat = (p) => new Error(p);
export const setPembuatGalat = (f: BuatGalat) => {
  buatGalat = f;
};

interface GalatSb {
  message: string;
  hint?: string | null;
  code?: string;
}

export function terjemahkan(e: GalatSb | Error | unknown): Error {
  const g = e as GalatSb;
  const pesan = g?.message ?? String(e);
  if (/Failed to fetch|NetworkError|Load failed|fetch failed/i.test(pesan))
    return buatGalat('Tidak bisa terhubung ke server. Periksa koneksi internet lalu coba lagi.');
  if (/JWT|not authenticated|refresh token/i.test(pesan)) return buatGalat('Sesi berakhir. Silakan keluar lalu masuk kembali.');
  if (g?.code === '23505') return buatGalat('Data yang sama sudah ada.');
  if (g?.code === 'PGRST202' || g?.code === 'PGRST205' || g?.code === '42883')
    return buatGalat('Database Supabase belum disiapkan. Jalankan supabase/schema.sql di SQL Editor.');
  const field = g?.hint?.startsWith('field:') ? g.hint.slice(6) || undefined : undefined;
  return buatGalat(pesan, field);
}

/** Panggil fungsi server; lempar galat yang ramah bila gagal. */
export async function rpc<T = unknown>(nama: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await sb().rpc(nama, args);
  if (error) throw terjemahkan(error);
  return data as T;
}

// ───────────────────────── Pemetaan baris server → cache ─────────────────────────

type Baris = Record<string, unknown>;
const ANGKA = ['stok', 'stokMinimum', 'hargaBeli', 'jumlah', 'stokSebelum', 'stokSetelah', 'ambangHampirPersen'];
const WAKTU = ['dibuat', 'diubah', 'waktu', 'dicatat', 'dibeliPada'];

function rapikan<T>(r: Baris): T {
  const o: Baris = {};
  for (const [k, v] of Object.entries(r)) {
    if (v === null) continue;
    if (ANGKA.includes(k)) o[k] = Number(v);
    else if (WAKTU.includes(k)) o[k] = new Date(v as string).toISOString();
    else o[k] = v;
  }
  return o as T;
}

const keProfil = (r: Baris): Pengguna => ({ ...rapikan<Pengguna>(r), pinHash: '', salt: '' });

type NamaTabel = 'pengaturan' | 'cabang' | 'profil' | 'barang' | 'transaksi' | 'belanja' | 'notifikasi';
const SEMUA: NamaTabel[] = ['pengaturan', 'cabang', 'profil', 'barang', 'belanja', 'notifikasi', 'transaksi'];

async function ambilSemua(tabel: string, urut: string, batas = Infinity): Promise<Baris[]> {
  const hasil: Baris[] = [];
  const HAL = 1000;
  for (let dari = 0; dari < batas; dari += HAL) {
    const { data, error } = await sb().from(tabel).select('*').order(urut, { ascending: false }).range(dari, Math.min(dari + HAL, batas) - 1);
    if (error) throw terjemahkan(error);
    hasil.push(...(data as Baris[]));
    if (data.length < HAL) break;
  }
  return hasil;
}

let transaksiTerakhir = '';
/** Naik setiap cache dikosongkan (keluar): hasil tarikan lama dibuang agar tidak mengisi ulang cache. */
let generasi = 0;
const basi = (g: number) => g !== generasi;

async function tarik(t: NamaTabel, g: number) {
  switch (t) {
    case 'pengaturan': {
      const { data, error } = await sb().from('pengaturan').select('*').eq('id', 1).maybeSingle();
      if (error) throw terjemahkan(error);
      const lama = (await db.pengaturan.get('app')) ?? PENGATURAN_DEFAULT;
      if (basi(g)) return;
      if (data) await db.pengaturan.put({ ...lama, ...rapikan<object>(data), id: 'app', sudahSetup: true, dataContoh: false });
      return;
    }
    case 'profil': {
      const rows = (await ambilSemua('profil', 'dibuat')).map(keProfil);
      if (basi(g)) return;
      await db.transaction('rw', db.pengguna, async () => {
        await db.pengguna.clear();
        await db.pengguna.bulkPut(rows);
      });
      return;
    }
    case 'transaksi': {
      // Transaksi tidak pernah diubah: cukup ambil yang baru sejak tarikan terakhir.
      if (transaksiTerakhir) {
        // Mundur 2 menit: transaksi dari HP lain bisa tersimpan sedikit terlambat.
        const sejak = new Date(new Date(transaksiTerakhir).getTime() - 120_000).toISOString();
        const { data, error } = await sb().from('transaksi').select('*').gte('dicatat', sejak).order('dicatat').limit(1000);
        if (error) throw terjemahkan(error);
        if (basi(g)) return;
        if (data.length) {
          await db.transaksi.bulkPut(data.map((r) => rapikan(r)));
          transaksiTerakhir = data[data.length - 1].dicatat;
        }
        if (data.length < 1000) return;
      }
      const rows = await ambilSemua('transaksi', 'dicatat');
      if (basi(g)) return;
      transaksiTerakhir = (rows[0]?.dicatat as string) ?? '';
      await db.transaction('rw', db.transaksi, async () => {
        await db.transaksi.clear();
        await db.transaksi.bulkPut(rows.map((r) => rapikan(r)));
      });
      return;
    }
    default: {
      const rows = await ambilSemua(t, t === 'notifikasi' ? 'waktu' : 'dibuat', t === 'notifikasi' ? 500 : Infinity);
      if (basi(g)) return;
      const tabel = db[t] as unknown as Table<Baris, string>;
      await db.transaction('rw', tabel, async () => {
        await tabel.clear();
        await tabel.bulkPut(rows.map((r) => rapikan<Baris>(r)));
      });
    }
  }
}

/** Ambil ulang tabel tertentu dari server ke cache lokal. */
export async function segarkan(...tabel: NamaTabel[]) {
  const daftar = tabel.length ? tabel : SEMUA;
  const g = generasi;
  await Promise.all(daftar.filter((t) => t !== 'pengaturan').map((t) => tarik(t, g)));
  // Pengaturan terakhir: begitu "sudahSetup" tersimpan, akun & cabang sudah ada di cache.
  if (daftar.includes('pengaturan')) await tarik('pengaturan', g);
}

/** Setelah perubahan data: segarkan cache; galat jaringan di sini tidak menggagalkan aksi yang sudah tersimpan. */
export async function sesudah(...tabel: NamaTabel[]) {
  try {
    await segarkan(...tabel);
  } catch {
    /* realtime / sinkron berikutnya akan menyusul */
  }
}

// ───────────────────────── Realtime & sinkronisasi ─────────────────────────

let kanal: RealtimeChannel | null = null;
const antre = new Set<NamaTabel>();
let pewaktu: ReturnType<typeof setTimeout> | undefined;

function jadwalkan(t: NamaTabel) {
  antre.add(t);
  clearTimeout(pewaktu);
  pewaktu = setTimeout(() => {
    const daftar = [...antre];
    antre.clear();
    sesudah(...daftar);
  }, 400);
}

const segarSaatKembali = () => {
  if (document.visibilityState === 'visible') sesudah();
};

/** Mulai sinkron: tarik semua data lalu dengarkan perubahan dari HP lain. */
export async function mulaiSinkron() {
  hentikanSinkron();
  const { data } = await sb().auth.getSession();
  if (!data.session) return false;
  sb().realtime.setAuth(data.session.access_token);
  kanal = sb().channel('perubahan-stok');
  for (const t of SEMUA)
    kanal.on('postgres_changes', { event: '*', schema: 'public', table: t }, (ev) => {
      if (t === 'transaksi' && ev.eventType === 'DELETE') transaksiTerakhir = ''; // data direset: tarik ulang penuh
      jadwalkan(t);
    });
  kanal.subscribe((status) => {
    // Tersambung ulang setelah putus: tarik ulang agar tidak ada yang terlewat.
    if (status === 'SUBSCRIBED') sesudah();
  });
  document.addEventListener('visibilitychange', segarSaatKembali);
  window.addEventListener('online', segarSaatKembali);
  // Tarik data terbaru saat aplikasi dibuka (cache bisa tertinggal dari HP lain).
  sesudah();
  return true;
}

export function hentikanSinkron() {
  if (kanal) sb().removeChannel(kanal);
  kanal = null;
  document.removeEventListener('visibilitychange', segarSaatKembali);
  window.removeEventListener('online', segarSaatKembali);
}

/** Hapus salinan lokal (saat keluar) agar data tidak tertinggal di HP bersama. */
export async function kosongkanCache() {
  generasi++;
  transaksiTerakhir = '';
  clearTimeout(pewaktu);
  antre.clear();
  await db.transaction('rw', [db.barang, db.transaksi, db.belanja, db.notifikasi, db.cabang, db.pengguna], async () => {
    await Promise.all([db.barang, db.transaksi, db.belanja, db.notifikasi, db.cabang, db.pengguna].map((t) => t.clear()));
  });
}

// ───────────────────────── Status aplikasi & akun ─────────────────────────

/** Sebelum login: apakah sudah ada pemilik (menentukan layar penyiapan vs masuk). */
export async function muatStatus() {
  try {
    const s = await rpc<{ sudahSetup: boolean; namaUsaha: string }>('status_aplikasi');
    const lama = (await db.pengaturan.get('app')) ?? PENGATURAN_DEFAULT;
    await db.pengaturan.put({ ...lama, id: 'app', namaUsaha: s.namaUsaha, sudahSetup: s.sudahSetup, dataContoh: false });
    return null;
  } catch (e) {
    // Offline: pakai status terakhir yang tersimpan bila ada.
    if (await db.pengaturan.get('app')) return null;
    return terjemahkan(e).message;
  }
}

export async function login(username: string, sandi: string, siap?: (id: string) => void): Promise<Pengguna> {
  const u = username.trim().toLowerCase();
  if (!u) throw buatGalat('Username wajib diisi.', 'username');
  if (!sandi) throw buatGalat('Kata sandi wajib diisi.', 'sandi');
  const { data, error } = await sb().auth.signInWithPassword({ email: emailDari(u), password: sandi });
  if (error) {
    if (/invalid login credentials/i.test(error.message)) throw buatGalat('Username atau kata sandi salah.', 'sandi');
    if (/rate limit|too many/i.test(error.message)) throw buatGalat('Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.', 'sandi');
    throw terjemahkan(error);
  }
  const { data: p, error: e2 } = await sb().from('profil').select('*').eq('id', data.user.id).maybeSingle();
  if (e2 || !p || !p.aktif) {
    await sb().auth.signOut();
    throw e2 ? terjemahkan(e2) : buatGalat(p ? 'Akun ini dinonaktifkan. Hubungi pemilik.' : 'Akun belum terdaftar di aplikasi ini.', 'sandi');
  }
  await kosongkanCache();
  siap?.(p.id);
  await segarkan();
  return keProfil(p);
}

export async function logout() {
  hentikanSinkron();
  await kosongkanCache();
  try {
    await sb().auth.signOut();
  } catch {
    /* tetap keluar secara lokal */
  }
}

export async function idSesiServer() {
  const { data } = await sb().auth.getSession();
  return data.session?.user.id ?? null;
}

export async function gantiSandi(sandiLama: string, sandiBaru: string) {
  const { data } = await sb().auth.getUser();
  if (!data.user?.email) throw buatGalat('Sesi berakhir. Silakan masuk kembali.');
  const cek = await sb().auth.signInWithPassword({ email: data.user.email, password: sandiLama });
  if (cek.error) throw buatGalat('Kata sandi lama salah.', 'pinLama');
  const { error } = await sb().auth.updateUser({ password: sandiBaru });
  if (error) throw terjemahkan(error);
}
