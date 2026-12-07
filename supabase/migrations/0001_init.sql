-- =====================================================================
-- Planmi – Phase 1 schema (Supabase / PostgreSQL)
-- Chạy trong Supabase Dashboard → SQL Editor, hoặc `supabase db push`.
-- Mọi bảng đều bật Row Level Security: mỗi người chỉ thấy dữ liệu của mình.
-- =====================================================================

-- ---------- Hồ sơ & cài đặt ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  daily_goal_minutes int not null default 120 check (daily_goal_minutes between 0 and 1440),
  timezone text not null default 'Asia/Ho_Chi_Minh',
  theme text not null default 'system' check (theme in ('light', 'dark', 'system')),
  pomodoro jsonb not null default '{"focusMinutes":25,"shortBreakMinutes":5,"longBreakMinutes":15,"sessionsBeforeLongBreak":4,"autoStartNext":true}',
  countdown_minutes int not null default 45,
  sound_enabled boolean not null default true,
  ambient_volume real not null default 0.5,
  quick_note text not null default '',
  subjects text[] not null default '{}',
  week_starts_on int not null default 1 check (week_starts_on in (0, 1)),
  updated_at timestamptz not null default now()
);

-- Tự tạo hồ sơ khi người dùng đăng ký
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Mục tiêu đa cấp ----------
create table if not exists public.goals (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  description text not null default '',
  level text not null check (level in ('year', 'quarter', 'month', 'week', 'day')),
  period_start date not null,
  parent_id uuid references public.goals (id) on delete set null,
  due_date date,
  color text not null default '#789B85',
  done boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists goals_user_period on public.goals (user_id, level, period_start);

-- ---------- Nhiệm vụ ----------
create table if not exists public.tasks (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 500),
  notes text not null default '',
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done')),
  priority text not null default 'medium' check (priority in ('high', 'medium', 'low')),
  start_date date,
  due_date date,
  labels text[] not null default '{}',
  color text not null default '#789B85',
  subtasks jsonb not null default '[]',
  attachments jsonb not null default '[]',
  goal_id uuid references public.goals (id) on delete set null,
  recurrence text not null default 'none' check (recurrence in ('none', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly')),
  estimate_minutes int check (estimate_minutes >= 0),
  manual_minutes int not null default 0 check (manual_minutes >= 0),
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  sort_order bigint not null default 0,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists tasks_user_due on public.tasks (user_id, due_date);
create index if not exists tasks_goal on public.tasks (goal_id);

-- ---------- Lịch ----------
create table if not exists public.calendar_events (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  type text not null default 'event' check (type in ('event', 'class', 'exam', 'deadline', 'other')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  all_day boolean not null default false,
  color text not null default '#5B86A8',
  notes text not null default '',
  recurrence text not null default 'none' check (recurrence in ('none', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly')),
  recurrence_until date,
  reminder_minutes int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at >= starts_at)
);
create index if not exists events_user_start on public.calendar_events (user_id, starts_at);

create table if not exists public.day_notes (
  id text not null, -- = date (yyyy-MM-dd)
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  text text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.plan_reviews (
  id text not null, -- = level:periodStart
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  level text not null,
  period_start date not null,
  text text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- ---------- Phiên tập trung (bất biến, chống gian lận) ----------
create table if not exists public.focus_sessions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mode text not null check (mode in ('pomodoro', 'countdown', 'stopwatch')),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  focus_seconds int not null check (focus_seconds between 0 and 14400),
  planned_seconds int,
  completed boolean not null default false,
  task_id uuid references public.tasks (id) on delete set null,
  subject text not null default '',
  seed text not null default 'oak',
  planted_species text,
  coins_earned int not null default 0,
  local_date date not null,
  created_at timestamptz not null default now()
);
create index if not exists focus_user_date on public.focus_sessions (user_id, local_date);

-- Máy chủ tự tính lại xu & cây, không tin số liệu từ trình duyệt
create or replace function public.validate_focus_session()
returns trigger language plpgsql as $$
declare
  wall int := greatest(0, extract(epoch from (new.ended_at - new.started_at))::int);
begin
  if new.ended_at > now() + interval '2 minutes' then
    raise exception 'Phiên tập trung không hợp lệ (thời gian ở tương lai)';
  end if;
  -- thời gian tập trung không thể dài hơn thời gian thực đã trôi qua
  new.focus_seconds := least(new.focus_seconds, wall + 5, 14400);
  if new.completed and new.focus_seconds >= 600 then
    new.coins_earned := floor(new.focus_seconds / 600.0);
    new.planted_species := coalesce(new.planted_species, new.seed);
  else
    new.coins_earned := 0;
    new.planted_species := null;
  end if;
  -- chặn các phiên chồng lấn thời gian (mở nhiều tab để nhân đôi thời gian)
  if exists (
    select 1 from public.focus_sessions s
    where s.user_id = new.user_id and s.id <> new.id
      and tstzrange(s.started_at, s.ended_at) && tstzrange(new.started_at + interval '30 seconds', new.ended_at - interval '30 seconds')
  ) then
    raise exception 'Phiên tập trung trùng thời gian với một phiên khác';
  end if;
  return new;
end;
$$;

drop trigger if exists focus_sessions_validate on public.focus_sessions;
create trigger focus_sessions_validate before insert on public.focus_sessions
  for each row execute function public.validate_focus_session();

-- ---------- Tự cập nhật updated_at ----------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['profiles', 'goals', 'tasks', 'calendar_events', 'day_notes', 'plan_reviews'] loop
    execute format('drop trigger if exists touch_%1$s on public.%1$s', t);
    execute format('create trigger touch_%1$s before update on public.%1$s for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- ---------- Row Level Security ----------
alter table public.profiles enable row level security;
alter table public.goals enable row level security;
alter table public.tasks enable row level security;
alter table public.calendar_events enable row level security;
alter table public.day_notes enable row level security;
alter table public.plan_reviews enable row level security;
alter table public.focus_sessions enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for all
  using (id = auth.uid()) with check (id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['goals', 'tasks', 'calendar_events', 'day_notes', 'plan_reviews'] loop
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- Phiên tập trung: chỉ được thêm, xem và xóa (không sửa)
drop policy if exists "own sessions select" on public.focus_sessions;
drop policy if exists "own sessions insert" on public.focus_sessions;
drop policy if exists "own sessions delete" on public.focus_sessions;
create policy "own sessions select" on public.focus_sessions for select using (user_id = auth.uid());
create policy "own sessions insert" on public.focus_sessions for insert with check (user_id = auth.uid());
create policy "own sessions delete" on public.focus_sessions for delete using (user_id = auth.uid());

-- ---------- Xóa tài khoản ----------
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from auth.users where id = auth.uid();
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------- Realtime (đồng bộ giữa các thiết bị) ----------
do $$
declare t text;
begin
  foreach t in array array['profiles', 'goals', 'tasks', 'calendar_events', 'day_notes', 'plan_reviews', 'focus_sessions'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- Cần để sự kiện DELETE của realtime mang đủ user_id cho bộ lọc
alter table public.goals replica identity full;
alter table public.tasks replica identity full;
alter table public.calendar_events replica identity full;
alter table public.day_notes replica identity full;
alter table public.plan_reviews replica identity full;
alter table public.focus_sessions replica identity full;
