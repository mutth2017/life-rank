-- ลิงก์ลับ Google Calendar ของแต่ละไอดี เพิ่มตารางใหม่อย่างเดียว ไม่แตะ events, packs หรือสมาชิก
-- หน้าเว็บอ่านตารางนี้ตรงๆ ไม่ได้ มีแต่ฟังก์ชัน calendar (service_role) ที่อ่านได้ ถอนออก: drop function public.calendar_link_get, public.calendar_link_set; drop table private.calendar_links;
create table if not exists private.calendar_links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  url text not null check (url like 'https://calendar.google.com/calendar/ical/%/private-%/basic.ics'),
  saved_at timestamptz not null default now()
);
alter table private.calendar_links enable row level security;
revoke all on private.calendar_links from public, anon, authenticated;

create or replace function public.calendar_link_get(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select url from private.calendar_links where user_id = p_user
$$;
-- p_url ว่าง = เลิกเชื่อมและลบลิงก์
create or replace function public.calendar_link_set(p_user uuid, p_url text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_url is null then delete from private.calendar_links where user_id = p_user; return; end if;
  insert into private.calendar_links (user_id, url) values (p_user, p_url)
  on conflict (user_id) do update set url = excluded.url, saved_at = now();
end $$;
revoke all on function public.calendar_link_get(uuid), public.calendar_link_set(uuid, text) from public, anon, authenticated;
grant execute on function public.calendar_link_get(uuid), public.calendar_link_set(uuid, text) to service_role;
