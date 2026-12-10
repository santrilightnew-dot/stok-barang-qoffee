import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarDays, Check, Pencil, Plus, Share2, ShoppingCart, Trash2, Zap } from 'lucide-react';
import { AppBar, Field, Kosong, Loading, Page, Sheet, Stepper, parseAngka, useKonfirmasi, useSubmit, useToast } from '../components/ui';
import { BarangPicker } from '../components/BarangPicker';
import { useBarang, useBelanja } from '../data/hooks';
import { hapusBelanja, setSudahDibeli, tambahBelanja, tambahSemuaKritisKeBelanja, ubahBelanja, ValidasiError } from '../data/repo';
import type { ItemBelanja, Prioritas } from '../data/db';
import { besok, hariIni, labelHari, qty, tanggal } from '../lib/format';
import { SATUAN } from './BarangForm';

const PRIO: Record<Prioritas, { label: string; cls: string; urut: number }> = {
  tinggi: { label: 'Tinggi', cls: 'bg-danger-100 text-danger-600', urut: 0 },
  sedang: { label: 'Sedang', cls: 'bg-warning-100 text-warning-600', urut: 1 },
  rendah: { label: 'Rendah', cls: 'bg-success-100 text-success-600', urut: 2 },
};

export default function Belanja() {
  const semua = useBelanja();
  const barang = useBarang();
  const [sp, setSp] = useSearchParams();
  const tgl = sp.get('tanggal') ?? besok();
  const nav = useNavigate();
  const toast = useToast();
  const konfirmasi = useKonfirmasi();
  const [form, setForm] = useState<ItemBelanja | 'baru' | null>(null);

  const tanggalList = useMemo(() => {
    const s = new Set([hariIni(), besok(), tgl]);
    (semua ?? []).forEach((i) => {
      if (i.tanggal >= hariIni() || i.sudahDibeli === 0) s.add(i.tanggal);
    });
    return [...s].sort();
  }, [semua, tgl]);

  if (!semua || !barang) return <Page><AppBar title="Jadwal Belanja" /><Loading /></Page>;

  const items = semua
    .filter((i) => i.tanggal === tgl)
    .sort((a, b) => a.sudahDibeli - b.sudahDibeli || PRIO[a.prioritas].urut - PRIO[b.prioritas].urut || a.nama.localeCompare(b.nama, 'id'));
  const selesai = items.filter((i) => i.sudahDibeli).length;
  const pilihTgl = (t: string) => setSp({ tanggal: t }, { replace: true });
  const lewat = tgl < hariIni();

  const centang = async (i: ItemBelanja) => {
    const sudah = !i.sudahDibeli;
    await setSudahDibeli(i.id, sudah);
    if (sudah && i.barangId && barang.some((b) => b.id === i.barangId)) {
      const ok = await konfirmasi({
        judul: 'Sudah dibeli ✓',
        pesan: `Catat ${qty(i.jumlah, i.satuan)} ${i.nama} sebagai barang masuk agar stok bertambah?`,
        ok: 'Catat Masuk',
      });
      if (ok) nav(`/masuk?barang=${i.barangId}&jumlah=${i.jumlah}&ket=${encodeURIComponent('Belanja ' + tanggal(i.tanggal))}`);
    } else toast('sukses', sudah ? `${i.nama} ditandai sudah dibeli.` : `${i.nama} ditandai belum dibeli.`);
  };

  const hapus = async (i: ItemBelanja) => {
    if (!(await konfirmasi({ judul: 'Hapus dari daftar?', pesan: `${i.nama} akan dihapus dari jadwal belanja ${tanggal(i.tanggal)}.`, ok: 'Hapus', bahaya: true }))) return;
    await hapusBelanja(i.id);
    toast('sukses', `${i.nama} dihapus dari daftar belanja.`);
  };

  const bagikan = async () => {
    const teks = [`Daftar Belanja ${tanggal(tgl)}`, ...items.map((i, n) => `${n + 1}. ${i.sudahDibeli ? '✅' : '⬜'} ${i.nama} — ${qty(i.jumlah, i.satuan)}${i.catatan ? ` (${i.catatan})` : ''}`)].join('\n');
    try {
      if (navigator.share) await navigator.share({ title: 'Daftar Belanja', text: teks });
      else {
        await navigator.clipboard.writeText(teks);
        toast('sukses', 'Daftar belanja disalin. Tempel di WhatsApp.');
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast('gagal', 'Gagal membagikan daftar.');
    }
  };

  const dariKritis = async () => {
    const n = await tambahSemuaKritisKeBelanja(tgl);
    toast(n ? 'sukses' : 'info', n ? `${n} barang kritis ditambahkan.` : 'Tidak ada barang kritis baru untuk ditambahkan.');
  };

  return (
    <Page>
      <AppBar
        title="Jadwal Belanja"
        subtitle={`${labelHari(tgl)} · ${tanggal(tgl)}`}
        right={items.length > 0 && <button className="icon-btn hover:bg-white/15" onClick={bagikan} aria-label="Bagikan daftar"><Share2 className="size-5" /></button>}
      />
      <div className="sticky top-16 z-20 bg-bg px-4 pt-4 pb-2">
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
          {tanggalList.map((t) => {
            const n = semua.filter((i) => i.tanggal === t && !i.sudahDibeli).length;
            return (
              <button key={t} onClick={() => pilihTgl(t)} className={`chip h-auto flex-col items-start gap-0 py-1.5 ${t === tgl ? 'border-primary-600 bg-primary-600 text-white' : 'border-line bg-white text-ink-600'}`} aria-pressed={t === tgl}>
                <span className="text-sm">{labelHari(t)}</span>
                <span className="text-[11px] font-medium opacity-80">{n} belum dibeli</span>
              </button>
            );
          })}
          <label className="chip relative h-auto cursor-pointer border-dashed border-primary-500 bg-white py-1.5 text-primary-600">
            <CalendarDays className="size-4" /> Tanggal lain
            <input type="date" className="absolute inset-0 opacity-0" value={tgl} onChange={(e) => e.target.value && pilihTgl(e.target.value)} aria-label="Pilih tanggal belanja" />
          </label>
        </div>
      </div>

      <div className="space-y-3 px-4 pb-28">
        {items.length > 0 && (
          <div className="card p-4">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold">Progres belanja</span>
              <span className="text-ink-600">{selesai}/{items.length} dibeli</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-bg">
              <div className="h-full rounded-full bg-success-600 transition-all" style={{ width: `${(selesai / items.length) * 100}%` }} />
            </div>
          </div>
        )}

        {!lewat && (
          <button className="btn w-full border border-primary-100 bg-primary-50 text-sm text-primary-600" onClick={dariKritis}>
            <Zap className="size-4" /> Tambah otomatis dari stok kritis
          </button>
        )}

        {items.length === 0 ? (
          <Kosong judul={`Belum ada belanja ${labelHari(tgl).toLowerCase()}`} pesan="Tambahkan barang yang perlu dibeli." aksi={<button className="btn-primary" onClick={() => setForm('baru')}><Plus className="size-5" /> Tambah Barang</button>} />
        ) : (
          items.map((i) => {
            const b = barang.find((x) => x.id === i.barangId);
            return (
              <div key={i.id} className={`card flex items-start gap-3 p-3.5 ${i.sudahDibeli ? 'opacity-60' : ''}`}>
                <button onClick={() => centang(i)} className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl border-2 transition ${i.sudahDibeli ? 'border-success-600 bg-success-600 text-white' : 'border-line bg-white'}`} aria-label={i.sudahDibeli ? `Tandai ${i.nama} belum dibeli` : `Tandai ${i.nama} sudah dibeli`} aria-pressed={!!i.sudahDibeli}>
                  {i.sudahDibeli ? <Check className="size-5" strokeWidth={3} /> : null}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`font-semibold ${i.sudahDibeli ? 'line-through' : ''}`}>{i.nama}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${PRIO[i.prioritas].cls}`}>{PRIO[i.prioritas].label}</span>
                  </div>
                  <p className="text-sm font-bold text-primary-600">{qty(i.jumlah, i.satuan)}</p>
                  {i.catatan && <p className="text-xs text-ink-600">{i.catatan}</p>}
                  {b && <p className="text-[11px] text-ink-400">Stok sekarang {qty(b.stok, b.satuan)}</p>}
                  {i.sudahDibeli === 1 && <p className="text-[11px] font-semibold text-success-600">Sudah dibeli</p>}
                </div>
                <div className="flex shrink-0">
                  <button className="icon-btn text-ink-400 hover:bg-bg" onClick={() => setForm(i)} aria-label={`Edit ${i.nama}`}><Pencil className="size-4" /></button>
                  <button className="icon-btn text-ink-400 hover:bg-bg" onClick={() => hapus(i)} aria-label={`Hapus ${i.nama}`}><Trash2 className="size-4" /></button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {items.length > 0 && (
        <button className="btn-primary fixed bottom-[max(env(safe-area-inset-bottom),20px)] left-1/2 z-30 -translate-x-1/2 whitespace-nowrap px-6 shadow-lg" onClick={() => setForm('baru')}>
          <ShoppingCart className="size-5" /> Tambah ke Daftar
        </button>
      )}

      <BelanjaForm item={form} tanggalDefault={lewat ? besok() : tgl} onClose={() => setForm(null)} onSaved={(t) => t !== tgl && pilihTgl(t)} />
    </Page>
  );
}

function BelanjaForm({ item, tanggalDefault, onClose, onSaved }: { item: ItemBelanja | 'baru' | null; tanggalDefault: string; onClose: () => void; onSaved: (tgl: string) => void }) {
  const barang = useBarang() ?? [];
  const toast = useToast();
  const { busy, run } = useSubmit();
  const kosong = { barangId: '', nama: '', jumlah: '1', satuan: 'pcs', prioritas: 'sedang' as Prioritas, catatan: '', tanggal: tanggalDefault };
  const [f, setF] = useState(kosong);
  const [mode, setMode] = useState<'stok' | 'manual'>('stok');
  const [err, setErr] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!item) return;
    setErr({});
    if (item === 'baru') {
      setF(kosong);
      setMode(barang.length ? 'stok' : 'manual');
    } else {
      setF({ barangId: item.barangId ?? '', nama: item.nama, jumlah: String(item.jumlah), satuan: item.satuan, prioritas: item.prioritas, catatan: item.catatan, tanggal: item.tanggal });
      setMode(item.barangId ? 'stok' : 'manual');
    }
  }, [item]); // eslint-disable-line react-hooks/exhaustive-deps

  const simpan = () =>
    run(async () => {
      const input = { ...f, barangId: mode === 'stok' ? f.barangId || undefined : undefined, jumlah: parseAngka(f.jumlah) };
      if (mode === 'stok' && !input.barangId) return setErr({ nama: 'Pilih barang dari stok.' });
      try {
        if (item === 'baru') await tambahBelanja(input);
        else if (item) await ubahBelanja(item.id, input);
        toast('sukses', item === 'baru' ? `${f.nama} ditambahkan ke daftar belanja.` : 'Perubahan disimpan.');
        onSaved(f.tanggal);
        onClose();
      } catch (e) {
        if (e instanceof ValidasiError && e.field) setErr({ [e.field]: e.message });
        toast('gagal', (e as Error).message);
      }
    });

  return (
    <Sheet open={!!item} onClose={onClose} title={item === 'baru' ? 'Tambah Belanja' : 'Edit Belanja'} footer={<button className="btn-primary w-full" disabled={busy} onClick={simpan}>Simpan</button>}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-1 rounded-full bg-bg p-1">
          {(['stok', 'manual'] as const).map((m) => (
            <button key={m} type="button" className={`h-10 rounded-full text-sm font-semibold ${mode === m ? 'bg-white text-primary-600 shadow' : 'text-ink-600'}`} onClick={() => setMode(m)}>
              {m === 'stok' ? 'Dari daftar stok' : 'Barang baru'}
            </button>
          ))}
        </div>
        <Field label="Nama barang" error={err.nama}>
          {mode === 'stok' ? (
            <BarangPicker barang={barang} value={f.barangId} invalid={!!err.nama} onChange={(b) => { setF({ ...f, barangId: b.id, nama: b.nama, satuan: b.satuan }); setErr({}); }} />
          ) : (
            <input className={`input ${err.nama ? 'input-error' : ''}`} value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} placeholder="mis. Tepung Terigu" maxLength={60} />
          )}
        </Field>
        <div className="grid grid-cols-[1.4fr_1fr] gap-3">
          <Field label="Jumlah dibeli" error={err.jumlah}>
            <Stepper value={f.jumlah} onChange={(v) => setF({ ...f, jumlah: v })} invalid={!!err.jumlah} />
          </Field>
          <Field label="Satuan" error={err.satuan}>
            <input className="input" list="satuan-belanja" value={f.satuan} onChange={(e) => setF({ ...f, satuan: e.target.value })} disabled={mode === 'stok' && !!f.barangId} />
            <datalist id="satuan-belanja">{SATUAN.map((s) => <option key={s} value={s} />)}</datalist>
          </Field>
        </div>
        <Field label="Prioritas">
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(PRIO) as Prioritas[]).map((p) => (
              <button key={p} type="button" onClick={() => setF({ ...f, prioritas: p })} className={`h-11 rounded-2xl border-2 text-sm font-bold ${f.prioritas === p ? `${PRIO[p].cls} border-current` : 'border-line text-ink-600'}`} aria-pressed={f.prioritas === p}>
                {PRIO[p].label}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Tanggal belanja" error={err.tanggal}>
          <input type="date" className="input" value={f.tanggal} min={hariIni()} onChange={(e) => setF({ ...f, tanggal: e.target.value })} />
        </Field>
        <Field label="Catatan" opsional>
          <input className="input" value={f.catatan} onChange={(e) => setF({ ...f, catatan: e.target.value })} placeholder="mis. beli di Toko Jaya" maxLength={80} />
        </Field>
      </div>
    </Sheet>
  );
}
