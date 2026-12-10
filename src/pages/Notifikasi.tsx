import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowUp, CalendarClock, CheckCheck, PackagePlus, Trash2, TriangleAlert, X } from 'lucide-react';
import { AppBar, Kosong, Loading, Page, useKonfirmasi, useToast } from '../components/ui';
import { useNotifikasi } from '../data/hooks';
import { hapusNotifikasi, hapusNotifikasiDibaca, tandaiDibaca, tandaiSemuaDibaca } from '../data/repo';
import type { JenisNotifikasi, Notifikasi as N } from '../data/db';
import { labelHari, relatif, tanggalJam, tglKey } from '../lib/format';

const IKON: Record<JenisNotifikasi, { Icon: typeof X; cls: string }> = {
  kritis: { Icon: TriangleAlert, cls: 'bg-danger-100 text-danger-600' },
  hampir_habis: { Icon: TriangleAlert, cls: 'bg-warning-100 text-warning-600' },
  barang_baru: { Icon: PackagePlus, cls: 'bg-primary-50 text-primary-600' },
  masuk: { Icon: ArrowDown, cls: 'bg-success-100 text-success-600' },
  keluar: { Icon: ArrowUp, cls: 'bg-orange-100 text-orange-600' },
  jadwal_belanja: { Icon: CalendarClock, cls: 'bg-purple-100 text-purple-600' },
};

const FILTER: [string, string, (n: N) => boolean][] = [
  ['semua', 'Semua', () => true],
  ['baru', 'Belum dibaca', (n) => !n.dibaca],
  ['stok', 'Stok', (n) => n.jenis === 'kritis' || n.jenis === 'hampir_habis'],
  ['transaksi', 'Transaksi', (n) => n.jenis === 'masuk' || n.jenis === 'keluar' || n.jenis === 'barang_baru'],
  ['belanja', 'Belanja', (n) => n.jenis === 'jadwal_belanja'],
];

export default function Notifikasi() {
  const list = useNotifikasi();
  const nav = useNavigate();
  const toast = useToast();
  const konfirmasi = useKonfirmasi();
  const [f, setF] = useState('semua');

  const tampil = useMemo(() => (list ?? []).filter(FILTER.find(([v]) => v === f)![2]), [list, f]);
  const grup = useMemo(() => {
    const m = new Map<string, N[]>();
    for (const n of tampil) m.set(tglKey(n.waktu), [...(m.get(tglKey(n.waktu)) ?? []), n]);
    return [...m.entries()];
  }, [tampil]);
  const belum = (list ?? []).filter((n) => !n.dibaca).length;
  const sudah = (list ?? []).length - belum;

  const buka = async (n: N) => {
    if (!n.dibaca) await tandaiDibaca(n.id);
    if (n.tautan) nav(n.tautan);
  };

  return (
    <Page nav>
      <AppBar
        title="Notifikasi"
        subtitle={belum ? `${belum} belum dibaca` : 'Semua sudah dibaca'}
        back={false}
        right={
          <>
            <button className="icon-btn hover:bg-white/15 disabled:opacity-40" disabled={!belum} onClick={async () => { await tandaiSemuaDibaca(); toast('sukses', 'Semua notifikasi ditandai dibaca.'); }} aria-label="Tandai semua dibaca"><CheckCheck className="size-5" /></button>
            <button
              className="icon-btn hover:bg-white/15 disabled:opacity-40"
              disabled={!sudah}
              aria-label="Hapus notifikasi yang sudah dibaca"
              onClick={async () => {
                if (!(await konfirmasi({ judul: 'Hapus notifikasi lama?', pesan: `${sudah} notifikasi yang sudah dibaca akan dihapus.`, ok: 'Hapus', bahaya: true }))) return;
                await hapusNotifikasiDibaca();
                toast('sukses', 'Notifikasi yang sudah dibaca dihapus.');
              }}
            ><Trash2 className="size-5" /></button>
          </>
        }
      />
      <div className="space-y-3 p-4">
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
          {FILTER.map(([v, l]) => (
            <button key={v} className={`chip ${f === v ? 'border-primary-600 bg-primary-600 text-white' : 'border-line bg-white text-ink-600'}`} onClick={() => setF(v)} aria-pressed={f === v}>{l}</button>
          ))}
        </div>
        {!list ? <Loading /> : grup.length === 0 ? (
          <Kosong judul="Tidak ada notifikasi" pesan="Peringatan stok, transaksi, dan jadwal belanja akan muncul di sini." />
        ) : (
          grup.map(([tgl, items]) => (
            <section key={tgl}>
              <h2 className="mb-2 text-xs font-bold tracking-wide text-ink-400 uppercase">{labelHari(tgl)}</h2>
              <div className="space-y-2">
                {items.map((n) => {
                  const { Icon, cls } = IKON[n.jenis];
                  return (
                    <div key={n.id} className={`card flex items-start gap-3 p-3.5 ${n.dibaca ? 'opacity-70' : 'border-primary-100'}`}>
                      <button className="flex min-w-0 flex-1 items-start gap-3 text-left" onClick={() => buka(n)}>
                        <span className={`grid size-10 shrink-0 place-items-center rounded-full ${cls}`}><Icon className="size-5" /></span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="font-semibold">{n.judul}</span>
                            {!n.dibaca && <span className="size-2 rounded-full bg-danger-600" aria-label="Belum dibaca" />}
                          </span>
                          <span className="block text-sm text-ink-600">{n.pesan}</span>
                          <span className="mt-0.5 block text-[11px] text-ink-400" title={tanggalJam(n.waktu)}>{tanggalJam(n.waktu)} · {relatif(n.waktu)}</span>
                        </span>
                      </button>
                      <button className="icon-btn -mt-1 -mr-2 size-9 text-ink-400 hover:bg-bg" onClick={() => hapusNotifikasi(n.id)} aria-label="Hapus notifikasi"><X className="size-4" /></button>
                    </div>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </div>
    </Page>
  );
}
