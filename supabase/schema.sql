-- RANCANGAN skema Supabase untuk Manajemen Stok Barang (multi cabang & multi pengguna).
-- Belum terhubung ke aplikasi; lihat README bagian "Sinkron antar-HP".
-- Struktur mengikuti src/data/db.ts. Login memakai Supabase Auth (auth.users).

create table cabang (
  id uuid primary key default gen_random_uuid(),
  nama text not null unique,
  alamat text not null default '',
  dibuat timestamptz not null default now()
);

create type peran as enum ('pemilik', 'admin', 'staf');

create table profil (
  id uuid primary key references auth.users on delete cascade,
  nama text not null,
  peran peran not null default 'staf',
  cabang_id uuid references cabang on delete restrict,   -- null untuk pemilik
  aktif boolean not null default true,
  check (peran = 'pemilik' or cabang_id is not null)
);

create table barang (
  id uuid primary key default gen_random_uuid(),
  cabang_id uuid not null references cabang on delete restrict,
  kode text not null,
  nama text not null,
  kategori text not null default 'Umum',
  satuan text not null,
  stok numeric(14,3) not null default 0 check (stok >= 0),
  stok_minimum numeric(14,3) not null default 0 check (stok_minimum >= 0),
  lokasi text not null default '',
  harga_beli numeric(14,2),
  diarsipkan boolean not null default false,
  dibuat timestamptz not null default now(),
  diubah timestamptz not null default now()
);
create unique index barang_nama_unik on barang (cabang_id, lower(nama)) where not diarsipkan;
create unique index barang_kode_unik on barang (cabang_id, upper(kode)) where not diarsipkan;

create table transaksi (
  id uuid primary key default gen_random_uuid(),
  cabang_id uuid not null references cabang on delete restrict,
  barang_id uuid not null references barang on delete restrict,
  pengguna_id uuid references profil on delete set null,
  jenis text not null check (jenis in ('masuk', 'keluar', 'penyesuaian')),
  jumlah numeric(14,3) not null,
  stok_sebelum numeric(14,3) not null,
  stok_setelah numeric(14,3) not null check (stok_setelah >= 0),
  waktu timestamptz not null,
  dicatat timestamptz not null default now(),
  harga_beli numeric(14,2),
  pemasok text, keperluan text, keterangan text
);
create index on transaksi (cabang_id, waktu desc);

create table belanja (
  id uuid primary key default gen_random_uuid(),
  cabang_id uuid not null references cabang on delete cascade,
  barang_id uuid references barang on delete set null,
  nama text not null, jumlah numeric(14,3) not null check (jumlah > 0), satuan text not null,
  prioritas text not null default 'sedang' check (prioritas in ('tinggi', 'sedang', 'rendah')),
  catatan text not null default '', tanggal date not null,
  sudah_dibeli boolean not null default false, dibeli_pada timestamptz,
  dibuat timestamptz not null default now()
);

-- Perubahan stok WAJIB lewat fungsi ini (atomik, mengunci baris barang, tolak stok negatif).
create or replace function catat_transaksi(p_barang uuid, p_jenis text, p_jumlah numeric, p_info jsonb default '{}')
returns transaksi language plpgsql security definer set search_path = public as $$
declare b barang; t transaksi; baru numeric;
begin
  if p_jumlah <= 0 then raise exception 'Jumlah harus lebih dari 0'; end if;
  select * into b from barang where id = p_barang and not diarsipkan for update;
  if not found or not boleh_cabang(b.cabang_id) then raise exception 'Barang tidak ditemukan'; end if;
  baru := case p_jenis when 'masuk' then b.stok + p_jumlah when 'keluar' then b.stok - p_jumlah end;
  if baru is null then raise exception 'Jenis tidak valid'; end if;
  if baru < 0 then raise exception 'Stok % hanya %', b.nama, b.stok; end if;
  insert into transaksi (cabang_id, barang_id, pengguna_id, jenis, jumlah, stok_sebelum, stok_setelah, waktu, harga_beli, pemasok, keperluan, keterangan)
  values (b.cabang_id, b.id, auth.uid(), p_jenis, p_jumlah, b.stok, baru, coalesce((p_info->>'waktu')::timestamptz, now()),
          (p_info->>'harga_beli')::numeric, p_info->>'pemasok', p_info->>'keperluan', p_info->>'keterangan')
  returning * into t;
  update barang set stok = baru, diubah = now() where id = b.id;
  return t;
end $$;

-- ───────── Row Level Security ─────────
-- (catat_transaksi di atas memakai boleh_cabang; jalankan seluruh file sekaligus)
create or replace function saya() returns profil language sql stable security definer as
  $$ select * from profil where id = auth.uid() and aktif $$;
create or replace function boleh_cabang(c uuid) returns boolean language sql stable as
  $$ select (saya()).peran = 'pemilik' or (saya()).cabang_id = c $$;

alter table cabang enable row level security;
alter table profil enable row level security;
alter table barang enable row level security;
alter table transaksi enable row level security;
alter table belanja enable row level security;

create policy cabang_baca on cabang for select using (boleh_cabang(id));
create policy cabang_kelola on cabang for all using ((saya()).peran = 'pemilik');

create policy profil_baca on profil for select using (id = auth.uid() or (saya()).peran = 'pemilik');
create policy profil_kelola on profil for all using ((saya()).peran = 'pemilik');

create policy barang_baca on barang for select using (boleh_cabang(cabang_id));
create policy barang_kelola on barang for all using (boleh_cabang(cabang_id) and (saya()).peran in ('pemilik', 'admin'));

create policy transaksi_baca on transaksi for select using (boleh_cabang(cabang_id));
-- Tidak ada policy insert/update langsung untuk transaksi & stok: semua lewat catat_transaksi()
-- (security definer, memeriksa cabang pengguna), sehingga staf tidak bisa mengubah kolom lain.

create policy belanja_semua on belanja for all using (boleh_cabang(cabang_id));
