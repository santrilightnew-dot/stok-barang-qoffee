-- ════════════════════════════════════════════════════════════════════
--  Manajemen Stok Barang — skema Supabase (multi cabang & multi pengguna)
--
--  Cara pakai: Supabase → SQL Editor → New query → tempel SELURUH file → Run.
--  Aman dijalankan ulang. PERHATIAN: menjalankan ulang MENGHAPUS semua data
--  aplikasi ini (tabel di skema public) lalu membuat ulang dari awal.
--
--  Semua perubahan data lewat fungsi (RPC) di bawah: validasi, hak akses,
--  stok, dan notifikasi dijalankan di server sehingga tidak bisa diakali
--  dari aplikasi.
-- ════════════════════════════════════════════════════════════════════

-- ───────── Bersihkan versi lama ─────────
drop table if exists notifikasi, belanja, transaksi, barang, profil, cabang, pengaturan cascade;
drop type if exists peran cascade;
-- Akun login buatan aplikasi ini (username@stokbarang.app) ikut dihapus agar username bisa dipakai lagi.
delete from auth.users where email like '%@stokbarang.app';
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') loop
    execute 'drop function if exists ' || r.f || ' cascade';
  end loop;
end $$;

-- ───────── Tabel ─────────
create table pengaturan (
  id int primary key default 1 check (id = 1),
  "namaUsaha" text not null default 'Toko Saya',
  "ambangHampirPersen" numeric not null default 50 check ("ambangHampirPersen" between 0 and 500)
);

create table cabang (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  alamat text not null default '',
  dibuat timestamptz not null default now(),
  aktif smallint not null default 1
);
create unique index cabang_nama_unik on cabang (lower(nama));

create table profil (
  id uuid primary key references auth.users on delete cascade,
  nama text not null,
  username text not null unique,
  peran text not null check (peran in ('pemilik', 'admin', 'staf')),
  "cabangId" uuid references cabang on delete restrict,
  aktif smallint not null default 1,
  dibuat timestamptz not null default now(),
  check (peran = 'pemilik' or "cabangId" is not null)
);

create table barang (
  id uuid primary key default gen_random_uuid(),
  "cabangId" uuid not null references cabang on delete restrict,
  kode text not null,
  nama text not null,
  kategori text not null default 'Umum',
  satuan text not null,
  stok numeric(16,3) not null default 0 check (stok >= 0),
  "stokMinimum" numeric(16,3) not null default 0 check ("stokMinimum" >= 0),
  lokasi text not null default '',
  "hargaBeli" numeric(16,2) check ("hargaBeli" >= 0),
  dibuat timestamptz not null default now(),
  diubah timestamptz not null default now(),
  diarsipkan smallint not null default 0
);
create unique index barang_nama_unik on barang ("cabangId", lower(nama)) where diarsipkan = 0;
create unique index barang_kode_unik on barang ("cabangId", upper(kode)) where diarsipkan = 0;

create table transaksi (
  id uuid primary key default gen_random_uuid(),
  "cabangId" uuid not null references cabang on delete restrict,
  "penggunaId" uuid,
  "namaPengguna" text,
  "barangId" uuid not null references barang on delete restrict,
  "namaBarang" text not null,
  satuan text not null,
  jenis text not null check (jenis in ('masuk', 'keluar', 'penyesuaian')),
  jumlah numeric(16,3) not null,
  "stokSebelum" numeric(16,3) not null,
  "stokSetelah" numeric(16,3) not null check ("stokSetelah" >= 0),
  waktu timestamptz not null,
  dicatat timestamptz not null default now(),
  "hargaBeli" numeric(16,2),
  pemasok text,
  keperluan text,
  keterangan text
);
create index transaksi_cabang_waktu on transaksi ("cabangId", waktu desc);
create index transaksi_barang on transaksi ("barangId");

create table belanja (
  id uuid primary key default gen_random_uuid(),
  "cabangId" uuid not null references cabang on delete cascade,
  "barangId" uuid references barang on delete set null,
  nama text not null,
  jumlah numeric(16,3) not null check (jumlah > 0),
  satuan text not null,
  prioritas text not null default 'sedang' check (prioritas in ('tinggi', 'sedang', 'rendah')),
  catatan text not null default '',
  tanggal date not null,
  "sudahDibeli" smallint not null default 0,
  dibuat timestamptz not null default now(),
  "dibeliPada" timestamptz
);
create index belanja_cabang_tanggal on belanja ("cabangId", tanggal);

create table notifikasi (
  id uuid primary key default gen_random_uuid(),
  "cabangId" uuid not null references cabang on delete cascade,
  jenis text not null,
  judul text not null,
  pesan text not null,
  "barangId" uuid,
  tautan text,
  kunci text unique,
  waktu timestamptz not null default now(),
  dibaca smallint not null default 0
);
create index notifikasi_cabang on notifikasi ("cabangId", waktu desc);

insert into pengaturan (id) values (1);

-- ───────── Bantuan ─────────
create function _galat(pesan text, kolom text default null) returns void language plpgsql as $$
begin
  -- Pesan tampil apa adanya di aplikasi; hint "field:x" menandai input yang salah.
  raise exception using message = pesan, hint = coalesce('field:' || kolom, '');
end $$;

create function _bersih(s text) returns text language sql immutable as $$
  select btrim(regexp_replace(coalesce(s, ''), '\s+', ' ', 'g'))
$$;

create function _qty(n numeric, satuan text) returns text language sql immutable as $$
  select replace(trim_scale(n)::text, '.', ',') || ' ' || satuan
$$;

create function _tanggal(d date) returns text language sql immutable as $$
  select extract(day from d)::int || ' ' ||
    (array['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'])[extract(month from d)::int] || ' ' ||
    extract(year from d)::int
$$;

create function adalah_pemilik() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profil where id = auth.uid() and aktif = 1 and peran = 'pemilik')
$$;

create function boleh_cabang(c uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profil p where p.id = auth.uid() and p.aktif = 1 and (p.peran = 'pemilik' or p."cabangId" = c))
$$;

-- Pastikan pengguna aktif, perannya boleh melakukan aksi, dan punya akses ke cabang.
create function _wajib(aksi text, c uuid default null) returns profil language plpgsql stable security definer set search_path = public as $$
declare p profil;
begin
  select * into p from profil where id = auth.uid() and aktif = 1;
  if not found then perform _galat('Sesi berakhir atau akun tidak aktif. Silakan masuk kembali.'); end if;
  if aksi is not null and not (aksi = any (case p.peran
      when 'pemilik' then array['transaksi','belanja','kelolaBarang','koreksi','limit','kelolaPengguna','kelolaCabang','semuaCabang','kelolaData']
      when 'admin' then array['transaksi','belanja','kelolaBarang','koreksi','limit']
      else array['transaksi','belanja'] end)) then
    perform _galat('Peran Anda tidak boleh melakukan ini. Hubungi pemilik.');
  end if;
  if c is not null and p.peran <> 'pemilik' and p."cabangId" is distinct from c then
    perform _galat('Anda tidak punya akses ke cabang ini.');
  end if;
  return p;
end $$;

create function _status(stok numeric, mn numeric) returns text language sql stable set search_path = public as $$
  select case
    when stok is null then 'aman'
    when stok <= 0 then 'habis'
    when mn <= 0 then 'aman'
    when stok <= mn then 'kritis'
    when stok <= mn * (1 + (select "ambangHampirPersen" from pengaturan where id = 1) / 100) then 'hampir'
    else 'aman' end
$$;

create function _tingkat(s text) returns int language sql immutable as $$
  select case s when 'aman' then 0 when 'hampir' then 1 when 'kritis' then 2 else 3 end
$$;

create function _notif(c uuid, j text, jd text, ps text, bid uuid default null, tt text default null, k text default null)
returns void language sql security definer set search_path = public as $$
  insert into notifikasi ("cabangId", jenis, judul, pesan, "barangId", tautan, kunci)
  values (c, j, jd, ps, bid, tt, k)
  on conflict (kunci) do update set judul = excluded.judul, pesan = excluded.pesan;
$$;

-- Notifikasi saat status stok memburuk; tandai dibaca saat pulih.
create function _evaluasi(lama_stok numeric, lama_min numeric, b barang) returns void language plpgsql security definer set search_path = public as $$
declare sl text := _status(lama_stok, lama_min); sb text := _status(b.stok, b."stokMinimum");
begin
  if _tingkat(sb) > _tingkat(sl) then
    if sb in ('kritis', 'habis') then
      perform _notif(b."cabangId", 'kritis',
        case when sb = 'habis' then 'Stok habis!' else 'Stok kritis!' end,
        case when sb = 'habis' then b.nama || ' habis. Segera belanja ulang.'
             else b.nama || ' tinggal ' || _qty(b.stok, b.satuan) || ' (minimum ' || _qty(b."stokMinimum", b.satuan) || ').' end,
        b.id, '/stok/' || b.id);
    elsif sb = 'hampir' then
      perform _notif(b."cabangId", 'hampir_habis', 'Stok hampir habis',
        b.nama || ' tinggal ' || _qty(b.stok, b.satuan) || ', mendekati batas minimum.', b.id, '/stok/' || b.id);
    end if;
  elsif sb = 'aman' and sl <> 'aman' then
    update notifikasi set dibaca = 1 where "barangId" = b.id and jenis in ('kritis', 'hampir_habis') and dibaca = 0;
  end if;
end $$;

-- ───────── Penyiapan & pengaturan ─────────
-- Dapat dipanggil sebelum login: apakah aplikasi sudah punya pemilik?
create function status_aplikasi() returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'sudahSetup', exists (select 1 from profil where peran = 'pemilik'),
    'namaUsaha', (select "namaUsaha" from pengaturan where id = 1))
$$;

-- Akun login dibuat langsung di Supabase Auth: username → <username>@stokbarang.app (tanpa email sungguhan).
create function _email(u text) returns text language sql immutable as $$ select lower(btrim(u)) || '@stokbarang.app' $$;

create function _buat_akun(p_username text, p_sandi text) returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare uid uuid := gen_random_uuid(); u text := lower(btrim(coalesce(p_username, '')));
begin
  if u !~ '^[a-z0-9._-]{3,30}$' then perform _galat('Username 3–30 karakter: huruf kecil, angka, titik, minus, atau garis bawah.', 'username'); end if;
  if length(coalesce(p_sandi, '')) < 6 then perform _galat('Kata sandi minimal 6 karakter.', 'sandi'); end if;
  if exists (select 1 from profil where username = u) or exists (select 1 from auth.users where email = _email(u)) then
    perform _galat('Username ' || u || ' sudah dipakai.', 'username');
  end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', _email(u),
    extensions.crypt(p_sandi, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', jsonb_build_object('username', u), now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text, jsonb_build_object('sub', uid::text, 'email', _email(u), 'email_verified', true), 'email', now(), now(), now());
  return uid;
end $$;

-- Dipanggil SEKALI dari layar penyiapan (sebelum ada akun): membuat pemilik + cabang pertama.
create function setup_awal(p_nama_usaha text, p_nama_cabang text, p_nama text, p_username text, p_sandi text) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  perform pg_advisory_xact_lock(4242);
  if exists (select 1 from profil) then perform _galat('Aplikasi sudah disiapkan. Silakan masuk.'); end if;
  if _bersih(p_nama_usaha) = '' then perform _galat('Nama usaha wajib diisi.', 'namaUsaha'); end if;
  if _bersih(p_nama_cabang) = '' then perform _galat('Nama cabang wajib diisi.', 'namaCabang'); end if;
  if _bersih(p_nama) = '' then perform _galat('Nama pemilik wajib diisi.', 'namaPemilik'); end if;
  uid := _buat_akun(p_username, p_sandi);
  update pengaturan set "namaUsaha" = _bersih(p_nama_usaha) where id = 1;
  insert into cabang (nama) values (_bersih(p_nama_cabang));
  insert into profil (id, nama, username, peran) values (uid, _bersih(p_nama), lower(btrim(p_username)), 'pemilik');
end $$;

create function simpan_pengaturan(p_nama_usaha text, p_ambang numeric) returns void language plpgsql security definer set search_path = public as $$
begin
  perform _wajib('kelolaData');
  if _bersih(p_nama_usaha) = '' then perform _galat('Nama usaha wajib diisi.', 'namaUsaha'); end if;
  if p_ambang is null or p_ambang < 0 or p_ambang > 500 then perform _galat('Ambang harus antara 0 dan 500%.', 'ambangHampirPersen'); end if;
  update pengaturan set "namaUsaha" = _bersih(p_nama_usaha), "ambangHampirPersen" = p_ambang where id = 1;
end $$;

-- ───────── Cabang ─────────
create function tambah_cabang(p_nama text, p_alamat text) returns cabang language plpgsql security definer set search_path = public as $$
declare c cabang;
begin
  perform _wajib('kelolaCabang');
  if _bersih(p_nama) = '' then perform _galat('Nama cabang wajib diisi.', 'nama'); end if;
  if exists (select 1 from cabang where lower(nama) = lower(_bersih(p_nama))) then perform _galat('Cabang ' || _bersih(p_nama) || ' sudah ada.', 'nama'); end if;
  insert into cabang (nama, alamat) values (_bersih(p_nama), _bersih(p_alamat)) returning * into c;
  return c;
end $$;

create function ubah_cabang(p_id uuid, p_nama text, p_alamat text) returns void language plpgsql security definer set search_path = public as $$
begin
  perform _wajib('kelolaCabang');
  if _bersih(p_nama) = '' then perform _galat('Nama cabang wajib diisi.', 'nama'); end if;
  if exists (select 1 from cabang where id <> p_id and lower(nama) = lower(_bersih(p_nama))) then perform _galat('Cabang ' || _bersih(p_nama) || ' sudah ada.', 'nama'); end if;
  update cabang set nama = _bersih(p_nama), alamat = _bersih(p_alamat) where id = p_id;
end $$;

create function hapus_cabang(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare nb int; nt int; np int;
begin
  perform _wajib('kelolaCabang');
  if (select count(*) from cabang) <= 1 then perform _galat('Minimal harus ada satu cabang.'); end if;
  select count(*) into nb from barang where "cabangId" = p_id;
  select count(*) into nt from transaksi where "cabangId" = p_id;
  select count(*) into np from profil where "cabangId" = p_id;
  if nb + nt + np > 0 then
    perform _galat(format('Cabang masih punya %s barang, %s transaksi, %s pengguna. Riwayat tidak boleh hilang, jadi cabang ini tidak bisa dihapus.', nb, nt, np));
  end if;
  delete from cabang where id = p_id;
end $$;

-- Ringkasan per cabang (halaman Kelola Cabang).
create function ringkasan_cabang() returns table (id uuid, barang bigint, kritis bigint, pengguna bigint)
language sql stable security definer set search_path = public as $$
  select c.id,
    (select count(*) from barang b where b."cabangId" = c.id and b.diarsipkan = 0),
    (select count(*) from barang b where b."cabangId" = c.id and b.diarsipkan = 0 and _status(b.stok, b."stokMinimum") in ('kritis', 'habis')),
    (select count(*) from profil p where p."cabangId" = c.id)
  from cabang c where adalah_pemilik()
$$;

-- ───────── Pengguna ─────────
create function buat_pengguna(p_nama text, p_username text, p_sandi text, p_peran text, p_cabang uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  perform _wajib('kelolaPengguna');
  if _bersih(p_nama) = '' then perform _galat('Nama wajib diisi.', 'nama'); end if;
  if p_peran not in ('pemilik', 'admin', 'staf') then perform _galat('Peran tidak valid.'); end if;
  if p_peran <> 'pemilik' and (p_cabang is null or not exists (select 1 from cabang where id = p_cabang)) then
    perform _galat('Pilih cabang untuk pengguna ini.', 'cabangId');
  end if;
  uid := _buat_akun(p_username, p_sandi);
  insert into profil (id, nama, username, peran, "cabangId")
  values (uid, _bersih(p_nama), lower(btrim(p_username)), p_peran, case when p_peran = 'pemilik' then null else p_cabang end);
  return uid;
end $$;

create function ubah_profil(p_id uuid, p_nama text, p_peran text, p_cabang uuid, p_aktif boolean) returns void
language plpgsql security definer set search_path = public as $$
declare lama profil;
begin
  perform _wajib('kelolaPengguna');
  select * into lama from profil where id = p_id;
  if not found then perform _galat('Pengguna tidak ditemukan.'); end if;
  if _bersih(p_nama) = '' then perform _galat('Nama wajib diisi.', 'nama'); end if;
  if p_peran <> 'pemilik' and (p_cabang is null or not exists (select 1 from cabang where id = p_cabang)) then
    perform _galat('Pilih cabang untuk pengguna ini.', 'cabangId');
  end if;
  if p_id = auth.uid() and not p_aktif then perform _galat('Anda tidak bisa menonaktifkan akun sendiri.'); end if;
  if lama.peran = 'pemilik' and (p_peran <> 'pemilik' or not p_aktif)
     and not exists (select 1 from profil where peran = 'pemilik' and aktif = 1 and id <> p_id) then
    perform _galat('Harus ada minimal satu pemilik yang aktif.');
  end if;
  update profil set nama = _bersih(p_nama), peran = p_peran,
    "cabangId" = case when p_peran = 'pemilik' then null else p_cabang end,
    aktif = case when p_aktif then 1 else 0 end
  where id = p_id;
end $$;

-- Pemilik mengatur ulang kata sandi pengguna (mis. staf lupa sandi).
create function atur_sandi(p_id uuid, p_sandi text) returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform _wajib('kelolaPengguna');
  if length(coalesce(p_sandi, '')) < 6 then perform _galat('Kata sandi minimal 6 karakter.', 'sandi'); end if;
  update auth.users set encrypted_password = extensions.crypt(p_sandi, extensions.gen_salt('bf')), updated_at = now() where id = p_id;
end $$;

create function hapus_profil(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  perform _wajib('kelolaPengguna');
  if p_id = auth.uid() then perform _galat('Anda tidak bisa menghapus akun sendiri.'); end if;
  if (select peran from profil where id = p_id) = 'pemilik'
     and not exists (select 1 from profil where peran = 'pemilik' and aktif = 1 and id <> p_id) then
    perform _galat('Harus ada minimal satu pemilik.');
  end if;
  delete from profil where id = p_id;
  -- Hapus juga akun loginnya agar username bisa dipakai lagi.
  delete from auth.users where id = p_id;
end $$;

-- ───────── Barang ─────────
create function kode_berikutnya(p_cabang uuid) returns text language plpgsql stable security definer set search_path = public as $$
begin
  perform _wajib(null, p_cabang);
  return 'BRG-' || lpad((coalesce((select max(substring(kode from '^BRG-(\d+)$')::int) from barang where "cabangId" = p_cabang), 0) + 1)::text, 4, '0');
end $$;

create function _validasi_barang(c uuid, p jsonb, id_sendiri uuid) returns void language plpgsql security definer set search_path = public as $$
declare nm text := _bersih(p->>'nama'); kd text := upper(_bersih(p->>'kode'));
begin
  if kd = '' then perform _galat('Kode barang wajib diisi.', 'kode'); end if;
  if nm = '' then perform _galat('Nama barang wajib diisi.', 'nama'); end if;
  if length(nm) > 60 then perform _galat('Nama barang maksimal 60 karakter.', 'nama'); end if;
  if _bersih(p->>'satuan') = '' then perform _galat('Satuan wajib diisi.', 'satuan'); end if;
  if coalesce((p->>'stokMinimum')::numeric, -1) < 0 then perform _galat('Batas minimum tidak boleh negatif.', 'stokMinimum'); end if;
  if (p->>'hargaBeli')::numeric < 0 then perform _galat('Harga beli tidak valid.', 'hargaBeli'); end if;
  if exists (select 1 from barang where "cabangId" = c and diarsipkan = 0 and id is distinct from id_sendiri and lower(nama) = lower(nm)) then
    perform _galat('Barang "' || nm || '" sudah ada di cabang ini. Gunakan nama lain atau edit barang tersebut.', 'nama');
  end if;
  if exists (select 1 from barang where "cabangId" = c and diarsipkan = 0 and id is distinct from id_sendiri and upper(kode) = kd) then
    perform _galat('Kode ' || kd || ' sudah dipakai barang lain.', 'kode');
  end if;
end $$;

create function tambah_barang(p jsonb) returns barang language plpgsql security definer set search_path = public as $$
declare s profil; c uuid := (p->>'cabangId')::uuid; b barang; awal numeric := round(coalesce((p->>'stokAwal')::numeric, 0), 3);
begin
  s := _wajib('kelolaBarang', c);
  perform _validasi_barang(c, p, null);
  if awal < 0 then perform _galat('Stok awal tidak boleh negatif.', 'stokAwal'); end if;
  insert into barang ("cabangId", kode, nama, kategori, satuan, stok, "stokMinimum", lokasi, "hargaBeli")
  values (c, upper(_bersih(p->>'kode')), _bersih(p->>'nama'), coalesce(nullif(_bersih(p->>'kategori'), ''), 'Umum'),
          _bersih(p->>'satuan'), awal, round((p->>'stokMinimum')::numeric, 3), _bersih(p->>'lokasi'), (p->>'hargaBeli')::numeric)
  returning * into b;
  if awal > 0 then
    insert into transaksi ("cabangId", "penggunaId", "namaPengguna", "barangId", "namaBarang", satuan, jenis, jumlah, "stokSebelum", "stokSetelah", waktu, "hargaBeli", keterangan)
    values (c, s.id, s.nama, b.id, b.nama, b.satuan, 'masuk', awal, 0, awal, now(), b."hargaBeli", 'Stok awal');
  end if;
  perform _notif(c, 'barang_baru', 'Barang baru ditambahkan',
    b.nama || ' (' || b.kode || ') ditambahkan oleh ' || s.nama || ' dengan stok ' || _qty(awal, b.satuan) || '.', b.id, '/stok/' || b.id);
  perform _evaluasi(null, null, b);
  return b;
end $$;

create function ubah_barang(p_id uuid, p jsonb) returns barang language plpgsql security definer set search_path = public as $$
declare lama barang; b barang;
begin
  select * into lama from barang where id = p_id and diarsipkan = 0 for update;
  if not found then perform _galat('Barang tidak ditemukan.'); end if;
  perform _wajib('kelolaBarang', lama."cabangId");
  perform _validasi_barang(lama."cabangId", p, p_id);
  update barang set kode = upper(_bersih(p->>'kode')), nama = _bersih(p->>'nama'),
    kategori = coalesce(nullif(_bersih(p->>'kategori'), ''), 'Umum'), satuan = _bersih(p->>'satuan'),
    "stokMinimum" = round((p->>'stokMinimum')::numeric, 3), lokasi = _bersih(p->>'lokasi'),
    "hargaBeli" = (p->>'hargaBeli')::numeric, diubah = now()
  where id = p_id returning * into b;
  update belanja set nama = b.nama, satuan = b.satuan where "barangId" = p_id and "sudahDibeli" = 0;
  perform _evaluasi(lama.stok, lama."stokMinimum", b);
  return b;
end $$;

-- p = {"<id barang>": batasMinimum, ...}
create function simpan_limit(p jsonb) returns int language plpgsql security definer set search_path = public as $$
declare r record; lama barang; b barang; n int := 0;
begin
  for r in select key, value from jsonb_each_text(p) loop
    if r.value::numeric < 0 then perform _galat('Batas minimum harus angka 0 atau lebih.'); end if;
    select * into lama from barang where id = r.key::uuid and diarsipkan = 0 for update;
    if not found then continue; end if;
    perform _wajib('limit', lama."cabangId");
    update barang set "stokMinimum" = round(r.value::numeric, 3), diubah = now() where id = lama.id returning * into b;
    perform _evaluasi(lama.stok, lama."stokMinimum", b);
    n := n + 1;
  end loop;
  return n;
end $$;

-- Hapus = arsipkan, agar riwayat transaksi tetap utuh.
create function hapus_barang(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare b barang;
begin
  select * into b from barang where id = p_id and diarsipkan = 0;
  if not found then perform _galat('Barang tidak ditemukan.'); end if;
  perform _wajib('kelolaBarang', b."cabangId");
  update barang set diarsipkan = 1, diubah = now() where id = p_id;
  delete from belanja where "barangId" = p_id and "sudahDibeli" = 0;
  update notifikasi set dibaca = 1 where "barangId" = p_id;
end $$;

-- ───────── Transaksi (SATU-SATUNYA jalan mengubah stok) ─────────
create function catat_transaksi(p_barang uuid, p_jenis text, p_jumlah numeric, p_info jsonb default '{}') returns transaksi
language plpgsql security definer set search_path = public as $$
declare s profil; b barang; t transaksi; baru numeric; jml numeric := round(p_jumlah, 3);
        wkt timestamptz := coalesce((p_info->>'waktu')::timestamptz, now()); harga numeric := (p_info->>'hargaBeli')::numeric;
begin
  if p_jenis not in ('masuk', 'keluar') then perform _galat('Jenis transaksi tidak valid.'); end if;
  if jml is null or jml <= 0 then perform _galat('Jumlah harus lebih dari 0.', 'jumlah'); end if;
  if jml > 1000000000 then perform _galat('Jumlah terlalu besar.', 'jumlah'); end if;
  if wkt > now() + interval '5 minutes' then perform _galat('Tanggal tidak boleh di masa depan.', 'waktu'); end if;
  if harga < 0 then perform _galat('Harga beli tidak valid.', 'hargaBeli'); end if;
  -- Kunci baris barang: transaksi bersamaan dari banyak HP diproses bergiliran.
  select * into b from barang where id = p_barang and diarsipkan = 0 for update;
  if not found then perform _galat('Pilih barang terlebih dahulu.', 'barang'); end if;
  s := _wajib('transaksi', b."cabangId");
  if p_jenis = 'keluar' and jml > b.stok then
    perform _galat(case when b.stok <= 0 then 'Stok ' || b.nama || ' habis. Catat barang masuk terlebih dahulu.'
                        else 'Stok ' || b.nama || ' hanya ' || _qty(b.stok, b.satuan) || '. Kurangi jumlah keluar.' end, 'jumlah');
  end if;
  baru := case p_jenis when 'masuk' then b.stok + jml else b.stok - jml end;
  insert into transaksi ("cabangId", "penggunaId", "namaPengguna", "barangId", "namaBarang", satuan, jenis, jumlah,
                         "stokSebelum", "stokSetelah", waktu, "hargaBeli", pemasok, keperluan, keterangan)
  values (b."cabangId", s.id, s.nama, b.id, b.nama, b.satuan, p_jenis, jml, b.stok, baru, wkt,
          case when p_jenis = 'masuk' then harga end,
          case when p_jenis = 'masuk' then nullif(_bersih(p_info->>'pemasok'), '') end,
          case when p_jenis = 'keluar' then nullif(_bersih(p_info->>'keperluan'), '') end,
          nullif(_bersih(p_info->>'keterangan'), ''))
  returning * into t;
  update barang set stok = baru, diubah = now(),
    "hargaBeli" = case when p_jenis = 'masuk' and harga is not null then harga else "hargaBeli" end
  where id = b.id;
  perform _notif(b."cabangId", p_jenis,
    case p_jenis when 'masuk' then 'Barang masuk tercatat' else 'Barang keluar tercatat' end,
    b.nama || ' ' || case p_jenis when 'masuk' then '+' else '−' end || _qty(jml, b.satuan) || ' oleh ' || s.nama ||
    '. Stok sekarang ' || _qty(baru, b.satuan) || '.', b.id, '/stok/' || b.id);
  perform _evaluasi(b.stok, b."stokMinimum", (select x from barang x where x.id = b.id));
  return t;
end $$;

create function koreksi_stok(p_barang uuid, p_stok numeric, p_alasan text) returns void language plpgsql security definer set search_path = public as $$
declare s profil; b barang; target numeric := round(p_stok, 3);
begin
  if target is null or target < 0 then perform _galat('Stok fisik harus 0 atau lebih.', 'stok'); end if;
  if _bersih(p_alasan) = '' then perform _galat('Tuliskan alasan koreksi.', 'alasan'); end if;
  select * into b from barang where id = p_barang and diarsipkan = 0 for update;
  if not found then perform _galat('Barang tidak ditemukan.'); end if;
  s := _wajib('koreksi', b."cabangId");
  if target = b.stok then perform _galat('Stok fisik sama dengan stok tercatat.', 'stok'); end if;
  insert into transaksi ("cabangId", "penggunaId", "namaPengguna", "barangId", "namaBarang", satuan, jenis, jumlah, "stokSebelum", "stokSetelah", waktu, keterangan)
  values (b."cabangId", s.id, s.nama, b.id, b.nama, b.satuan, 'penyesuaian', target - b.stok, b.stok, target, now(), _bersih(p_alasan));
  update barang set stok = target, diubah = now() where id = b.id;
  perform _evaluasi(b.stok, b."stokMinimum", (select x from barang x where x.id = b.id));
end $$;

-- ───────── Jadwal belanja ─────────
create function cek_jadwal_belanja(p_cabang uuid) returns void language plpgsql security definer set search_path = public as $$
declare tgl date; n int; daftar text;
begin
  perform _wajib(null, p_cabang);
  foreach tgl in array array[current_date, current_date + 1] loop
    select count(*), string_agg(nama, ', ' order by nama) into n, daftar
      from (select nama from belanja where "cabangId" = p_cabang and tanggal = tgl and "sudahDibeli" = 0 order by nama) x;
    if n > 0 then
      perform _notif(p_cabang, 'jadwal_belanja',
        'Jadwal belanja ' || case when tgl = current_date then 'hari ini' else 'besok' end,
        n || ' barang perlu dibeli ' || _tanggal(tgl) || ': ' || daftar || '.',
        null, '/belanja?tanggal=' || tgl, 'belanja-' || p_cabang || '-' || tgl);
    end if;
  end loop;
end $$;

-- p_id null = tambah baru. Mengembalikan id item.
create function simpan_belanja(p_id uuid, p jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare c uuid; bid uuid := nullif(p->>'barangId', '')::uuid; nm text := _bersih(p->>'nama'); tgl date; dup text; hasil uuid;
begin
  if p_id is null then c := (p->>'cabangId')::uuid;
  else select "cabangId" into c from belanja where id = p_id;
    if c is null then perform _galat('Item belanja tidak ditemukan.'); end if;
  end if;
  perform _wajib('belanja', c);
  if nm = '' then perform _galat('Nama barang wajib diisi.', 'nama'); end if;
  if coalesce((p->>'jumlah')::numeric, 0) <= 0 then perform _galat('Jumlah harus lebih dari 0.', 'jumlah'); end if;
  if _bersih(p->>'satuan') = '' then perform _galat('Satuan wajib diisi.', 'satuan'); end if;
  if coalesce(p->>'tanggal', '') !~ '^\d{4}-\d{2}-\d{2}$' then perform _galat('Tanggal belanja wajib diisi.', 'tanggal'); end if;
  tgl := (p->>'tanggal')::date;
  if bid is not null and not exists (select 1 from barang where id = bid and "cabangId" = c) then perform _galat('Barang tidak ditemukan.', 'nama'); end if;
  select nama into dup from belanja where "cabangId" = c and tanggal = tgl and "sudahDibeli" = 0 and id is distinct from p_id
    and (case when bid is not null then "barangId" = bid else lower(nama) = lower(nm) end) limit 1;
  if dup is not null then perform _galat(dup || ' sudah ada di daftar belanja ' || _tanggal(tgl) || '.', 'nama'); end if;
  if p_id is null then
    insert into belanja ("cabangId", "barangId", nama, jumlah, satuan, prioritas, catatan, tanggal)
    values (c, bid, nm, round((p->>'jumlah')::numeric, 3), _bersih(p->>'satuan'), coalesce(p->>'prioritas', 'sedang'), _bersih(p->>'catatan'), tgl)
    returning id into hasil;
  else
    update belanja set "barangId" = bid, nama = nm, jumlah = round((p->>'jumlah')::numeric, 3), satuan = _bersih(p->>'satuan'),
      prioritas = coalesce(p->>'prioritas', 'sedang'), catatan = _bersih(p->>'catatan'), tanggal = tgl
    where id = p_id returning id into hasil;
  end if;
  perform cek_jadwal_belanja(c);
  return hasil;
end $$;

create function set_dibeli(p_id uuid, p_sudah boolean) returns void language plpgsql security definer set search_path = public as $$
declare c uuid;
begin
  select "cabangId" into c from belanja where id = p_id;
  if c is null then perform _galat('Item belanja tidak ditemukan.'); end if;
  perform _wajib('belanja', c);
  update belanja set "sudahDibeli" = case when p_sudah then 1 else 0 end, "dibeliPada" = case when p_sudah then now() end where id = p_id;
end $$;

create function hapus_belanja(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare c uuid;
begin
  select "cabangId" into c from belanja where id = p_id;
  if c is null then perform _galat('Item belanja tidak ditemukan.'); end if;
  perform _wajib('belanja', c);
  delete from belanja where id = p_id;
end $$;

-- Tambah satu barang ke jadwal (jumlah saran otomatis). false bila sudah ada.
create function tambah_ke_belanja(p_barang uuid, p_tanggal date) returns boolean language plpgsql security definer set search_path = public as $$
declare b barang; st text;
begin
  select * into b from barang where id = p_barang and diarsipkan = 0;
  if not found then perform _galat('Barang tidak ditemukan.'); end if;
  perform _wajib('belanja', b."cabangId");
  if exists (select 1 from belanja where "cabangId" = b."cabangId" and tanggal = p_tanggal and "sudahDibeli" = 0 and "barangId" = b.id) then
    return false;
  end if;
  st := _status(b.stok, b."stokMinimum");
  insert into belanja ("cabangId", "barangId", nama, jumlah, satuan, prioritas, catatan, tanggal)
  values (b."cabangId", b.id, b.nama, greatest(ceil(b."stokMinimum" * 2 - b.stok), ceil(b."stokMinimum"), 1), b.satuan,
          case when st in ('kritis', 'habis') then 'tinggi' else 'sedang' end, 'Stok tinggal ' || _qty(b.stok, b.satuan), p_tanggal);
  perform cek_jadwal_belanja(b."cabangId");
  return true;
end $$;

create function tambah_kritis_ke_belanja(p_cabang uuid, p_tanggal date) returns int language plpgsql security definer set search_path = public as $$
declare b record; n int := 0;
begin
  perform _wajib('belanja', p_cabang);
  for b in select id from barang where "cabangId" = p_cabang and diarsipkan = 0 and _status(stok, "stokMinimum") in ('kritis', 'habis') loop
    if tambah_ke_belanja(b.id, p_tanggal) then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- ───────── Data ─────────
-- Isi contoh barang ke cabang yang masih kosong (untuk mencoba aplikasi).
create function isi_contoh(p_cabang uuid) returns int language plpgsql security definer set search_path = public as $$
declare s profil; r record; b barang; n int := 0; kemarin date := current_date - 1;
begin
  s := _wajib('kelolaBarang', p_cabang);
  if exists (select 1 from barang where "cabangId" = p_cabang) then perform _galat('Cabang ini sudah punya barang. Data contoh hanya untuk cabang kosong.'); end if;
  for r in select * from (values
      ('Gula Pasir','Bahan Pokok','kg',8,5,'Rak A1',14500),('Susu','Minuman','pcs',20,12,'Kulkas',6000),
      ('Kopi','Minuman','pack',4,6,'Rak B2',18000),('Roti','Roti & Kue','pcs',25,10,'Etalase',4000),
      ('Beras','Bahan Pokok','kg',50,20,'Gudang',13000),('Minyak Goreng','Bahan Pokok','liter',18,6,'Rak A2',17000),
      ('Telur','Bahan Pokok','kg',12,5,'Rak A3',28000),('Teh Celup','Minuman','dus',4,3,'Rak B1',9000)
    ) v(nama, kategori, satuan, stok, mn, lokasi, harga) loop
    n := n + 1;
    insert into barang ("cabangId", kode, nama, kategori, satuan, stok, "stokMinimum", lokasi, "hargaBeli", dibuat, diubah)
    values (p_cabang, 'BRG-' || lpad(n::text, 4, '0'), r.nama, r.kategori, r.satuan, r.stok, r.mn, r.lokasi, r.harga, now() - interval '7 days', now() - interval '7 days')
    returning * into b;
    insert into transaksi ("cabangId", "penggunaId", "namaPengguna", "barangId", "namaBarang", satuan, jenis, jumlah, "stokSebelum", "stokSetelah", waktu, "hargaBeli", keterangan)
    values (p_cabang, s.id, s.nama, b.id, b.nama, b.satuan, 'masuk', r.stok, 0, r.stok, now() - interval '7 days', r.harga, 'Stok awal');
    perform _evaluasi(null, null, b);
  end loop;
  -- Beberapa transaksi contoh (lewat fungsi resmi agar stok & notifikasi konsisten)
  perform catat_transaksi((select id from barang where "cabangId" = p_cabang and nama = 'Gula Pasir'), 'keluar', 6, json_build_object('keperluan', 'Penjualan', 'waktu', (kemarin - 1) + time '13:20')::jsonb);
  perform catat_transaksi((select id from barang where "cabangId" = p_cabang and nama = 'Roti'), 'keluar', 20, json_build_object('keperluan', 'Penjualan', 'waktu', kemarin + time '14:15')::jsonb);
  perform catat_transaksi((select id from barang where "cabangId" = p_cabang and nama = 'Susu'), 'masuk', 10, json_build_object('pemasok', 'CV Segar Abadi', 'hargaBeli', 6000, 'waktu', kemarin + time '16:20')::jsonb);
  perform tambah_kritis_ke_belanja(p_cabang, current_date + 1);
  return n;
end $$;

-- Hapus semua data stok (barang, transaksi, belanja, notifikasi). Cabang & pengguna tetap.
create function reset_data() returns void language plpgsql security definer set search_path = public as $$
begin
  perform _wajib('kelolaData');
  delete from notifikasi where true;
  delete from belanja where true;
  delete from transaksi where true;
  delete from barang where true;
end $$;

-- ───────── Keamanan baris (RLS) ─────────
-- Baca: sesuai cabang. Tulis: hanya lewat fungsi di atas (kecuali tandai/hapus notifikasi).
alter table pengaturan enable row level security;
alter table cabang enable row level security;
alter table profil enable row level security;
alter table barang enable row level security;
alter table transaksi enable row level security;
alter table belanja enable row level security;
alter table notifikasi enable row level security;

create policy baca on pengaturan for select to authenticated using (true);
create policy baca on cabang for select to authenticated using (boleh_cabang(id));
create policy baca on profil for select to authenticated using (id = auth.uid() or adalah_pemilik());
create policy baca on barang for select to authenticated using (boleh_cabang("cabangId"));
create policy baca on transaksi for select to authenticated using (boleh_cabang("cabangId"));
create policy baca on belanja for select to authenticated using (boleh_cabang("cabangId"));
create policy baca on notifikasi for select to authenticated using (boleh_cabang("cabangId"));
create policy ubah on notifikasi for update to authenticated using (boleh_cabang("cabangId")) with check (boleh_cabang("cabangId"));
create policy hapus on notifikasi for delete to authenticated using (boleh_cabang("cabangId"));

-- Fungsi internal tidak boleh dipanggil langsung dari aplikasi.
revoke execute on function _galat, _wajib, _notif, _evaluasi, _validasi_barang, _buat_akun from public, anon, authenticated;

-- ───────── Realtime: perubahan langsung tampil di semua HP ─────────
do $$
declare t text;
begin
  foreach t in array array['barang', 'transaksi', 'belanja', 'notifikasi', 'cabang', 'profil', 'pengaturan'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
