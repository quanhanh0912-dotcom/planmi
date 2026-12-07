-- Planmi · 0005 · Cấp quyền truy cập bảng cho Data API
-- Sửa lỗi "permission denied for table ...": các project Supabase mới không còn tự cấp quyền
-- cho vai trò anon/authenticated trên bảng tạo bằng SQL. Quyền ở đây chỉ mở "cửa" bảng;
-- mỗi người vẫn chỉ đọc/ghi được dữ liệu của chính mình nhờ Row Level Security (RLS) đã bật.
-- Chạy lại nhiều lần vẫn an toàn; bảng nào chưa tạo (chưa chạy 0002/0003) sẽ được bỏ qua.

grant usage on schema public to anon, authenticated;

do $$
declare
  t text;
begin
  -- Bảng dữ liệu cá nhân: chỉ người đã đăng nhập, RLS giới hạn theo user_id
  foreach t in array array[
    'profiles', 'goals', 'tasks', 'calendar_events', 'day_notes', 'plan_reviews', 'focus_sessions',
    'habits', 'habit_logs', 'notes', 'library_items',
    'purchases', 'garden_spots', 'user_prefs'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
      execute format('revoke all on table public.%I from anon', t);
    end if;
  end loop;

  -- Danh mục cửa hàng: ai cũng xem được, không ai ghi qua API
  if to_regclass('public.shop_catalog') is not null then
    grant select on table public.shop_catalog to anon, authenticated;
  end if;
end $$;

-- Sequence (nếu có) cho cột tự tăng
grant usage, select on all sequences in schema public to authenticated;
