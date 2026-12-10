import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Info, Loader2, Save, ShoppingCart } from 'lucide-react';
import { AppBar, Field, Kosong, Loading, Page, Sheet, StatusPill, Stepper, parseAngka, useSubmit, useToast } from '../components/ui';
import { useBarang, useKategori, usePengaturan, type BarangStatus } from '../data/hooks';
import { simpanLimit, simpanPengaturan, tambahKeBelanja, tambahSemuaKritisKeBelanja } from '../data/repo';
import { isKritis, statusBarang } from '../lib/status';
import { useAuth } from '../data/auth';
import { qty } from '../lib/format';

export default function Limit() {
  const barang = useBarang();
  const p = usePengaturan();
  const kategori = useKategori(barang);
  const toast = useToast();
  const { busy, run } = useSubmit();
  const [ubah, setUbah] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<'semua' | 'kritis' | 'hampir'>('semua');
  const [massal, setMassal] = useState(false);
  const { boleh } = useAuth();
  const bisaUbah = boleh('limit');

  const nilai = (b: BarangStatus) => ubah[b.id] ?? String(b.stokMinimum);
  const berubah = useMemo(
    () => (barang ?? []).filter((b) => ubah[b.id] !== undefined && parseAngka(ubah[b.id]) !== b.stokMinimum),
    [barang, ubah],
  );
  const salah = berubah.filter((b) => Number.isNaN(parseAngka(ubah[b.id])) || parseAngka(ubah[b.id]) < 0);

  if (!barang || !p) return <Page><AppBar title="Limit Barang" tone="purple" /><Loading /></Page>;

  const pratinjau = (b: BarangStatus) => {
    const m = parseAngka(nilai(b));
    return Number.isNaN(m) ? b.status : statusBarang({ stok: b.stok, stokMinimum: m }, p.ambangHampirPersen);
  };
  const daftar = barang.filter((b) => filter === 'semua' || (filter === 'kritis' ? isKritis(pratinjau(b)) : pratinjau(b) === 'hampir'));
  const jmlKritis = barang.filter((b) => isKritis(b.status)).length;

  const simpan = () =>
    run(async () => {
      if (salah.length) return toast('gagal', `Batas minimum ${salah[0].nama} tidak valid.`);
      try {
        const n = await simpanLimit(Object.fromEntries(berubah.map((b) => [b.id, parseAngka(ubah[b.id])])));
        setUbah({});
        toast('sukses', `${n} batas minimum disimpan.`);
      } catch (e) {
        toast('gagal', (e as Error).message);
      }
    });

  const keBelanja = async (b: BarangStatus) => {
    const ok = await tambahKeBelanja(b);
    toast(ok ? 'sukses' : 'info', ok ? `${b.nama} masuk jadwal belanja besok.` : `${b.nama} sudah ada di jadwal belanja besok.`);
  };

  return (
    <Page>
      <AppBar title="Limit Barang" subtitle="Atur batas stok minimum" tone="purple" right={bisaUbah && <button className="min-h-10 rounded-full bg-white/15 px-3 text-sm font-semibold" onClick={() => setMassal(true)}>Atur Massal</button>} />
      <div className="space-y-3 p-4 pb-32">
        <div className="flex gap-2 rounded-2xl bg-purple-100 p-3 text-sm text-ink-600">
          <Info className="mt-0.5 size-4 shrink-0 text-purple-600" />
          <p>
            <b className="text-success-600">Aman</b> di atas batas, <b className="text-warning-600">Hampir habis</b> ≤ batas +{p.ambangHampirPersen}%,{' '}
            <b className="text-danger-600">Kritis</b> bila stok mencapai/di bawah batas minimum.
          </p>
        </div>

        {!bisaUbah && <p className="rounded-2xl bg-warning-100 p-3 text-sm text-ink-600">Mode lihat saja. Hanya admin cabang atau pemilik yang dapat mengubah batas minimum.</p>}
        <div className="flex gap-2">
          {([['semua', `Semua (${barang.length})`], ['kritis', 'Kritis'], ['hampir', 'Hampir habis']] as const).map(([v, l]) => (
            <button key={v} className={`chip ${filter === v ? 'border-purple-600 bg-purple-600 text-white' : 'border-line bg-white text-ink-600'}`} onClick={() => setFilter(v)} aria-pressed={filter === v}>{l}</button>
          ))}
        </div>

        {jmlKritis > 0 && (
          <button
            className="btn w-full border border-primary-100 bg-primary-50 text-sm text-primary-600"
            onClick={async () => {
              const n = await tambahSemuaKritisKeBelanja();
              toast(n ? 'sukses' : 'info', n ? `${n} barang kritis masuk jadwal belanja besok.` : 'Semua barang kritis sudah ada di jadwal belanja besok.');
            }}
          >
            <ShoppingCart className="size-4" /> Masukkan semua barang kritis ({jmlKritis}) ke belanja besok
          </button>
        )}

        {barang.length === 0 ? (
          <Kosong judul="Belum ada barang" aksi={<Link to="/stok/baru" className="btn-primary">Tambah Barang</Link>} />
        ) : daftar.length === 0 ? (
          <Kosong judul="Tidak ada barang di filter ini" />
        ) : (
          daftar.map((b) => {
            const st = pratinjau(b);
            const v = nilai(b);
            const invalid = Number.isNaN(parseAngka(v)) || parseAngka(v) < 0;
            return (
              <div key={b.id} className={`card p-4 ${isKritis(st) ? 'border-danger-600/40 bg-danger-100/30' : ''}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link to={`/stok/${b.id}`} className="block truncate font-semibold">{b.nama}</Link>
                    <p className="text-sm text-ink-600">
                      Stok: <b className={isKritis(st) ? 'text-danger-600' : ''}>{qty(b.stok, b.satuan)}</b>
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <StatusPill status={st} />
                    {isKritis(st) && (
                      <button className="flex min-h-8 items-center gap-1 rounded-full bg-primary-50 px-2.5 text-xs font-bold text-primary-600" onClick={() => keBelanja(b)}>
                        <ShoppingCart className="size-3.5" /> Belanja
                      </button>
                    )}
                  </div>
                </div>
                <label className="mt-3 block text-xs font-semibold text-ink-600" htmlFor={`min-${b.id}`}>Batas minimum</label>
                <div className={`mt-1 ${bisaUbah ? '' : 'pointer-events-none opacity-60'}`} aria-disabled={!bisaUbah}>
                  <Stepper id={`min-${b.id}`} value={v} onChange={(x) => setUbah((u) => ({ ...u, [b.id]: x }))} satuan={b.satuan} invalid={invalid} />
                </div>
              </div>
            );
          })
        )}
      </div>

      {bisaUbah && <div className="fixed bottom-0 left-1/2 z-30 w-full max-w-[480px] -translate-x-1/2 border-t border-line bg-white/95 px-4 pt-3 pb-[max(env(safe-area-inset-bottom),12px)] backdrop-blur md:max-w-[520px]">
        <button className="btn w-full bg-purple-600 text-white" disabled={busy || berubah.length === 0} onClick={simpan}>
          {busy ? <Loader2 className="size-5 animate-spin" /> : <Save className="size-5" />}
          {berubah.length ? `Simpan ${berubah.length} Perubahan` : 'Belum ada perubahan'}
        </button>
      </div>}

      <MassalSheet open={massal} onClose={() => setMassal(false)} kategori={kategori} ambang={p.ambangHampirPersen} bisaAmbang={boleh('kelolaData')} onTerapkan={(kat, min) => {
        const target = barang.filter((b) => !kat || b.kategori === kat);
        setUbah((u) => ({ ...u, ...Object.fromEntries(target.map((b) => [b.id, String(min)])) }));
        toast('info', `Batas ${min} diterapkan ke ${target.length} barang. Tekan Simpan untuk menyimpan.`);
      }} />
    </Page>
  );
}

function MassalSheet({ open, onClose, kategori, ambang, bisaAmbang, onTerapkan }: { open: boolean; onClose: () => void; kategori: string[]; ambang: number; bisaAmbang: boolean; onTerapkan: (kat: string, min: number) => void }) {
  const [kat, setKat] = useState('');
  const [min, setMin] = useState('5');
  const [amb, setAmb] = useState(String(ambang));
  const toast = useToast();
  return (
    <Sheet open={open} onClose={onClose} title="Atur Massal">
      <div className="space-y-4">
        <Field label="Kategori" htmlFor="kat-massal">
          <select id="kat-massal" className="input" value={kat} onChange={(e) => setKat(e.target.value)}>
            <option value="">Semua kategori</option>
            {kategori.map((k) => <option key={k}>{k}</option>)}
          </select>
        </Field>
        <Field label="Batas minimum yang sama">
          <Stepper value={min} onChange={setMin} />
        </Field>
        <button
          className="btn w-full bg-purple-600 text-white"
          onClick={() => {
            const m = parseAngka(min);
            if (Number.isNaN(m) || m < 0) return toast('gagal', 'Isi batas minimum 0 atau lebih.');
            onTerapkan(kat, m);
            onClose();
          }}
        >
          Terapkan ke {kat || 'semua barang'}
        </button>
        {bisaAmbang && <><hr className="border-line" />
        <Field label="Ambang “hampir habis” (% di atas minimum)" hint="Contoh 50%: minimum 10 → kuning saat stok 11–15.">
          <div className="flex gap-2">
            <input className="input" inputMode="numeric" value={amb} onChange={(e) => setAmb(e.target.value.replace(/[^0-9]/g, ''))} aria-label="Ambang persen" />
            <button
              className="btn-ghost shrink-0"
              onClick={async () => {
                try {
                  await simpanPengaturan({ ambangHampirPersen: Number(amb) });
                  toast('sukses', 'Ambang hampir habis disimpan.');
                } catch (e) {
                  toast('gagal', (e as Error).message);
                }
              }}
            >
              Simpan
            </button>
          </div>
        </Field></>}
      </div>
    </Sheet>
  );
}
