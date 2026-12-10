import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Building2, ChevronRight, Download, Info, KeyRound, LogOut, MapPin, RotateCcw, Settings, Smartphone, Upload, Users } from 'lucide-react';
import { isIos, useInstal } from '../lib/pwa';
import { AppBar, Field, Loading, Page, Sheet, useKonfirmasi, useSubmit, useToast } from '../components/ui';
import { useAuth } from '../data/auth';
import { useBarang, usePengaturan } from '../data/hooks';
import { ATURAN_SANDI, AWAN, eksporBackup, gantiPinSendiri, imporBackup, isiContohCabang, LABEL_SANDI, PERAN_DESK, PERAN_LABEL, resetAplikasi, simpanPengaturan, ValidasiError } from '../data/repo';
import { tglKey } from '../lib/format';

export default function Profil() {
  const { pengguna, cabang, cabangList, keluar, boleh } = useAuth();
  const p = usePengaturan();
  const barang = useBarang();
  const toast = useToast();
  const konfirmasi = useKonfirmasi();
  const [sheet, setSheet] = useState<'' | 'pin' | 'usaha' | 'tentang'>('');
  const fileRef = useRef<HTMLInputElement>(null);
  const [proses, setProses] = useState(false);
  const pwa = useInstal();
  const [caraInstal, setCaraInstal] = useState(false);

  const barangKosong = barang !== undefined && barang.length === 0;
  if (!p) return <Page nav><AppBar title="Profil" back={false} /><Loading /></Page>;

  const backup = async () => {
    try {
      const data = await eksporBackup();
      const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `cadangan-stok-${tglKey()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast('sukses', 'File cadangan diunduh. Simpan di tempat aman.');
    } catch (e) {
      toast('gagal', (e as Error).message);
    }
  };

  const pulihkan = async (file?: File) => {
    if (!file) return;
    const ok = await konfirmasi({ judul: 'Pulihkan dari cadangan?', pesan: 'SEMUA data saat ini akan diganti dengan isi file cadangan. Anda akan keluar dan perlu masuk kembali.', ok: 'Pulihkan', bahaya: true });
    if (fileRef.current) fileRef.current.value = '';
    if (!ok) return;
    setProses(true);
    try {
      await imporBackup(JSON.parse(await file.text()));
      toast('sukses', 'Data berhasil dipulihkan. Silakan masuk kembali.');
      keluar();
    } catch (e) {
      toast('gagal', e instanceof SyntaxError ? 'File bukan JSON yang valid.' : (e as Error).message);
    } finally {
      setProses(false);
    }
  };

  const reset = async () => {
    const ok = await konfirmasi(AWAN
      ? { judul: 'Hapus semua data stok?', pesan: 'Semua barang, transaksi, jadwal belanja, dan notifikasi di SEMUA cabang akan dihapus permanen dari server. Cabang & akun pengguna tetap ada. Unduh cadangan dulu bila perlu.', ok: 'Hapus Semua', bahaya: true }
      : { judul: 'Hapus semua data?', pesan: 'Semua cabang, pengguna, barang, transaksi, dan jadwal belanja akan dihapus permanen dari perangkat ini. Unduh cadangan dulu bila perlu.', ok: 'Hapus Semua', bahaya: true });
    if (!ok) return;
    try {
      await resetAplikasi();
      if (!AWAN) keluar();
      toast('sukses', AWAN ? 'Semua data stok dihapus.' : 'Semua data dihapus.');
    } catch (e) {
      toast('gagal', (e as Error).message);
    }
  };

  const contoh = async () => {
    setProses(true);
    try {
      const n = await isiContohCabang();
      toast('sukses', `${n} barang contoh ditambahkan ke ${cabang.nama}.`);
    } catch (e) {
      toast('gagal', (e as Error).message);
    } finally {
      setProses(false);
    }
  };

  const keluarAkun = async () => {
    if (await konfirmasi({ judul: 'Keluar dari akun?', pesan: AWAN ? 'Data tetap aman di server. Masuk lagi dengan username & kata sandi.' : 'Data tetap tersimpan di perangkat ini.', ok: 'Keluar' })) keluar();
  };

  return (
    <Page nav>
      <AppBar title="Profil" back={false} />
      <div className="space-y-4 p-4">
        <section className="card flex items-center gap-4 p-4">
          <span className="grid size-16 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary-700 to-primary-500 font-display text-2xl font-bold text-white">{pengguna.nama.charAt(0).toUpperCase()}</span>
          <div className="min-w-0">
            <h2 className="truncate font-display text-lg font-bold">{pengguna.nama}</h2>
            <p className="text-sm text-ink-600">@{pengguna.username} · <b className="text-primary-600">{PERAN_LABEL[pengguna.peran]}</b></p>
            <p className="flex items-center gap-1 text-xs text-ink-400"><MapPin className="size-3" /> {cabang.nama} · {p.namaUsaha}</p>
          </div>
        </section>
        <p className="-mt-2 px-1 text-xs text-ink-400">Hak akses: {PERAN_DESK[pengguna.peran]}.</p>

        {boleh('kelolaCabang') && (
          <Grup judul="Multi Cabang & Pengguna">
            <Item ikon={<Building2 />} label="Kelola Cabang" desk={`${cabangList.length} cabang`} to="/cabang" />
            <Item ikon={<Users />} label="Kelola Pengguna" desk={`Tambah staf, atur peran & ${LABEL_SANDI.toLowerCase()}`} to="/pengguna" />
          </Grup>
        )}

        <Grup judul="Akun">
          <Item ikon={<KeyRound />} label={`Ganti ${LABEL_SANDI}`} onClick={() => setSheet('pin')} />
          {boleh('kelolaData') && <Item ikon={<Settings />} label="Pengaturan Usaha" desk={p.namaUsaha} onClick={() => setSheet('usaha')} />}
        </Grup>

        {boleh('kelolaData') && (
          <Grup judul="Data">
            <Item ikon={<Download />} label="Unduh Cadangan (Backup)" desk="Simpan seluruh data ke file JSON" onClick={backup} />
            {AWAN ? (
              barangKosong && <Item ikon={<Upload />} label={proses ? 'Memuat…' : 'Isi Contoh Barang'} desk={`8 barang contoh untuk ${cabang.nama}`} onClick={contoh} />
            ) : (
              <Item ikon={<Upload />} label={proses ? 'Memulihkan…' : 'Pulihkan dari Cadangan'} desk="Ganti data dengan file cadangan" onClick={() => fileRef.current?.click()} />
            )}
            <Item ikon={<RotateCcw />} label={AWAN ? 'Hapus Semua Data Stok' : 'Hapus Semua Data'} desk={AWAN ? 'Barang & transaksi semua cabang' : 'Mulai ulang dari awal'} danger onClick={reset} />
            <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => pulihkan(e.target.files?.[0])} />
          </Grup>
        )}

        {!pwa.terinstal && (
          <Grup judul="Aplikasi">
            <Item
              ikon={<Smartphone />}
              label="Instal Aplikasi di HP"
              desk="Ikon di layar utama, bisa dibuka tanpa internet"
              onClick={async () => {
                if (pwa.bisaPrompt) {
                  if (await pwa.instal()) toast('sukses', 'Aplikasi terinstal. Buka dari layar utama HP.');
                } else setCaraInstal(true);
              }}
            />
          </Grup>
        )}

        <Grup judul="Lainnya">
          <Item ikon={<Info />} label="Tentang Aplikasi" onClick={() => setSheet('tentang')} />
          <Item ikon={<LogOut />} label="Keluar" danger onClick={keluarAkun} />
        </Grup>
      </div>

      <GantiPin open={sheet === 'pin'} onClose={() => setSheet('')} />
      <PengaturanUsaha open={sheet === 'usaha'} onClose={() => setSheet('')} nama={p.namaUsaha} ambang={p.ambangHampirPersen} />
      <Sheet open={caraInstal} onClose={() => setCaraInstal(false)} title="Cara Instal Aplikasi">
        <ol className="list-decimal space-y-2 pl-5 text-sm text-ink-600">
          {isIos() ? (
            <>
              <li>Buka aplikasi ini di <b>Safari</b>.</li>
              <li>Ketuk tombol <b>Bagikan</b> (kotak dengan panah ke atas).</li>
              <li>Pilih <b>Tambah ke Layar Utama</b>, lalu <b>Tambah</b>.</li>
            </>
          ) : (
            <>
              <li>Buka aplikasi ini di <b>Google Chrome</b> lewat alamat <b>https://</b>.</li>
              <li>Ketuk menu <b>⋮</b> di kanan atas.</li>
              <li>Pilih <b>Instal aplikasi</b> atau <b>Tambahkan ke layar utama</b>.</li>
            </>
          )}
        </ol>
        <p className="mt-3 text-xs text-ink-400">Instalasi hanya tersedia bila aplikasi dibuka dari alamat https (setelah di-hosting) atau localhost.</p>
      </Sheet>
      <Sheet open={sheet === 'tentang'} onClose={() => setSheet('')} title="Tentang Aplikasi">
        <div className="space-y-2 text-sm text-ink-600">
          <p><b className="text-ink-900">Manajemen Stok Barang</b> v1.0 — Kelola stok, lebih mudah!</p>
          <p>{AWAN ? 'Data tersimpan online di Supabase dan langsung tersinkron ke semua HP yang masuk. Salinan terakhir tetap bisa dilihat saat sinyal putus, tetapi mencatat transaksi butuh internet.' : 'Data tersimpan di database perangkat ini (IndexedDB), tetap ada setelah halaman direfresh dan bisa dipakai tanpa internet.'}</p>
          <p>Setiap cabang punya data stok, transaksi, notifikasi, dan jadwal belanja sendiri. Pengguna hanya bisa mengakses cabangnya, kecuali pemilik.</p>
          <p>Untuk memakai data yang sama di beberapa HP sekaligus diperlukan server database (mis. Supabase). Gunakan Unduh/Pulihkan Cadangan untuk memindahkan data antar perangkat.</p>
        </div>
      </Sheet>
    </Page>
  );
}

function Grup({ judul, children }: { judul: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-xs font-bold tracking-wide text-ink-400 uppercase">{judul}</h2>
      <div className="card divide-y divide-line overflow-hidden">{children}</div>
    </section>
  );
}

function Item({ ikon, label, desk, onClick, to, danger }: { ikon: ReactNode; label: string; desk?: string; onClick?: () => void; to?: string; danger?: boolean }) {
  const isi = (
    <>
      <span className={`grid size-10 shrink-0 place-items-center rounded-xl [&>svg]:size-5 ${danger ? 'bg-danger-100 text-danger-600' : 'bg-primary-50 text-primary-600'}`}>{ikon}</span>
      <span className="min-w-0 flex-1">
        <span className={`block font-semibold ${danger ? 'text-danger-600' : ''}`}>{label}</span>
        {desk && <span className="block truncate text-xs text-ink-400">{desk}</span>}
      </span>
      <ChevronRight className="size-5 text-ink-400" />
    </>
  );
  const cls = 'flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left hover:bg-bg';
  return to ? <Link to={to} className={cls}>{isi}</Link> : <button className={cls} onClick={onClick}>{isi}</button>;
}

function GantiPin({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [f, setF] = useState({ pinLama: '', pinBaru: '', pin2: '' });
  const [err, setErr] = useState<Record<string, string>>({});
  const { busy, run } = useSubmit();
  const toast = useToast();
  const simpan = () =>
    run(async () => {
      if (f.pinBaru !== f.pin2) return setErr({ pin2: `Konfirmasi ${LABEL_SANDI.toLowerCase()} tidak sama.` });
      try {
        await gantiPinSendiri(f.pinLama, f.pinBaru);
        toast('sukses', `${LABEL_SANDI} berhasil diganti.`);
        setF({ pinLama: '', pinBaru: '', pin2: '' });
        onClose();
      } catch (e) {
        if (e instanceof ValidasiError && e.field) setErr({ [e.field]: e.message });
        else toast('gagal', (e as Error).message);
      }
    });
  const inp = (k: keyof typeof f, label: string) => (
    <Field label={label} error={err[k]} htmlFor={k}>
      <input id={k} type="password" inputMode={AWAN ? undefined : 'numeric'} className={`input ${AWAN ? '' : 'tracking-[0.3em]'} ${err[k] ? 'input-error' : ''}`} value={f[k]} onChange={(e) => { setF({ ...f, [k]: AWAN ? e.target.value.slice(0, 72) : e.target.value.replace(/\D/g, '').slice(0, 6) }); setErr({}); }} />
    </Field>
  );
  return (
    <Sheet open={open} onClose={onClose} title={`Ganti ${LABEL_SANDI}`} footer={<button className="btn-primary w-full" disabled={busy} onClick={simpan}>Simpan</button>}>
      <div className="space-y-4">{inp('pinLama', `${LABEL_SANDI} lama`)}{inp('pinBaru', `${LABEL_SANDI} baru (${ATURAN_SANDI})`)}{inp('pin2', `Ulangi ${LABEL_SANDI.toLowerCase()} baru`)}</div>
    </Sheet>
  );
}

function PengaturanUsaha({ open, onClose, nama, ambang }: { open: boolean; onClose: () => void; nama: string; ambang: number }) {
  const [n, setN] = useState(nama);
  const [a, setA] = useState(String(ambang));
  const toast = useToast();
  const { busy, run } = useSubmit();
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Pengaturan Usaha"
      footer={
        <button
          className="btn-primary w-full"
          disabled={busy}
          onClick={() =>
            run(async () => {
              try {
                await simpanPengaturan({ namaUsaha: n, ambangHampirPersen: Number(a) });
                toast('sukses', 'Pengaturan disimpan.');
                onClose();
              } catch (e) {
                toast('gagal', (e as Error).message);
              }
            })
          }
        >
          Simpan
        </button>
      }
    >
      <div className="space-y-4">
        <Field label="Nama usaha" htmlFor="nu"><input id="nu" className="input" value={n} onChange={(e) => setN(e.target.value)} maxLength={50} /></Field>
        <Field label="Ambang “hampir habis” (% di atas minimum)" htmlFor="amb" hint="Contoh 50%: minimum 10 → kuning saat stok 11–15. Berlaku untuk semua cabang.">
          <input id="amb" inputMode="numeric" className="input" value={a} onChange={(e) => setA(e.target.value.replace(/\D/g, ''))} />
        </Field>
      </div>
    </Sheet>
  );
}
