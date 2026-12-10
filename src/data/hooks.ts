import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import Dexie from 'dexie';
import { db, PENGATURAN_DEFAULT, type Barang, type StatusStok } from './db';
import { useAuth } from './auth';
import { statusBarang, isKritis } from '../lib/status';
import { besok, hariIni } from '../lib/format';

/** Semua query di bawah otomatis difilter ke cabang aktif dan reaktif terhadap perubahan data. */
const useCabangId = () => useAuth().cabang.id;

export function usePengaturan() {
  return useLiveQuery(async () => (await db.pengaturan.get('app')) ?? PENGATURAN_DEFAULT, [], undefined);
}

export type BarangStatus = Barang & { status: StatusStok };

/** Semua barang aktif cabang ini + statusnya. `undefined` selama memuat. */
export function useBarang(): BarangStatus[] | undefined {
  const cabangId = useCabangId();
  const p = usePengaturan();
  const list = useLiveQuery(() => db.barang.where('[cabangId+diarsipkan]').equals([cabangId, 0]).toArray(), [cabangId]);
  return useMemo(() => {
    if (!list || !p) return undefined;
    return list
      .map((b) => ({ ...b, status: statusBarang(b, p.ambangHampirPersen) }))
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }, [list, p]);
}

export function useBarangById(id?: string) {
  const cabangId = useCabangId();
  const p = usePengaturan();
  const b = useLiveQuery(async () => {
    if (!id) return null;
    const x = await db.barang.get(id);
    return x && x.cabangId === cabangId ? x : null;
  }, [id, cabangId]);
  return useMemo(() => {
    if (b === undefined || !p) return undefined;
    if (!b) return null;
    return { ...b, status: statusBarang(b, p.ambangHampirPersen) } as BarangStatus;
  }, [b, p]);
}

/** Ringkasan untuk beranda. */
export function useRingkasan() {
  const barang = useBarang();
  return useMemo(() => {
    if (!barang) return undefined;
    const kritis = barang
      .filter((b) => isKritis(b.status))
      .sort((a, b) => a.stok / Math.max(a.stokMinimum, 1e-9) - b.stok / Math.max(b.stokMinimum, 1e-9));
    const hampir = barang.filter((b) => b.status === 'hampir');
    const statusUmum: 'Aman' | 'Perhatian' | 'Kritis' = kritis.length ? 'Kritis' : hampir.length ? 'Perhatian' : 'Aman';
    return {
      totalJenis: barang.length,
      totalStok: barang.reduce((s, b) => s + b.stok, 0),
      satuanSama: new Set(barang.map((b) => b.satuan)).size <= 1,
      aman: barang.length - kritis.length - hampir.length,
      kritis,
      hampir,
      statusUmum,
      nilaiStok: barang.reduce((s, b) => s + b.stok * (b.hargaBeli ?? 0), 0),
    };
  }, [barang]);
}

const rentangCabang = (cabangId: string) =>
  db.transaksi.where('[cabangId+waktu]').between([cabangId, Dexie.minKey], [cabangId, Dexie.maxKey]);

export function useTransaksiTerbaru(limit = 5) {
  const cabangId = useCabangId();
  return useLiveQuery(() => rentangCabang(cabangId).reverse().limit(limit).toArray(), [cabangId, limit]);
}

export function useTransaksiBarang(barangId?: string) {
  return useLiveQuery(
    () => (barangId ? db.transaksi.where('barangId').equals(barangId).reverse().sortBy('waktu') : []),
    [barangId],
  );
}

/** Transaksi cabang aktif, atau semua cabang bila `semuaCabang`. Terbaru dulu. */
export function useSemuaTransaksi(semuaCabang = false) {
  const cabangId = useCabangId();
  return useLiveQuery(
    () => (semuaCabang ? db.transaksi.orderBy('waktu').reverse().toArray() : rentangCabang(cabangId).reverse().toArray()),
    [cabangId, semuaCabang],
  );
}

export function useBelanja() {
  const cabangId = useCabangId();
  return useLiveQuery(() => db.belanja.where('cabangId').equals(cabangId).sortBy('tanggal'), [cabangId]);
}

/** Jadwal belanja besok (atau jadwal terdekat yang belum lewat bila besok kosong). */
export function useJadwalDashboard() {
  const cabangId = useCabangId();
  return useLiveQuery(async () => {
    const aktif = (
      await db.belanja
        .where('[cabangId+tanggal]')
        .between([cabangId, hariIni()], [cabangId, Dexie.maxKey])
        .filter((i) => i.sudahDibeli === 0)
        .toArray()
    ).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
    if (!aktif.length) return { tanggal: besok(), items: [] };
    const target = aktif.some((i) => i.tanggal === besok()) ? besok() : aktif[0].tanggal;
    const urut = { tinggi: 0, sedang: 1, rendah: 2 };
    const items = aktif
      .filter((i) => i.tanggal === target)
      .sort((a, b) => urut[a.prioritas] - urut[b.prioritas] || a.nama.localeCompare(b.nama, 'id'));
    return { tanggal: target, items };
  }, [cabangId]);
}

export function useNotifikasi() {
  const cabangId = useCabangId();
  return useLiveQuery(
    () => db.notifikasi.where('[cabangId+waktu]').between([cabangId, Dexie.minKey], [cabangId, Dexie.maxKey]).reverse().toArray(),
    [cabangId],
  );
}

export function useJumlahBelumDibaca() {
  const cabangId = useCabangId();
  return useLiveQuery(() => db.notifikasi.where('[cabangId+dibaca]').equals([cabangId, 0]).count(), [cabangId], 0);
}

export function useKategori(barang?: Barang[]) {
  return useMemo(
    () => [...new Set((barang ?? []).map((b) => b.kategori).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id')),
    [barang],
  );
}

export function useCabangSemua() {
  return useLiveQuery(() => db.cabang.orderBy('nama').toArray(), []);
}

export function usePenggunaSemua() {
  return useLiveQuery(() => db.pengguna.orderBy('username').toArray(), []);
}
