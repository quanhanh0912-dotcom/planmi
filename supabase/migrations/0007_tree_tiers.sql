-- Planmi · 0007 · Cây theo thời lượng phiên
-- Phiên hoàn thành từ 5 phút trở lên đã được trồng cây (trước đây là 10 phút).
-- Xu vẫn tính 1 xu / 10 phút và chỉ cho phiên từ 10 phút. Chạy lại nhiều lần vẫn an toàn.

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
  else
    new.coins_earned := 0;
  end if;
  if new.completed and new.focus_seconds >= 300 then
    new.planted_species := coalesce(new.planted_species, new.seed);
  else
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
