-- =====================================================================
-- Planmi – Phase 3: Xu & Cửa hàng, Khu vườn, Thành tựu
-- Chạy SAU 0001 và 0002 trong Supabase Dashboard → SQL Editor.
-- Chạy lại nhiều lần vẫn an toàn.
-- =====================================================================

-- ---------- Danh mục cửa hàng (nguồn giá chuẩn để chống sửa giá) ----------
create table if not exists public.shop_catalog (
  id text primary key,
  price int not null check (price >= 0),
  stackable boolean not null default false,
  season_from int check (season_from between 1 and 12),
  season_to int check (season_to between 1 and 12)
);

insert into public.shop_catalog (id, price, stackable, season_from, season_to) values
  ('seed:sunflower', 50, false, null, null),
  ('seed:tulip', 60, false, null, null),
  ('seed:lavender', 60, false, null, null),
  ('seed:maple', 80, false, null, null),
  ('seed:bamboo', 70, false, null, null),
  ('seed:sakura', 200, false, null, null),
  ('seed:snowpine', 250, false, 12, 2),
  ('seed:moontree', 300, false, null, null),
  ('decor:bench', 40, true, null, null),
  ('decor:lantern', 30, true, null, null),
  ('decor:pond', 80, true, null, null),
  ('decor:fence', 20, true, null, null),
  ('decor:rock', 10, true, null, null),
  ('decor:mushroom', 15, true, null, null),
  ('decor:birdhouse', 35, true, null, null),
  ('theme:summer', 100, false, null, null),
  ('theme:autumn', 150, false, null, null),
  ('theme:winter', 150, false, null, null),
  ('theme:night', 200, false, null, null),
  ('timer:ocean', 80, false, null, null),
  ('timer:sunset', 80, false, null, null),
  ('timer:lavender', 80, false, null, null),
  ('timer:gold', 120, false, null, null),
  ('site:ocean', 120, false, null, null),
  ('site:sunset', 120, false, null, null),
  ('site:lavender', 120, false, null, null),
  ('avatar:fox', 30, false, null, null),
  ('avatar:panda', 30, false, null, null),
  ('avatar:owl', 30, false, null, null),
  ('avatar:cat', 30, false, null, null),
  ('avatar:frog', 30, false, null, null),
  ('avatar:bunny', 30, false, null, null),
  ('frame:leaf', 60, false, null, null),
  ('frame:gold', 100, false, null, null),
  ('frame:rainbow', 150, false, null, null)
on conflict (id) do update set price = excluded.price, stackable = excluded.stackable,
  season_from = excluded.season_from, season_to = excluded.season_to;

alter table public.shop_catalog enable row level security;
drop policy if exists "catalog readable" on public.shop_catalog;
create policy "catalog readable" on public.shop_catalog for select using (true);

-- ---------- Giao dịch mua (lịch sử tiêu xu) ----------
create table if not exists public.purchases (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id text not null references public.shop_catalog (id),
  price int not null check (price >= 0),
  created_at timestamptz not null default now()
);
create index if not exists purchases_user on public.purchases (user_id);

-- Kiểm tra khi mua: đúng giá, đúng mùa, không mua trùng, và không tiêu quá số xu có thể kiếm được.
-- Xu kiếm được tính từ phiên tập trung (đã được kiểm tra bởi trigger của focus_sessions)
-- cộng giới hạn trên của thưởng mục tiêu, streak và thành tựu.
create or replace function public.validate_purchase()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  cat public.shop_catalog;
  m int := extract(month from now() at time zone 'Asia/Ho_Chi_Minh');
  focus_coins bigint;
  goal_bound bigint;
  streak_bound bigint;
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
  select coalesce(sum(price), 0) into spent from public.purchases where user_id = new.user_id;

  if spent + new.price > focus_coins + goal_bound + streak_bound + 950 then
    raise exception 'Không đủ xu';
  end if;
  new.created_at := now();
  return new;
end;
$$;

drop trigger if exists purchases_validate on public.purchases;
create trigger purchases_validate before insert on public.purchases
  for each row execute function public.validate_purchase();

alter table public.purchases enable row level security;
drop policy if exists "own purchases select" on public.purchases;
drop policy if exists "own purchases insert" on public.purchases;
create policy "own purchases select" on public.purchases for select using (user_id = auth.uid());
create policy "own purchases insert" on public.purchases for insert with check (user_id = auth.uid());
-- Không cho sửa / xóa giao dịch (tránh hoàn xu gian lận)

-- ---------- Vị trí cây & vật trang trí trong khu vườn ----------
create table if not exists public.garden_spots (
  id text not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  x real not null check (x between 0 and 100),
  y real not null check (y between 0 and 100),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- ---------- Tùy chọn trang bị (chủ đề vườn, đồng hồ, giao diện, avatar) ----------
create table if not exists public.user_prefs (
  id text not null check (id in ('gardenTheme', 'timerSkin', 'siteTheme', 'avatar', 'avatarFrame')),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  value text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- Chỉ được trang bị vật phẩm đã mua (hoặc mặc định)
create or replace function public.validate_pref()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.value in ('', 'classic', 'spring') then return new; end if;
  if not exists (select 1 from public.purchases where user_id = new.user_id and item_id = new.value) then
    raise exception 'Bạn chưa sở hữu vật phẩm này';
  end if;
  return new;
end;
$$;
drop trigger if exists user_prefs_validate on public.user_prefs;
create trigger user_prefs_validate before insert or update on public.user_prefs
  for each row execute function public.validate_pref();

do $$
declare t text;
begin
  foreach t in array array['garden_spots', 'user_prefs'] loop
    execute format('drop trigger if exists touch_%1$s on public.%1$s', t);
    execute format('create trigger touch_%1$s before update on public.%1$s for each row execute function public.touch_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
  foreach t in array array['garden_spots', 'user_prefs', 'purchases'] loop
    execute format('alter table public.%I replica identity full', t);
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
