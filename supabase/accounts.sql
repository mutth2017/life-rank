-- สมัครและล็อกอินด้วยไอดี ไม่ใช้อีเมล จำกัด 10 บัญชี · รันหลัง friends.sql (ถ้ารัน friends.sql ซ้ำ ต้องรันไฟล์นี้ซ้ำด้วย เพราะแก้ private.invited_only ตัวเดียวกัน)
-- รันกับฐานข้อมูลจริงแล้วเมื่อ 2027-01-01 (เวลาไทย) เป็น migration setup_codes และ id_signup_max_10
create table if not exists private.setup_codes (
  hash text primary key check (hash ~ '^[0-9a-f]{64}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz
);
alter table private.setup_codes enable row level security;
revoke all on private.setup_codes from public, anon, authenticated;
create or replace function public.setup_code_claim(p_hash text) returns uuid
language sql volatile security definer set search_path = '' as $$
  update private.setup_codes set used_at = now() where hash = p_hash and used_at is null and expires_at > now() returning user_id
$$;
create or replace function public.setup_code_release(p_hash text) returns void
language sql volatile security definer set search_path = '' as $$
  update private.setup_codes set used_at = null where hash = p_hash
$$;

create or replace function private.invited_only() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(771010);
  if (select count(*) from auth.users) >= 10 then raise exception 'full'; end if;
  if (new.raw_app_meta_data->>'provider' is distinct from 'google' and lower(new.email) not like '%@id.life-rank.invalid')
     or not exists (select 1 from public.members where email = lower(new.email) and user_id is null)
  then raise exception 'not invited'; end if;
  return new;
end $$;
create or replace function public.id_reserve(p_id text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare e text := p_id || '@id.life-rank.invalid';
begin
  if p_id !~ '^[a-z0-9_]{3,20}$' then return 'bad'; end if;
  if exists (select 1 from auth.users where lower(email) = e) then return 'taken'; end if;
  if (select count(*) from auth.users) >= 10 then return 'full'; end if;
  insert into public.members (email) values (e) on conflict (email) do nothing;
  return 'ok';
end $$;
create or replace function public.id_release(p_id text) returns void
language sql volatile security definer set search_path = '' as $$
  delete from public.members where email = p_id || '@id.life-rank.invalid' and user_id is null and year is null and not is_owner
$$;
create or replace function public.id_moved(p_user uuid, p_id text) returns void
language sql volatile security definer set search_path = '' as $$
  update public.members set email = p_id || '@id.life-rank.invalid' where user_id = p_user
$$;
revoke all on function public.setup_code_claim(text), public.setup_code_release(text), public.id_reserve(text), public.id_release(text), public.id_moved(uuid, text) from public, anon, authenticated;
grant execute on function public.setup_code_claim(text), public.setup_code_release(text), public.id_reserve(text), public.id_release(text), public.id_moved(uuid, text) to service_role;
