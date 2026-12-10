import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowDown, ArrowLeft, ArrowUp, CheckCircle2, Loader2, Minus, Plus, RefreshCw, X, XCircle } from 'lucide-react';
import { IlusKosong } from './Illustrations';
import type { StatusStok, Transaksi } from '../data/db';
import { STATUS_UI } from '../lib/status';
import { angka, qtyBertanda, tanggalJam, waktuPendek } from '../lib/format';

/* ───────────── Toast ───────────── */

type ToastItem = { id: number; tipe: 'sukses' | 'gagal' | 'info'; pesan: string };
const ToastCtx = createContext<(tipe: ToastItem['tipe'], pesan: string) => void>(() => undefined);
export const useToast = () => useContext(ToastCtx);

/* ───────────── Konfirmasi ───────────── */

type KonfirmasiOpsi = { judul: string; pesan: ReactNode; ok?: string; bahaya?: boolean };
const KonfirmasiCtx = createContext<(o: KonfirmasiOpsi) => Promise<boolean>>(async () => false);
export const useKonfirmasi = () => useContext(KonfirmasiCtx);

export function UiProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [dialog, setDialog] = useState<(KonfirmasiOpsi & { resolve: (v: boolean) => void }) | null>(null);

  const toast = useCallback((tipe: ToastItem['tipe'], pesan: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, tipe, pesan }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tipe === 'gagal' ? 4500 : 2800);
  }, []);

  const konfirmasi = useCallback(
    (o: KonfirmasiOpsi) => new Promise<boolean>((resolve) => setDialog({ ...o, resolve })),
    [],
  );
  const tutup = (v: boolean) => {
    dialog?.resolve(v);
    setDialog(null);
  };

  return (
    <ToastCtx.Provider value={toast}>
      <KonfirmasiCtx.Provider value={konfirmasi}>
        {children}
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[70] w-[min(440px,calc(100%-24px))] space-y-2" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`anim-toast flex items-start gap-2.5 rounded-2xl px-4 py-3 text-sm font-semibold shadow-lg text-white ${
                t.tipe === 'sukses' ? 'bg-success-600' : t.tipe === 'gagal' ? 'bg-danger-600' : 'bg-ink-900'
              }`}
            >
              {t.tipe === 'sukses' ? <CheckCircle2 className="size-5 shrink-0" /> : t.tipe === 'gagal' ? <XCircle className="size-5 shrink-0" /> : null}
              <span>{t.pesan}</span>
            </div>
          ))}
        </div>
        {dialog && (
          <Overlay onClose={() => tutup(false)} center>
            <div role="alertdialog" aria-modal className="anim-fade-in w-full max-w-sm rounded-3xl bg-white p-6 text-center">
              <div className={`mx-auto mb-3 grid size-14 place-items-center rounded-full ${dialog.bahaya ? 'bg-danger-100 text-danger-600' : 'bg-primary-50 text-primary-600'}`}>
                <AlertTriangle className="size-7" />
              </div>
              <h2 className="font-display text-lg font-bold">{dialog.judul}</h2>
              <div className="mt-1.5 text-sm text-ink-600">{dialog.pesan}</div>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button className="btn-ghost" onClick={() => tutup(false)}>Batal</button>
                <button className={dialog.bahaya ? 'btn-danger' : 'btn-primary'} onClick={() => tutup(true)} autoFocus>
                  {dialog.ok ?? 'Ya'}
                </button>
              </div>
            </div>
          </Overlay>
        )}
      </KonfirmasiCtx.Provider>
    </ToastCtx.Provider>
  );
}

/* ───────────── Overlay & Sheet ───────────── */

function Overlay({ children, onClose, center }: { children: ReactNode; onClose: () => void; center?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', k);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return createPortal(
    <div
      className={`anim-fade-in fixed inset-0 z-[60] flex bg-ink-900/45 ${center ? 'items-center justify-center p-6' : 'items-end justify-center'}`}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      {children}
    </div>,
    document.body,
  );
}

export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  if (!open) return null;
  return (
    <Overlay onClose={onClose}>
      <div role="dialog" aria-modal aria-label={title} className="anim-slide-up flex max-h-[88dvh] w-full max-w-[480px] flex-col rounded-t-[28px] bg-white pb-safe">
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-line" />
        <div className="flex items-center justify-between px-5 pt-2 pb-1">
          <h2 className="font-display text-lg font-bold">{title}</h2>
          <button className="icon-btn -mr-2 text-ink-400 hover:bg-bg" onClick={onClose} aria-label="Tutup">
            <X className="size-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 pb-4">{children}</div>
        {footer && <div className="border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </Overlay>
  );
}

/* ───────────── Layout ───────────── */

export function AppBar({ title, subtitle, back = true, right, tone = 'primary' }: { title: string; subtitle?: string; back?: boolean | string; right?: ReactNode; tone?: 'primary' | 'success' | 'orange' | 'purple' }) {
  const nav = useNavigate();
  const bg = {
    primary: 'from-primary-700 to-primary-500',
    success: 'from-[#178A3E] to-[#2FB457]',
    orange: 'from-[#D2560A] to-[#F28A2E]',
    purple: 'from-[#4A3BC4] to-[#7466F0]',
  }[tone];
  return (
    <header className={`sticky top-0 z-30 bg-gradient-to-r ${bg} text-white shadow-md`}>
      <div className="flex min-h-16 items-center gap-1 px-2 pt-[env(safe-area-inset-top)]">
        {back ? (
          <button
            className="icon-btn hover:bg-white/15"
            aria-label="Kembali"
            onClick={() => (typeof back === 'string' ? nav(back) : window.history.length > 1 ? nav(-1) : nav('/'))}
          >
            <ArrowLeft className="size-6" />
          </button>
        ) : (
          <span className="w-3" />
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-lg font-bold leading-tight">{title}</h1>
          {subtitle && <p className="truncate text-xs text-white/80">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-1 pr-1">{right}</div>
      </div>
    </header>
  );
}

export function Page({ children, nav = false }: { children: ReactNode; nav?: boolean }) {
  return <div className={`min-h-dvh ${nav ? 'pb-28' : 'pb-8'}`}>{children}</div>;
}

export function Loading({ label = 'Memuat data…' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-ink-400" role="status">
      <Loader2 className="size-8 animate-spin text-primary-500" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function Kosong({ judul, pesan, aksi }: { judul: string; pesan?: string; aksi?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <IlusKosong className="h-24 w-28" />
      <h3 className="mt-3 font-display font-bold">{judul}</h3>
      {pesan && <p className="mt-1 text-sm text-ink-600">{pesan}</p>}
      {aksi && <div className="mt-4">{aksi}</div>}
    </div>
  );
}

export function StatusPill({ status, small }: { status: StatusStok; small?: boolean }) {
  const s = STATUS_UI[status];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full font-bold ${s.bg} ${s.text} ${small ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'}`}>
      <span className={`size-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}

export function StokBar({ stok, min, status }: { stok: number; min: number; status: StatusStok }) {
  const pct = min > 0 ? Math.min(100, (stok / (min * 3)) * 100) : 100;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-bg" aria-hidden>
      <div className={`h-full rounded-full ${STATUS_UI[status].bar}`} style={{ width: `${Math.max(pct, stok > 0 ? 4 : 0)}%` }} />
    </div>
  );
}

export function Field({ label, error, hint, children, htmlFor, opsional }: { label: string; error?: string; hint?: string; children: ReactNode; htmlFor?: string; opsional?: boolean }) {
  return (
    <div>
      <label className="label" htmlFor={htmlFor}>
        {label} {opsional && <span className="font-normal text-ink-400">(opsional)</span>}
      </label>
      {children}
      {error ? <p className="mt-1 text-xs font-semibold text-danger-600">{error}</p> : hint ? <p className="mt-1 text-xs text-ink-400">{hint}</p> : null}
    </div>
  );
}

export function Stepper({ value, onChange, step = 1, min = 0, id, invalid, satuan }: { value: string; onChange: (v: string) => void; step?: number; min?: number; id?: string; invalid?: boolean; satuan?: string }) {
  const n = parseFloat(value.replace(',', '.')) || 0;
  const set = (x: number) => onChange(String(Math.max(min, Math.round(x * 1000) / 1000)));
  return (
    <div className="flex items-stretch gap-2">
      <button type="button" className="icon-btn size-12 shrink-0 rounded-2xl border border-line bg-white text-ink-600" onClick={() => set(n - step)} aria-label="Kurangi">
        <Minus className="size-5" />
      </button>
      <div className="relative flex-1">
        <input
          id={id}
          inputMode="decimal"
          className={`input text-center text-lg font-bold ${satuan ? 'pr-16' : ''} ${invalid ? 'input-error' : ''}`}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^0-9.,]/g, ''))}
          placeholder="0"
        />
        {satuan && <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-sm font-semibold text-ink-400">{satuan}</span>}
      </div>
      <button type="button" className="icon-btn size-12 shrink-0 rounded-2xl border border-line bg-white text-ink-600" onClick={() => set(n + step)} aria-label="Tambah">
        <Plus className="size-5" />
      </button>
    </div>
  );
}

export const parseAngka = (s: string) => {
  const t = s.trim().replace(',', '.');
  return t === '' ? NaN : Number(t);
};

/* ───────────── Baris riwayat ───────────── */

export function BarisTransaksi({ t, onClick }: { t: Transaksi; onClick?: () => void }) {
  const masuk = t.jenis === 'masuk';
  const keluar = t.jenis === 'keluar';
  const delta = keluar ? -t.jumlah : t.jumlah;
  const judul = masuk ? 'Barang Masuk' : keluar ? 'Barang Keluar' : 'Koreksi Stok';
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 py-2.5 text-left">
      <span className={`grid size-10 shrink-0 place-items-center rounded-full text-white ${masuk ? 'bg-success-600' : keluar ? 'bg-danger-600' : 'bg-purple-600'}`}>
        {masuk ? <ArrowDown className="size-5" strokeWidth={3} /> : keluar ? <ArrowUp className="size-5" strokeWidth={3} /> : <RefreshCw className="size-4" strokeWidth={3} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold">{judul}</span>
        <span className="block truncate text-[13px] text-ink-600">
          {t.namaBarang} {angka(Math.abs(t.jumlah))} {t.satuan}
          {t.keterangan ? ` · ${t.keterangan}` : t.pemasok ? ` · ${t.pemasok}` : t.keperluan ? ` · ${t.keperluan}` : ''}
        </span>
        <span className="block truncate text-[11px] text-ink-400" title={tanggalJam(t.waktu)}>
          {waktuPendek(t.waktu)}{t.namaPengguna ? ` · oleh ${t.namaPengguna}` : ''}
        </span>
      </span>
      <span className={`shrink-0 rounded-full px-3 py-1 text-[13px] font-bold ${delta >= 0 ? 'bg-success-100 text-success-600' : 'bg-danger-100 text-danger-600'}`}>
        {qtyBertanda(delta, t.satuan)}
      </span>
    </button>
  );
}

/** Menahan klik ganda saat menyimpan (mencegah data ganda). */
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const run = useCallback(async <T,>(fn: () => Promise<T>) => {
    if (lock.current) return undefined;
    lock.current = true;
    setBusy(true);
    try {
      return await fn();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }, []);
  return { busy, run };
}
