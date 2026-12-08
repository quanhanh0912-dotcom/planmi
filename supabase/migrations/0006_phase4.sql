-- =====================================================================
-- Planmi · 0006 · Phase 4: Hồ sơ công khai, Cộng đồng, Nhóm, Thử thách,
--                        Bảng xếp hạng, Phòng học chung
-- Chạy SAU 0001 → 0005. Chạy lại nhiều lần vẫn an toàn.
--
-- Nguyên tắc bảo mật:
--  • Chỉ người đã đăng nhập mới đọc/ghi được dữ liệu cộng đồng (vai trò authenticated).
--  • Dữ liệu học tập riêng (focus_sessions…) KHÔNG bị mở ra; bảng xếp hạng, thử thách,
--    thống kê phòng học chỉ đọc qua hàm tổng hợp (security definer) và chỉ với người tự nguyện.
--  • Hồ sơ mặc định RIÊNG TƯ: người khác chỉ thấy tên + ảnh đại diện cho tới khi bạn bật công khai.
--  • Chặn người dùng: hai bên không thấy bài viết/bình luận của nhau, không theo dõi được nhau.
-- =====================================================================

-- ---------- Hồ sơ: phần nhận diện (luôn hiển thị cho người đã đăng nhập) ----------
create table if not exists public.public_profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_.]{3,24}$'),
  display_name text not null default '' check (char_length(display_name) <= 60),
  avatar_path text check (avatar_path is null or char_length(avatar_path) <= 300),
  is_public boolean not null default false,
  show_on_leaderboard boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (avatar_path is null or avatar_path like user_id::text || '/%')
);

-- ---------- Hồ sơ: phần chi tiết (chỉ hiện khi công khai, hoặc với chính chủ) ----------
create table if not exists public.profile_details (
  user_id uuid primary key default auth.uid() references public.public_profiles (user_id) on delete cascade,
  bio text not null default '' check (char_length(bio) <= 300),
  goal text not null default '' check (char_length(goal) <= 200),
  subjects text[] not null default '{}' check (cardinality(subjects) <= 12),
  cover_path text check (cover_path is null or char_length(cover_path) <= 300),
  -- ảnh chụp thống kê do ứng dụng tính (streak, số cây, thành tựu, khu vườn) – chỉ để hiển thị
  stats jsonb not null default '{}' check (octet_length(stats::text) < 60000),
  updated_at timestamptz not null default now(),
  check (cover_path is null or cover_path like user_id::text || '/%')
);

-- ---------- Theo dõi & chặn ----------
create table if not exists public.follows (
  follower_id uuid not null default auth.uid() references public.public_profiles (user_id) on delete cascade,
  followee_id uuid not null references public.public_profiles (user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index if not exists follows_followee on public.follows (followee_id);

create table if not exists public.blocks (
  blocker_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

-- true nếu một trong hai người đã chặn người kia
create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;

-- ---------- Nhóm học tập ----------
create table if not exists public.study_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  description text not null default '' check (char_length(description) <= 500),
  subject text not null default '' check (char_length(subject) <= 60),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  is_public boolean not null default true,
  invite_code text not null unique default substr(md5(random()::text || clock_timestamp()::text), 1, 10),
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id uuid not null references public.study_groups (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists group_members_user on public.group_members (user_id);

create or replace function public.is_group_member(gid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.group_members where group_id = gid and user_id = auth.uid());
$$;

create or replace function public.can_see_group(gid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.study_groups g where g.id = gid and (g.is_public or g.owner_id = auth.uid()))
      or public.is_group_member(gid);
$$;

-- Người tạo nhóm tự trở thành chủ nhóm
create or replace function public.add_group_owner()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.group_members (group_id, user_id, role) values (new.id, new.owner_id, 'owner')
  on conflict do nothing;
  return new;
end;
$$;
drop trigger if exists study_groups_owner on public.study_groups;
create trigger study_groups_owner after insert on public.study_groups
  for each row execute function public.add_group_owner();

-- Vào nhóm riêng tư bằng mã mời
create or replace function public.join_group_by_code(code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  if auth.uid() is null then raise exception 'Cần đăng nhập'; end if;
  select id into gid from public.study_groups where invite_code = code;
  if gid is null then raise exception 'Mã mời không đúng'; end if;
  insert into public.group_members (group_id, user_id) values (gid, auth.uid()) on conflict do nothing;
  return gid;
end;
$$;

-- ---------- Bài viết, thích, lưu, bình luận ----------
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.public_profiles (user_id) on delete cascade,
  kind text not null default 'text' check (kind in ('text', 'focus', 'achievement', 'streak', 'garden')),
  body text not null default '' check (char_length(body) <= 2000),
  image_path text check (image_path is null or char_length(image_path) <= 300),
  meta jsonb not null default '{}' check (octet_length(meta::text) < 4000),
  group_id uuid references public.study_groups (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (image_path is null or image_path like user_id::text || '/%'),
  check (kind <> 'text' or char_length(btrim(body)) > 0 or image_path is not null)
);
create index if not exists posts_created on public.posts (created_at desc);
create index if not exists posts_user on public.posts (user_id, created_at desc);
create index if not exists posts_group on public.posts (group_id, created_at desc);

create table if not exists public.post_likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.post_saves (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.public_profiles (user_id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists post_comments_post on public.post_comments (post_id, created_at);

-- Chống spam: giới hạn số bài viết / bình luận mỗi giờ
create or replace function public.rate_limit_community()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if tg_table_name = 'posts' then
    select count(*) into n from public.posts where user_id = new.user_id and created_at > now() - interval '1 hour';
    if n >= 20 then raise exception 'Bạn đăng bài hơi nhanh, thử lại sau ít phút nhé'; end if;
  else
    select count(*) into n from public.post_comments where user_id = new.user_id and created_at > now() - interval '1 hour';
    if n >= 60 then raise exception 'Bạn bình luận hơi nhanh, thử lại sau ít phút nhé'; end if;
  end if;
  new.created_at := now();
  return new;
end;
$$;
drop trigger if exists posts_rate on public.posts;
create trigger posts_rate before insert on public.posts for each row execute function public.rate_limit_community();
drop trigger if exists comments_rate on public.post_comments;
create trigger comments_rate before insert on public.post_comments for each row execute function public.rate_limit_community();

-- ---------- Báo cáo nội dung ----------
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  target_type text not null check (target_type in ('post', 'comment', 'user', 'group', 'room')),
  target_id uuid not null,
  reason text not null check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now(),
  unique (reporter_id, target_type, target_id)
);

-- ---------- Thử thách học tập 7 / 21 / 30 ngày ----------
create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 80),
  description text not null default '' check (char_length(description) <= 500),
  days int not null check (days in (7, 21, 30)),
  daily_minutes int not null default 30 check (daily_minutes between 5 and 600),
  start_date date not null,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  group_id uuid references public.study_groups (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (start_date between date '2024-01-01' and date '2100-01-01')
);

create table if not exists public.challenge_members (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.public_profiles (user_id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (challenge_id, user_id)
);
create index if not exists challenge_members_user on public.challenge_members (user_id);

-- ---------- Phòng học chung ----------
create table if not exists public.study_rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  description text not null default '' check (char_length(description) <= 300),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  is_public boolean not null default true,
  invite_code text not null unique default substr(md5(random()::text || clock_timestamp()::text), 1, 10),
  focus_minutes int not null default 25 check (focus_minutes between 5 and 180),
  break_minutes int not null default 5 check (break_minutes between 1 and 60),
  goal_text text not null default '' check (char_length(goal_text) <= 200),
  goal_minutes int not null default 120 check (goal_minutes between 0 and 100000),
  anyone_controls boolean not null default true,
  max_members int not null default 20 check (max_members between 2 and 50),
  -- trạng thái đồng hồ chung, chỉ đổi qua hàm room_timer() (giờ máy chủ)
  timer_phase text not null default 'idle' check (timer_phase in ('idle', 'focus', 'break')),
  timer_ends_at timestamptz,
  timer_paused_ms int,
  timer_round int not null default 0,
  created_at timestamptz not null default now(),
  last_active_at timestamptz not null default now()
);

create table if not exists public.room_members (
  room_id uuid not null references public.study_rooms (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.public_profiles (user_id) on delete cascade,
  status text not null default 'idle' check (status in ('idle', 'focusing', 'break', 'away')),
  status_text text not null default '' check (char_length(status_text) <= 80),
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  primary key (room_id, user_id)
);
create index if not exists room_members_user on public.room_members (user_id);

create or replace function public.is_room_member(rid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.room_members where room_id = rid and user_id = auth.uid());
$$;

-- Phiên tập trung trong phòng học được gắn room_id để thống kê "học cùng nhau"
alter table public.focus_sessions add column if not exists room_id uuid references public.study_rooms (id) on delete set null;
create index if not exists focus_room on public.focus_sessions (room_id) where room_id is not null;

-- Giới hạn số thành viên, đóng dấu thời gian máy chủ
create or replace function public.room_member_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare cap int; n int;
begin
  select max_members into cap from public.study_rooms where id = new.room_id;
  select count(*) into n from public.room_members where room_id = new.room_id;
  if n >= cap then raise exception 'Phòng đã đủ người'; end if;
  new.joined_at := now();
  new.last_seen := now();
  return new;
end;
$$;
drop trigger if exists room_members_guard on public.room_members;
create trigger room_members_guard before insert on public.room_members
  for each row execute function public.room_member_guard();

create or replace function public.room_member_touch()
returns trigger language plpgsql as $$
begin
  -- chỉ được đổi trạng thái của mình; giữ nguyên các cột còn lại
  new.room_id := old.room_id;
  new.user_id := old.user_id;
  new.joined_at := old.joined_at;
  new.last_seen := now();
  return new;
end;
$$;
drop trigger if exists room_members_touch on public.room_members;
create trigger room_members_touch before update on public.room_members
  for each row execute function public.room_member_touch();

-- Chủ phòng tự vào phòng khi tạo
create or replace function public.add_room_owner()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.room_members (room_id, user_id) values (new.id, new.owner_id) on conflict do nothing;
  return new;
end;
$$;
drop trigger if exists study_rooms_owner on public.study_rooms;
create trigger study_rooms_owner after insert on public.study_rooms
  for each row execute function public.add_room_owner();

-- Không cho sửa trực tiếp đồng hồ / chủ phòng qua API (chỉ qua room_timer)
create or replace function public.study_room_guard()
returns trigger language plpgsql as $$
begin
  if current_setting('planmi.room_timer', true) is distinct from 'on' then
    new.owner_id := old.owner_id;
    new.invite_code := old.invite_code;
    new.timer_phase := old.timer_phase;
    new.timer_ends_at := old.timer_ends_at;
    new.timer_paused_ms := old.timer_paused_ms;
    new.timer_round := old.timer_round;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;
drop trigger if exists study_rooms_guard on public.study_rooms;
create trigger study_rooms_guard before update on public.study_rooms
  for each row execute function public.study_room_guard();

-- Vào phòng riêng tư bằng mã mời
create or replace function public.join_room_by_code(code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  if auth.uid() is null then raise exception 'Cần đăng nhập'; end if;
  select id into rid from public.study_rooms where invite_code = code;
  if rid is null then raise exception 'Mã mời không đúng'; end if;
  insert into public.room_members (room_id, user_id) values (rid, auth.uid()) on conflict do nothing;
  return rid;
end;
$$;

-- Điều khiển đồng hồ chung: start | pause | resume | reset | advance
-- advance chỉ có tác dụng khi pha hiện tại đã hết giờ (nhiều máy gọi cùng lúc vẫn chỉ chuyển 1 lần)
create or replace function public.room_timer(rid uuid, action text, expected_round int default null)
returns public.study_rooms language plpgsql security definer set search_path = public as $$
declare r public.study_rooms;
begin
  select * into r from public.study_rooms where id = rid for update;
  if r.id is null then raise exception 'Không tìm thấy phòng'; end if;
  if not public.is_room_member(rid) then raise exception 'Bạn chưa ở trong phòng này'; end if;
  if action <> 'advance' and not (r.anyone_controls or r.owner_id = auth.uid()) then
    raise exception 'Chỉ chủ phòng được điều khiển đồng hồ';
  end if;
  perform set_config('planmi.room_timer', 'on', true);

  if action = 'start' then
    update public.study_rooms set timer_phase = 'focus', timer_ends_at = now() + make_interval(mins => focus_minutes),
      timer_paused_ms = null, timer_round = timer_round + 1, last_active_at = now() where id = rid returning * into r;
  elsif action = 'pause' and r.timer_phase <> 'idle' and r.timer_paused_ms is null then
    update public.study_rooms set timer_paused_ms = greatest(0, (extract(epoch from (timer_ends_at - now())) * 1000)::int),
      last_active_at = now() where id = rid returning * into r;
  elsif action = 'resume' and r.timer_paused_ms is not null then
    update public.study_rooms set timer_ends_at = now() + make_interval(secs => timer_paused_ms / 1000.0),
      timer_paused_ms = null, last_active_at = now() where id = rid returning * into r;
  elsif action = 'reset' then
    update public.study_rooms set timer_phase = 'idle', timer_ends_at = null, timer_paused_ms = null,
      last_active_at = now() where id = rid returning * into r;
  elsif action = 'advance' and r.timer_phase <> 'idle' and r.timer_paused_ms is null and r.timer_ends_at <= now() + interval '2 seconds'
        and (expected_round is null or expected_round = r.timer_round) then
    if r.timer_phase = 'focus' then
      update public.study_rooms set timer_phase = 'break', timer_ends_at = now() + make_interval(mins => break_minutes),
        timer_round = timer_round + 1, last_active_at = now() where id = rid returning * into r;
    else
      update public.study_rooms set timer_phase = 'focus', timer_ends_at = now() + make_interval(mins => focus_minutes),
        timer_round = timer_round + 1, last_active_at = now() where id = rid returning * into r;
    end if;
  end if;
  return r;
end;
$$;

-- Thống kê học cùng nhau (chỉ thành viên / phòng công khai)
create or replace function public.room_stats(rid uuid, since date default null)
returns table (user_id uuid, total_seconds bigint, today_seconds bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_room_member(rid) or exists (select 1 from public.study_rooms where id = rid and is_public)) then
    raise exception 'Không có quyền xem phòng này';
  end if;
  return query
    select s.user_id, sum(s.focus_seconds)::bigint,
           sum(case when s.local_date >= coalesce(since, current_date) then s.focus_seconds else 0 end)::bigint
    from public.focus_sessions s
    where s.room_id = rid
    group by s.user_id;
end;
$$;

-- ---------- Bảng xếp hạng (chỉ người bật "hiện trên bảng xếp hạng") ----------
create or replace function public.leaderboard(since date)
returns table (user_id uuid, seconds bigint)
language sql stable security definer set search_path = public as $$
  select s.user_id, sum(s.focus_seconds)::bigint as seconds
  from public.focus_sessions s
  join public.public_profiles p on p.user_id = s.user_id and p.show_on_leaderboard
  where s.local_date >= greatest(since, current_date - 400)
    and auth.uid() is not null
  group by s.user_id
  order by seconds desc
  limit 100;
$$;

-- Tiến độ thử thách: số ngày đạt đủ số phút học của mỗi thành viên
create or replace function public.challenge_board(cid uuid)
returns table (user_id uuid, days_done int, today_seconds bigint)
language plpgsql stable security definer set search_path = public as $$
declare c public.challenges;
begin
  select * into c from public.challenges where id = cid;
  if c.id is null then raise exception 'Không tìm thấy thử thách'; end if;
  if c.group_id is not null and not public.can_see_group(c.group_id) then raise exception 'Không có quyền xem'; end if;
  return query
    with daily as (
      select s.user_id, s.local_date, sum(s.focus_seconds) as secs
      from public.focus_sessions s
      join public.challenge_members m on m.challenge_id = cid and m.user_id = s.user_id
      where s.local_date between c.start_date and c.start_date + (c.days - 1)
      group by s.user_id, s.local_date
    )
    select m.user_id,
      coalesce((select count(*)::int from daily d where d.user_id = m.user_id and d.secs >= c.daily_minutes * 60), 0),
      coalesce((select sum(d.secs)::bigint from daily d where d.user_id = m.user_id and d.local_date = current_date), 0)
    from public.challenge_members m where m.challenge_id = cid;
end;
$$;

-- ---------- Tự cập nhật updated_at ----------
drop trigger if exists touch_public_profiles on public.public_profiles;
create trigger touch_public_profiles before update on public.public_profiles for each row execute function public.touch_updated_at();
drop trigger if exists touch_profile_details on public.profile_details;
create trigger touch_profile_details before update on public.profile_details for each row execute function public.touch_updated_at();

-- ---------- Row Level Security ----------
do $$
declare t text;
begin
  foreach t in array array['public_profiles', 'profile_details', 'follows', 'blocks', 'study_groups', 'group_members',
                            'posts', 'post_likes', 'post_saves', 'post_comments', 'reports', 'challenges',
                            'challenge_members', 'study_rooms', 'room_members'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Xóa policy cũ (để chạy lại được)
do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public' and tablename in
    ('public_profiles', 'profile_details', 'follows', 'blocks', 'study_groups', 'group_members', 'posts', 'post_likes',
     'post_saves', 'post_comments', 'reports', 'challenges', 'challenge_members', 'study_rooms', 'room_members') loop
    execute format('drop policy if exists %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- Hồ sơ nhận diện
create policy "pp read" on public.public_profiles for select to authenticated using (true);
create policy "pp insert" on public.public_profiles for insert to authenticated with check (user_id = auth.uid());
create policy "pp update" on public.public_profiles for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Hồ sơ chi tiết: công khai hoặc chính chủ, và không bị chặn
create policy "pd read" on public.profile_details for select to authenticated using (
  user_id = auth.uid()
  or (exists (select 1 from public.public_profiles p where p.user_id = profile_details.user_id and p.is_public)
      and not public.is_blocked_between(auth.uid(), user_id))
);
create policy "pd insert" on public.profile_details for insert to authenticated with check (user_id = auth.uid());
create policy "pd update" on public.profile_details for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Theo dõi
create policy "follows read" on public.follows for select to authenticated using (true);
create policy "follows insert" on public.follows for insert to authenticated
  with check (follower_id = auth.uid() and not public.is_blocked_between(follower_id, followee_id));
create policy "follows delete" on public.follows for delete to authenticated using (follower_id = auth.uid() or followee_id = auth.uid());

-- Chặn (chỉ mình thấy danh sách mình chặn)
create policy "blocks own" on public.blocks for all to authenticated using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

-- Nhóm
create policy "groups read" on public.study_groups for select to authenticated using (is_public or owner_id = auth.uid() or public.is_group_member(id));
create policy "groups insert" on public.study_groups for insert to authenticated with check (owner_id = auth.uid());
create policy "groups update" on public.study_groups for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "groups delete" on public.study_groups for delete to authenticated using (owner_id = auth.uid());

create policy "gm read" on public.group_members for select to authenticated using (public.can_see_group(group_id));
create policy "gm join public" on public.group_members for insert to authenticated with check (
  user_id = auth.uid() and role = 'member'
  and exists (select 1 from public.study_groups g where g.id = group_id and g.is_public)
);
create policy "gm leave" on public.group_members for delete to authenticated using (
  (user_id = auth.uid() and role <> 'owner')
  or exists (select 1 from public.study_groups g where g.id = group_id and g.owner_id = auth.uid() and group_members.role <> 'owner')
);

-- Bài viết
create policy "posts read" on public.posts for select to authenticated using (
  not public.is_blocked_between(auth.uid(), user_id)
  and (group_id is null or public.can_see_group(group_id))
);
create policy "posts insert" on public.posts for insert to authenticated with check (
  user_id = auth.uid() and (group_id is null or public.is_group_member(group_id))
);
create policy "posts delete" on public.posts for delete to authenticated using (
  user_id = auth.uid()
  or (group_id is not null and exists (select 1 from public.study_groups g where g.id = group_id and g.owner_id = auth.uid()))
);

create policy "likes read" on public.post_likes for select to authenticated using (true);
create policy "likes insert" on public.post_likes for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.posts p where p.id = post_id));
create policy "likes delete" on public.post_likes for delete to authenticated using (user_id = auth.uid());

create policy "saves own" on public.post_saves for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "comments read" on public.post_comments for select to authenticated using (
  not public.is_blocked_between(auth.uid(), user_id) and exists (select 1 from public.posts p where p.id = post_id)
);
create policy "comments insert" on public.post_comments for insert to authenticated with check (
  user_id = auth.uid() and exists (select 1 from public.posts p where p.id = post_id)
);
create policy "comments delete" on public.post_comments for delete to authenticated using (
  user_id = auth.uid() or exists (select 1 from public.posts p where p.id = post_id and p.user_id = auth.uid())
);

-- Báo cáo: chỉ gửi và xem báo cáo của mình (xử lý trong Supabase Dashboard)
create policy "reports insert" on public.reports for insert to authenticated with check (reporter_id = auth.uid());
create policy "reports read own" on public.reports for select to authenticated using (reporter_id = auth.uid());

-- Thử thách
create policy "challenges read" on public.challenges for select to authenticated using (group_id is null or public.can_see_group(group_id));
create policy "challenges insert" on public.challenges for insert to authenticated with check (
  created_by = auth.uid() and (group_id is null or public.is_group_member(group_id))
);
create policy "challenges delete" on public.challenges for delete to authenticated using (created_by = auth.uid());

create policy "cm read" on public.challenge_members for select to authenticated using (
  exists (select 1 from public.challenges c where c.id = challenge_id)
);
create policy "cm join" on public.challenge_members for insert to authenticated with check (
  user_id = auth.uid() and exists (select 1 from public.challenges c where c.id = challenge_id)
);
create policy "cm leave" on public.challenge_members for delete to authenticated using (user_id = auth.uid());

-- Phòng học
create policy "rooms read" on public.study_rooms for select to authenticated using (is_public or owner_id = auth.uid() or public.is_room_member(id));
create policy "rooms insert" on public.study_rooms for insert to authenticated with check (owner_id = auth.uid());
create policy "rooms update" on public.study_rooms for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "rooms delete" on public.study_rooms for delete to authenticated using (owner_id = auth.uid());

create policy "rm read" on public.room_members for select to authenticated using (
  public.is_room_member(room_id) or exists (select 1 from public.study_rooms r where r.id = room_id and r.is_public)
);
create policy "rm join public" on public.room_members for insert to authenticated with check (
  user_id = auth.uid() and exists (select 1 from public.study_rooms r where r.id = room_id and r.is_public)
);
create policy "rm update own" on public.room_members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "rm leave" on public.room_members for delete to authenticated using (
  user_id = auth.uid() or exists (select 1 from public.study_rooms r where r.id = room_id and r.owner_id = auth.uid())
);

-- ---------- Quyền truy cập bảng & hàm (bắt buộc với project Supabase mới) ----------
do $$
declare t text;
begin
  foreach t in array array['public_profiles', 'profile_details', 'follows', 'blocks', 'study_groups', 'group_members',
                            'posts', 'post_likes', 'post_saves', 'post_comments', 'challenges',
                            'challenge_members', 'study_rooms', 'room_members'] loop
    execute format('revoke all on table public.%I from anon', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
  end loop;
end $$;
revoke all on table public.reports from anon;
grant select, insert on table public.reports to authenticated;
-- Mã mời không đọc trực tiếp được (chỉ qua my_invite_code cho thành viên): cấp quyền đọc theo từng cột
revoke select on table public.study_groups from authenticated;
grant select (id, name, description, subject, owner_id, is_public, created_at) on public.study_groups to authenticated;
revoke select on table public.study_rooms from authenticated;
grant select (id, name, description, owner_id, is_public, focus_minutes, break_minutes, goal_text, goal_minutes,
  anyone_controls, max_members, timer_phase, timer_ends_at, timer_paused_ms, timer_round, created_at, last_active_at)
  on public.study_rooms to authenticated;

create or replace function public.my_invite_code(kind text, target uuid)
returns text language sql stable security definer set search_path = public as $$
  select case
    when kind = 'group' then (select invite_code from public.study_groups where id = target and (owner_id = auth.uid() or public.is_group_member(id)))
    when kind = 'room' then (select invite_code from public.study_rooms where id = target and (owner_id = auth.uid() or public.is_room_member(id)))
  end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'is_blocked_between(uuid, uuid)', 'is_group_member(uuid)', 'can_see_group(uuid)', 'join_group_by_code(text)',
    'is_room_member(uuid)', 'join_room_by_code(text)', 'room_timer(uuid, text, int)', 'room_stats(uuid, date)',
    'leaderboard(date)', 'challenge_board(uuid)', 'my_invite_code(text, uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ---------- Ảnh cộng đồng (bài viết, ảnh bìa) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('community', 'community', true, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "community own read" on storage.objects;
drop policy if exists "community own insert" on storage.objects;
drop policy if exists "community own delete" on storage.objects;
create policy "community own read" on storage.objects for select to authenticated
  using (bucket_id = 'community' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "community own insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'community' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "community own delete" on storage.objects for delete to authenticated
  using (bucket_id = 'community' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- Realtime cho phòng học ----------
do $$
declare t text;
begin
  foreach t in array array['study_rooms', 'room_members'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
