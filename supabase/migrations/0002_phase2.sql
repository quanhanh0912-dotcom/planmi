-- =====================================================================
-- Planmi – Phase 2: Thói quen, Ghi chú, Tài liệu (+ Storage)
-- Chạy SAU 0001_init.sql trong Supabase Dashboard → SQL Editor.
-- Chạy lại nhiều lần vẫn an toàn.
-- =====================================================================

-- ---------- Thói quen ----------
create table if not exists public.habits (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '',
  icon text not null default '🌱',
  color text not null default '#2F9E5B',
  frequency text not null default 'daily' check (frequency in ('daily', 'days', 'weekly')),
  days_of_week int[] not null default '{1,2,3,4,5}',
  times_per_week int not null default 3 check (times_per_week between 1 and 7),
  target real not null default 1 check (target > 0),
  unit text not null default '',
  reminder_time text check (reminder_time is null or reminder_time ~ '^\d{2}:\d{2}$'),
  start_date date not null default current_date,
  archived boolean not null default false,
  sort_order bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists habits_user on public.habits (user_id);

-- Mỗi thói quen có tối đa một bản ghi mỗi ngày: id = '<habit_id>:<yyyy-mm-dd>'
create table if not exists public.habit_logs (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id uuid not null references public.habits (id) on delete cascade,
  date date not null,
  value real not null default 0 check (value >= 0 and value <= 100000),
  note text not null default '',
  updated_at timestamptz not null default now(),
  unique (habit_id, date),
  check (id = habit_id::text || ':' || to_char(date, 'YYYY-MM-DD'))
);
create index if not exists habit_logs_user_date on public.habit_logs (user_id, date);

-- ---------- Ghi chú ----------
create table if not exists public.notes (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null default '',
  content text not null default '' check (char_length(content) <= 2000000),
  plain_text text not null default '',
  folder text not null default '',
  labels text[] not null default '{}',
  pinned boolean not null default false,
  color text not null default '',
  goal_id uuid references public.goals (id) on delete set null,
  document_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists notes_user on public.notes (user_id, updated_at desc);

-- ---------- Thư viện tài liệu ----------
create table if not exists public.library_items (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  kind text not null check (kind in ('file', 'link')),
  url text not null default '',
  storage_path text,
  file_name text not null default '',
  mime_type text not null default '',
  size bigint not null default 0,
  folder text not null default '',
  labels text[] not null default '{}',
  favorite boolean not null default false,
  notes text not null default '',
  task_id uuid references public.tasks (id) on delete set null,
  last_opened_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- File của tài khoản phải nằm trong thư mục riêng của chính người đó
  check (storage_path is null or storage_path like (user_id::text || '/%'))
);
create index if not exists library_user on public.library_items (user_id);

alter table public.notes drop constraint if exists notes_document_fk;
alter table public.notes add constraint notes_document_fk
  foreign key (document_id) references public.library_items (id) on delete set null;

-- ---------- updated_at, RLS, Realtime ----------
do $$
declare t text;
begin
  foreach t in array array['habits', 'habit_logs', 'notes', 'library_items'] loop
    execute format('drop trigger if exists touch_%1$s on public.%1$s', t);
    execute format('create trigger touch_%1$s before update on public.%1$s for each row execute function public.touch_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('alter table public.%I replica identity full', t);
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- ---------- Storage: bucket riêng tư cho tài liệu ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('library', 'library', false, 26214400) -- 25 MB / file
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

drop policy if exists "library own read" on storage.objects;
drop policy if exists "library own insert" on storage.objects;
drop policy if exists "library own update" on storage.objects;
drop policy if exists "library own delete" on storage.objects;
create policy "library own read" on storage.objects for select to authenticated
  using (bucket_id = 'library' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "library own insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'library' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "library own update" on storage.objects for update to authenticated
  using (bucket_id = 'library' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "library own delete" on storage.objects for delete to authenticated
  using (bucket_id = 'library' and (storage.foldername(name))[1] = auth.uid()::text);
