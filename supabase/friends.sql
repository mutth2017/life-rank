-- เล่นกับเพื่อน: รับเฉพาะคนที่เชิญ และแบ่งชุดเนื้อหาของเจ้าของตามชั้นปี
-- รันใน SQL Editor ของโปรเจกต์ life-rank ครั้งเดียว รันซ้ำได้ ต้องมีบัญชีเจ้าของอยู่แล้วบัญชีเดียว
-- กฎ: ชุดด้านเภสัชเห็นเมื่อเรียนถึงปีของชุดแล้ว (ดูจาก term ของหัวข้อ 1 = ปี 3 เทอม 1) ชุดด้านอื่นเห็นทุกคน ข้อยกเว้นรายคนชนะกฎเสมอ
begin;
create schema if not exists private;

create table if not exists public.members (
  email text primary key check (email = lower(btrim(email)) and email like '%_@_%'),
  user_id uuid unique references auth.users(id) on delete set null,
  year int check (year between 1 and 6),                 -- ว่าง = ไม่ได้เรียนเภสัช
  is_owner boolean not null default false
);
create unique index if not exists one_owner on public.members (is_owner) where is_owner;
create table if not exists public.pack_exceptions (
  pack_id text not null,
  email text not null references public.members(email) on delete cascade,
  allow boolean not null,
  primary key (pack_id, email)
);
-- อ่านและแก้ผ่านฟังก์ชันข้างล่างเท่านั้น
alter table public.members enable row level security;
alter table public.pack_exceptions enable row level security;
revoke all on public.members, public.pack_exceptions from anon, authenticated;

do $$ begin
  if not exists (select 1 from public.members where is_owner) then
    if (select count(*) from auth.users) <> 1 then raise exception 'ต้องมีบัญชีเจ้าของบัญชีเดียวก่อนรันไฟล์นี้'; end if;
    insert into public.members (email, user_id, year, is_owner) select lower(email), id, 3, true from auth.users;
  end if;
end $$;

-- ---------- ใครเห็นชุดไหน ----------
create or replace function private.pack_year(d jsonb) returns int
language sql immutable set search_path = '' as $$
  select case when d->>'area' = 'pharm' then coalesce((select max(3 + floor(((t->>'term')::int - 1) / 2.0))::int from jsonb_array_elements(d->'topics') t), 1) end
$$;
create or replace function private.can_see(p_owner uuid, p_pack text, d jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    join public.members o on o.is_owner and o.user_id = p_owner
    left join public.pack_exceptions e on e.pack_id = p_pack and e.email = m.email
    where m.user_id = (select auth.uid()) and coalesce(d->>'area', '') not like 'x-%'          -- ด้านที่เจ้าของเพิ่มเองไม่แชร์
      and coalesce(e.allow, private.pack_year(d) is null or coalesce(m.year, 0) >= private.pack_year(d)))
$$;
drop policy if exists "read shared packs" on public.packs;
create policy "read shared packs" on public.packs for select to authenticated using (private.can_see(user_id, id, data));

-- ---------- สมัครได้เฉพาะอีเมลที่เชิญ และต้องเข้าด้วย Google (Google ยืนยันแล้วว่าเป็นเจ้าของอีเมล) ----------
create or replace function private.invited_only() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_app_meta_data->>'provider' is distinct from 'google'
     or not exists (select 1 from public.members where email = lower(new.email) and user_id is null)
  then raise exception 'not invited'; end if;
  return new;
end $$;
create or replace function private.link_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin update public.members set user_id = new.id where email = lower(new.email); return new; end $$;
drop trigger if exists invited_only on auth.users;
create trigger invited_only before insert on auth.users for each row execute function private.invited_only();
drop trigger if exists link_member on auth.users;
create trigger link_member after insert on auth.users for each row execute function private.link_member();
drop trigger if exists one_account_only on auth.users;

-- ---------- หน้าเพื่อนและเนื้อหา ----------
create or replace function private.require_owner() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare u uuid;
begin
  select user_id into u from public.members where is_owner and user_id = auth.uid();
  if u is null then raise exception 'owner only'; end if;
  return u;
end $$;
create or replace function public.my_role() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('owner', is_owner, 'year', year) from public.members where user_id = auth.uid()
$$;
create or replace function public.friends_view() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.require_owner();
begin
  return jsonb_build_object(
    'friends', (select coalesce(jsonb_agg(jsonb_build_object('email', email, 'year', year, 'joined', user_id is not null) order by email), '[]') from public.members where not is_owner),
    'packs', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', coalesce(data->>'title', id), 'year', private.pack_year(data)) order by private.pack_year(data) nulls last, id), '[]')
              from (select distinct on (id) id, data from public.packs where user_id = u and coalesce(data->>'area', '') not like 'x-%' order by id, rev desc) p),
    'except', (select coalesce(jsonb_agg(jsonb_build_object('pack', pack_id, 'email', email, 'allow', allow)), '[]') from public.pack_exceptions));
end $$;
create or replace function public.friend_save(p_email text, p_year int) returns void
language plpgsql security definer set search_path = '' as $$
declare e text := lower(btrim(p_email));
begin
  perform private.require_owner();
  if exists (select 1 from public.members where email = e and is_owner) then raise exception 'owner'; end if;
  insert into public.members (email, year, user_id) values (e, p_year, (select id from auth.users where lower(email) = e))
  on conflict (email) do update set year = excluded.year;
end $$;
create or replace function public.friend_remove(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
begin perform private.require_owner(); delete from public.members where email = lower(btrim(p_email)) and not is_owner; end $$;
create or replace function public.pack_except(p_pack text, p_email text, p_allow boolean) returns void   -- p_allow ว่าง = กลับไปใช้กฎ
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_owner();
  if p_allow is null then delete from public.pack_exceptions where pack_id = p_pack and email = p_email;
  else insert into public.pack_exceptions values (p_pack, p_email, p_allow) on conflict (pack_id, email) do update set allow = excluded.allow; end if;
end $$;
revoke all on function public.my_role(), public.friends_view(), public.friend_save(text, int), public.friend_remove(text), public.pack_except(text, text, boolean) from public, anon;
grant execute on function public.my_role(), public.friends_view(), public.friend_save(text, int), public.friend_remove(text), public.pack_except(text, text, boolean) to authenticated;

-- ---------- ปิดช่องเดิมที่ไม่มีผลตอนมีบัญชีเดียว ----------
drop policy if exists "read all profiles" on public.profiles;            -- ชื่อเริ่มต้นมาจากอีเมล แต่ละคนอ่านของตัวเองได้จาก "manage own profile"
create or replace function public.add_xp(p_user_id uuid, p_xp int) returns void
language sql security definer set search_path = '' as $$
  update public.profiles set total_xp = total_xp + p_xp where id = p_user_id and id = auth.uid()
$$;
commit;
