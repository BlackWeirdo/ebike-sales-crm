-- ============================================================
-- 01 — PROFILES (chạy đầu tiên, gắn với auth.users)
-- RLS đầy đủ sẽ mở rộng ở 02_03_rls.sql
-- ============================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null check (role in ('master','staff')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Đọc profile của chính mình (mở rộng cho master ở 02_03)
drop policy if exists "own profile read" on public.profiles;
create policy "own profile read" on public.profiles
  for select to authenticated using (id = auth.uid());

-- Hàm lấy role hiện tại — SECURITY DEFINER (đọc profiles, tránh đệ quy RLS).
-- Định nghĩa SỚM vì view (02_02) và RLS (02_03) đều dùng.
create or replace function public.current_role_name()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid();
$$;
grant execute on function public.current_role_name to authenticated;

-- ============================================================
-- SAU KHI CHẠY: tạo 1 user master qua Dashboard (Auth → Add user),
-- rồi chèn profile tương ứng (thay <UUID> + email):
--
--   insert into public.profiles (id, full_name, role)
--   values ('<UUID-tu-dashboard>', 'Chủ cửa hàng', 'master');
-- ============================================================
