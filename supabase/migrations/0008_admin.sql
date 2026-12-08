-- =====================================================================
-- Planmi · 0008 · Trang quản trị (Admin)
-- Chạy SAU 0001 → 0007. Chạy lại nhiều lần vẫn an toàn.
--
-- Bảo mật:
--  • Quyền admin nằm trong bảng public.admins, KHÔNG ai đọc/ghi được bảng này qua API.
--    Chỉ thêm admin bằng SQL Editor của Supabase (xem cuối file).
--  • Mọi thao tác quản trị đi qua hàm security definer, hàm nào cũng kiểm tra is_admin()
--    ở phía máy chủ trước khi làm gì. Ứng dụng KHÔNG dùng khóa service_role.
--  • Admin không thể tự khóa / xóa chính mình hay một admin khác.
-- =====================================================================

-- ---------- Danh sách admin ----------
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on table public.admins from anon, authenticated;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------- Điều chỉnh xu (admin cộng / thưởng / trừ) ----------
create table if not exists public.coin_adjustments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  amount int not null check (amount <> 0 and amount between -1000000 and 1000000),
  reason text not null default '' check (char_length(reason) <= 200),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists coin_adjustments_user on public.coin_adjustments (user_id, created_at desc);
alter table public.coin_adjustments enable row level security;
drop policy if exists "own adjustments select" on public.coin_adjustments;
create policy "own adjustments select" on public.coin_adjustments for select to authenticated using (user_id = auth.uid());
revoke all on table public.coin_adjustments from anon, authenticated;
grant select on table public.coin_adjustments to authenticated;

-- ---------- Số dư xu do ứng dụng báo lên (chỉ để admin xem) ----------
create table if not exists public.coin_snapshots (
  user_id uuid primary key references auth.users (id) on delete cascade,
  balance int not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.coin_snapshots enable row level security;
revoke all on table public.coin_snapshots from anon, authenticated;

create or replace function public.set_my_coin_snapshot(n int)
returns void language sql security definer set search_path = public as $$
  insert into public.coin_snapshots (user_id, balance, updated_at)
  select auth.uid(), greatest(0, least(n, 100000000)), now() where auth.uid() is not null
  on conflict (user_id) do update set balance = excluded.balance, updated_at = now();
$$;

-- ---------- Báo cáo: thêm trạng thái xử lý ----------
alter table public.reports add column if not exists status text not null default 'open';
alter table public.reports drop constraint if exists reports_status_check;
alter table public.reports add constraint reports_status_check check (status in ('open', 'resolved', 'dismissed'));
alter table public.reports add column if not exists resolved_at timestamptz;
create index if not exists reports_status on public.reports (status, created_at desc);

-- ---------- Tài khoản bị khóa không đăng bài / bình luận được ----------
create or replace function public.block_banned_writes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from auth.users where id = auth.uid() and banned_until is not null and banned_until > now()) then
    raise exception 'Tài khoản của bạn đang bị khóa';
  end if;
  return new;
end;
$$;
do $$
declare t text;
begin
  foreach t in array array['posts', 'post_comments', 'study_groups', 'study_rooms', 'challenges'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_banned', t);
    execute format('create trigger %I before insert on public.%I for each row execute function public.block_banned_writes()', t || '_banned', t);
  end loop;
end $$;

-- ---------- Mua đồ: tính cả xu admin cộng / trừ ----------
create or replace function public.validate_purchase()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  cat public.shop_catalog;
  m int := extract(month from now() at time zone 'Asia/Ho_Chi_Minh');
  focus_coins bigint;
  goal_bound bigint;
  streak_bound bigint;
  adjusted bigint;
  spent bigint;
begin
  select * into cat from public.shop_catalog where id = new.item_id;
  if not found then raise exception 'Vật phẩm không tồn tại'; end if;
  if new.price <> cat.price then raise exception 'Giá vật phẩm không hợp lệ'; end if;
  if cat.season_from is not null and not (
    (cat.season_from <= cat.season_to and m between cat.season_from and cat.season_to) or
    (cat.season_from > cat.season_to and (m >= cat.season_from or m <= cat.season_to))
  ) then raise exception 'Vật phẩm này chỉ bán theo mùa'; end if;
  if not cat.stackable and exists (select 1 from public.purchases where user_id = new.user_id and item_id = new.item_id) then
    raise exception 'Bạn đã sở hữu vật phẩm này';
  end if;

  select coalesce(sum(coins_earned), 0) into focus_coins from public.focus_sessions where user_id = new.user_id;
  select coalesce(sum(case level when 'day' then 5 when 'week' then 20 when 'month' then 50 else 0 end), 0) into goal_bound
    from (select distinct level, period_start from public.goals where user_id = new.user_id) g;
  select 15 * (count(*) / 7) into streak_bound
    from (select local_date from public.focus_sessions where user_id = new.user_id group by local_date having sum(focus_seconds) >= 600) d;
  select coalesce(sum(amount), 0) into adjusted from public.coin_adjustments where user_id = new.user_id;
  select coalesce(sum(price), 0) into spent from public.purchases where user_id = new.user_id;

  if spent + new.price > focus_coins + goal_bound + streak_bound + adjusted + 950 then
    raise exception 'Không đủ xu';
  end if;
  new.created_at := now();
  return new;
end;
$$;

-- =====================================================================
-- Hàm quản trị (đều kiểm tra is_admin() trước)
-- =====================================================================

create or replace function public.admin_guard()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Bạn không có quyền quản trị' using errcode = '42501'; end if;
end;
$$;

-- Tổng quan
create or replace function public.admin_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return jsonb_build_object(
    'users', (select count(*) from auth.users),
    'new_users_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'active_7d', (select count(distinct user_id) from public.focus_sessions where ended_at > now() - interval '7 days'),
    'banned', (select count(*) from auth.users where banned_until > now()),
    'focus_seconds', (select coalesce(sum(focus_seconds), 0) from public.focus_sessions),
    'focus_seconds_7d', (select coalesce(sum(focus_seconds), 0) from public.focus_sessions where ended_at > now() - interval '7 days'),
    'sessions', (select count(*) from public.focus_sessions),
    'posts', (select count(*) from public.posts),
    'comments', (select count(*) from public.post_comments),
    'open_reports', (select count(*) from public.reports where status = 'open'),
    'groups', (select count(*) from public.study_groups),
    'rooms', (select count(*) from public.study_rooms),
    'coins_adjusted', (select coalesce(sum(amount), 0) from public.coin_adjustments)
  );
end;
$$;

-- Danh sách người dùng (tìm theo email / tên / username)
create or replace function public.admin_list_users(q text default '', lim int default 50, off int default 0)
returns table (
  id uuid, email text, created_at timestamptz, last_sign_in_at timestamptz, banned_until timestamptz,
  email_confirmed boolean, is_admin boolean, username text, display_name text, avatar_path text, meta_avatar text, meta_name text,
  focus_seconds bigint, sessions bigint, coins_from_focus bigint, coins_adjusted bigint, coins_spent bigint,
  balance_snapshot int, balance_updated_at timestamptz, posts bigint, total bigint
) language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return query
  select u.id, u.email::text, u.created_at, u.last_sign_in_at, u.banned_until,
         u.email_confirmed_at is not null,
         exists (select 1 from public.admins a where a.user_id = u.id),
         pp.username, pp.display_name, pp.avatar_path,
         u.raw_user_meta_data ->> 'planmi_avatar',
         coalesce(p.display_name, u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'),
         coalesce((select sum(f.focus_seconds) from public.focus_sessions f where f.user_id = u.id), 0)::bigint,
         (select count(*) from public.focus_sessions f where f.user_id = u.id),
         coalesce((select sum(f.coins_earned) from public.focus_sessions f where f.user_id = u.id), 0)::bigint,
         coalesce((select sum(c.amount) from public.coin_adjustments c where c.user_id = u.id), 0)::bigint,
         coalesce((select sum(pu.price) from public.purchases pu where pu.user_id = u.id), 0)::bigint,
         cs.balance, cs.updated_at,
         (select count(*) from public.posts po where po.user_id = u.id),
         count(*) over ()
  from auth.users u
  left join public.public_profiles pp on pp.user_id = u.id
  left join public.profiles p on p.id = u.id
  left join public.coin_snapshots cs on cs.user_id = u.id
  where coalesce(q, '') = ''
     or u.email ilike '%' || q || '%'
     or pp.username ilike '%' || q || '%'
     or pp.display_name ilike '%' || q || '%'
     or p.display_name ilike '%' || q || '%'
  order by u.created_at desc
  limit greatest(1, least(lim, 200)) offset greatest(0, off);
end;
$$;

-- Khóa / mở khóa tài khoản. days = 0 hoặc null: mở khóa; days >= 36500: khóa vĩnh viễn
create or replace function public.admin_set_ban(target uuid, days int)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare until timestamptz;
begin
  perform public.admin_guard();
  if target = auth.uid() then raise exception 'Không thể tự khóa tài khoản của mình'; end if;
  if exists (select 1 from public.admins where user_id = target) then raise exception 'Không thể khóa tài khoản admin'; end if;
  until := case when coalesce(days, 0) <= 0 then null else now() + make_interval(days => least(days, 36500)) end;
  update auth.users set banned_until = until, updated_at = now() where id = target;
  if not found then raise exception 'Không tìm thấy người dùng'; end if;
  -- đăng xuất khỏi mọi thiết bị
  if until is not null then delete from auth.sessions where user_id = target; end if;
  return until;
end;
$$;

-- Xóa hẳn tài khoản (mọi dữ liệu của người đó bị xóa theo)
create or replace function public.admin_delete_user(target uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.admin_guard();
  if target = auth.uid() then raise exception 'Không thể tự xóa tài khoản của mình ở đây'; end if;
  if exists (select 1 from public.admins where user_id = target) then raise exception 'Không thể xóa tài khoản admin'; end if;
  delete from auth.users where id = target;
  if not found then raise exception 'Không tìm thấy người dùng'; end if;
end;
$$;

-- Cộng (amount > 0) hoặc trừ (amount < 0) xu cho một người
create or replace function public.admin_adjust_coins(target uuid, amount int, reason text default '')
returns uuid language plpgsql security definer set search_path = public as $$
declare nid uuid;
begin
  perform public.admin_guard();
  if amount is null or amount = 0 then raise exception 'Số xu phải khác 0'; end if;
  if not exists (select 1 from auth.users where id = target) then raise exception 'Không tìm thấy người dùng'; end if;
  insert into public.coin_adjustments (user_id, amount, reason, created_by)
  values (target, amount, left(coalesce(reason, ''), 200), auth.uid())
  returning id into nid;
  return nid;
end;
$$;

-- Thưởng xu cho TẤT CẢ người dùng (chỉ cộng)
create or replace function public.admin_reward_all(amount int, reason text default '')
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform public.admin_guard();
  if amount is null or amount <= 0 or amount > 100000 then raise exception 'Số xu thưởng phải từ 1 đến 100000'; end if;
  insert into public.coin_adjustments (user_id, amount, reason, created_by)
  select u.id, amount, left(coalesce(reason, ''), 200), auth.uid() from auth.users u where u.banned_until is null or u.banned_until <= now();
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Lịch sử điều chỉnh xu (target null = tất cả)
create or replace function public.admin_coin_log(target uuid default null, lim int default 100)
returns table (id uuid, user_id uuid, email text, username text, amount int, reason text, created_at timestamptz, admin_email text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return query
  select c.id, c.user_id, u.email::text, pp.username, c.amount, c.reason, c.created_at, a.email::text
  from public.coin_adjustments c
  join auth.users u on u.id = c.user_id
  left join public.public_profiles pp on pp.user_id = c.user_id
  left join auth.users a on a.id = c.created_by
  where target is null or c.user_id = target
  order by c.created_at desc
  limit greatest(1, least(lim, 500));
end;
$$;

-- Bài viết gần đây (mọi nhóm, kể cả riêng tư)
create or replace function public.admin_list_posts(q text default '', lim int default 30, off int default 0)
returns table (id uuid, user_id uuid, username text, display_name text, avatar_path text, kind text, body text, image_path text,
               group_id uuid, group_name text, created_at timestamptz, likes bigint, comments bigint, open_reports bigint, total bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return query
  select p.id, p.user_id, pp.username, pp.display_name, pp.avatar_path, p.kind, p.body, p.image_path, p.group_id, g.name,
         p.created_at,
         (select count(*) from public.post_likes l where l.post_id = p.id),
         (select count(*) from public.post_comments c where c.post_id = p.id),
         (select count(*) from public.reports r where r.target_type = 'post' and r.target_id = p.id and r.status = 'open'),
         count(*) over ()
  from public.posts p
  join public.public_profiles pp on pp.user_id = p.user_id
  left join public.study_groups g on g.id = p.group_id
  where coalesce(q, '') = '' or p.body ilike '%' || q || '%' or pp.username ilike '%' || q || '%' or pp.display_name ilike '%' || q || '%'
  order by p.created_at desc
  limit greatest(1, least(lim, 100)) offset greatest(0, off);
end;
$$;

create or replace function public.admin_post_comments(pid uuid)
returns table (id uuid, user_id uuid, username text, display_name text, body text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return query
  select c.id, c.user_id, pp.username, pp.display_name, c.body, c.created_at
  from public.post_comments c join public.public_profiles pp on pp.user_id = c.user_id
  where c.post_id = pid order by c.created_at;
end;
$$;

-- Xóa nội dung: post | comment | group | room | challenge. Báo cáo liên quan được đánh dấu đã xử lý.
create or replace function public.admin_delete_content(kind text, target uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.admin_guard();
  if kind = 'post' then delete from public.posts where id = target;
  elsif kind = 'comment' then delete from public.post_comments where id = target;
  elsif kind = 'group' then delete from public.study_groups where id = target;
  elsif kind = 'room' then delete from public.study_rooms where id = target;
  elsif kind = 'challenge' then delete from public.challenges where id = target;
  else raise exception 'Loại nội dung không hợp lệ';
  end if;
  update public.reports set status = 'resolved', resolved_at = now()
  where target_id = target and status = 'open';
end;
$$;

-- Báo cáo kèm bản xem trước nội dung bị báo cáo
create or replace function public.admin_list_reports(only_open boolean default true, lim int default 100)
returns table (id uuid, target_type text, target_id uuid, reason text, status text, created_at timestamptz,
               reporter_username text, reporter_email text, preview text, author_id uuid, author_username text, author_banned boolean,
               target_exists boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return query
  with r as (select * from public.reports rr where not only_open or rr.status = 'open' order by rr.created_at desc limit greatest(1, least(lim, 500))),
  t as (
    select r.id as rid,
      case r.target_type
        when 'post' then (select left(p.body, 300) from public.posts p where p.id = r.target_id)
        when 'comment' then (select left(c.body, 300) from public.post_comments c where c.id = r.target_id)
        when 'group' then (select g.name from public.study_groups g where g.id = r.target_id)
        when 'room' then (select s.name from public.study_rooms s where s.id = r.target_id)
        when 'user' then (select coalesce(nullif(pp.display_name, ''), pp.username) from public.public_profiles pp where pp.user_id = r.target_id)
      end as preview,
      case r.target_type
        when 'post' then (select p.user_id from public.posts p where p.id = r.target_id)
        when 'comment' then (select c.user_id from public.post_comments c where c.id = r.target_id)
        when 'group' then (select g.owner_id from public.study_groups g where g.id = r.target_id)
        when 'room' then (select s.owner_id from public.study_rooms s where s.id = r.target_id)
        when 'user' then r.target_id
      end as author
    from r
  )
  select r.id, r.target_type, r.target_id, r.reason, r.status, r.created_at,
         rp.username, ru.email::text, t.preview, t.author, ap.username,
         coalesce(au.banned_until > now(), false),
         t.author is not null
  from r join t on t.rid = r.id
  left join public.public_profiles rp on rp.user_id = r.reporter_id
  left join auth.users ru on ru.id = r.reporter_id
  left join public.public_profiles ap on ap.user_id = t.author
  left join auth.users au on au.id = t.author
  order by r.created_at desc;
end;
$$;

create or replace function public.admin_set_report_status(rid uuid, new_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.admin_guard();
  if new_status not in ('open', 'resolved', 'dismissed') then raise exception 'Trạng thái không hợp lệ'; end if;
  update public.reports set status = new_status, resolved_at = case when new_status = 'open' then null else now() end where id = rid;
end;
$$;

-- ---------- Quyền gọi hàm ----------
do $$
declare f text;
begin
  foreach f in array array[
    'is_admin()', 'set_my_coin_snapshot(int)', 'admin_overview()', 'admin_list_users(text, int, int)', 'admin_set_ban(uuid, int)',
    'admin_delete_user(uuid)', 'admin_adjust_coins(uuid, int, text)', 'admin_reward_all(int, text)', 'admin_coin_log(uuid, int)',
    'admin_list_posts(text, int, int)', 'admin_post_comments(uuid)', 'admin_delete_content(text, uuid)',
    'admin_list_reports(boolean, int)', 'admin_set_report_status(uuid, text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  revoke all on function public.admin_guard() from public, anon, authenticated;
  revoke all on function public.block_banned_writes() from public, anon, authenticated;
end $$;

-- Người dùng nhận xu ngay khi admin tặng (realtime)
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'coin_adjustments') then
    alter publication supabase_realtime add table public.coin_adjustments;
  end if;
exception when undefined_object then null;
end $$;

-- =====================================================================
-- BƯỚC CUỐI: tự cấp quyền admin cho tài khoản của bạn.
-- Bỏ dấu "--" ở dòng dưới, thay EMAIL_CUA_BAN bằng email bạn dùng để đăng nhập Planmi, rồi chạy.
-- (Đừng lưu email thật vào file này trên GitHub vì repo đang công khai.)
-- insert into public.admins (user_id) select id from auth.users where email = 'EMAIL_CUA_BAN' on conflict do nothing;
-- =====================================================================
