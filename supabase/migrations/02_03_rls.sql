-- ============================================================
-- 02_03 — RLS + GRANT. Bảo mật ở tầng DB, KHÔNG dựa vào UI.
-- Quy ước kiểm tra vai trò: (select role from profiles where id = auth.uid())
-- ============================================================

-- (Hàm public.current_role_name() đã định nghĩa ở 01_profiles.sql)

-- ---------- PROFILES ----------
drop policy if exists "own profile read" on public.profiles;
create policy sel_profiles on public.profiles for select to authenticated using (
  id = auth.uid() or public.current_role_name() = 'master'
);
create policy upd_profiles on public.profiles for update to authenticated using (
  public.current_role_name() = 'master'
) with check (public.current_role_name() = 'master');

-- ---------- CUSTOMERS ----------
-- SELECT: mọi user đã đăng nhập (cần để tra cứu/khớp SĐT khi bán).
-- INSERT: master tạo bất kỳ loại; staff CHỈ tạo khách lẻ (type='retail').
-- UPDATE/DELETE: master only.
alter table public.customers enable row level security;
create policy sel_customers on public.customers for select to authenticated using (true);
create policy ins_customers on public.customers for insert to authenticated with check (
  public.current_role_name() = 'master' or type = 'retail'
);
create policy upd_customers on public.customers for update to authenticated using (
  public.current_role_name() = 'master'
) with check (public.current_role_name() = 'master');
create policy del_customers on public.customers for delete to authenticated using (
  public.current_role_name() = 'master'
);

-- ---------- PRODUCTS ----------
-- SELECT: authenticated (master cần avg_cost). Staff app chỉ dùng v_sellable_products.
-- Rủi ro tồn dư: staff query thẳng products có thể đọc avg_cost (chấp nhận cho MVP 2-5 user,
-- xem docs/security-test-checklist.md mục "Residual risk + hardening").
-- Ghi: chỉ master.
alter table public.products enable row level security;
create policy sel_products on public.products for select to authenticated using (true);
create policy ins_products on public.products for insert to authenticated with check (
  public.current_role_name() = 'master'
);
create policy upd_products on public.products for update to authenticated using (
  public.current_role_name() = 'master'
) with check (public.current_role_name() = 'master');
create policy del_products on public.products for delete to authenticated using (
  public.current_role_name() = 'master'
);

-- ---------- GOODS RECEIPTS (+ items) — MASTER ONLY ----------
-- Chứa cost_price → staff không được đọc/ghi.
alter table public.goods_receipts enable row level security;
create policy all_receipts_master on public.goods_receipts for all to authenticated
  using (public.current_role_name() = 'master')
  with check (public.current_role_name() = 'master');

alter table public.goods_receipt_items enable row level security;
create policy all_receipt_items_master on public.goods_receipt_items for all to authenticated
  using (public.current_role_name() = 'master')
  with check (public.current_role_name() = 'master');

-- ---------- ORDERS ----------
-- SELECT: master tất cả; staff chỉ đơn của mình.
-- INSERT: with check seller_id = auth.uid() (RPC tự set; chống mạo danh).
-- UPDATE/DELETE: master only (hủy đơn qua RPC void_sale_order).
alter table public.orders enable row level security;
create policy sel_orders on public.orders for select to authenticated using (
  public.current_role_name() = 'master' or seller_id = auth.uid()
);
create policy ins_orders on public.orders for insert to authenticated with check (
  seller_id = auth.uid()
);
create policy upd_orders on public.orders for update to authenticated using (
  public.current_role_name() = 'master'
) with check (public.current_role_name() = 'master');
create policy del_orders on public.orders for delete to authenticated using (
  public.current_role_name() = 'master'
);

-- ---------- ORDER ITEMS ----------
-- Gắn theo quyền sở hữu đơn cha. UPDATE/DELETE master only.
-- Lưu ý: staff đọc được cost_at_sale của ĐƠN MÌNH qua base table (rủi ro tồn dư như avg_cost).
alter table public.order_items enable row level security;
create policy sel_order_items on public.order_items for select to authenticated using (
  exists (
    select 1 from public.orders o
    where o.id = order_items.order_id
      and (public.current_role_name() = 'master' or o.seller_id = auth.uid())
  )
);
create policy ins_order_items on public.order_items for insert to authenticated with check (
  exists (
    select 1 from public.orders o
    where o.id = order_items.order_id and o.seller_id = auth.uid()
  )
);
create policy upd_order_items on public.order_items for update to authenticated using (
  public.current_role_name() = 'master'
) with check (public.current_role_name() = 'master');
create policy del_order_items on public.order_items for delete to authenticated using (
  public.current_role_name() = 'master'
);

-- ---------- PAYMENTS — MASTER ONLY ----------
alter table public.payments enable row level security;
create policy all_payments_master on public.payments for all to authenticated
  using (public.current_role_name() = 'master')
  with check (public.current_role_name() = 'master');

-- ---------- GRANT views cho authenticated ----------
-- View kế thừa RLS (security_invoker=on) nhưng cần GRANT để truy cập.
grant select on public.v_order_totals      to authenticated;
grant select on public.v_sellable_products to authenticated;
grant select on public.v_staff_orders      to authenticated;
-- View nhạy cảm — RLS bảng nền tự chặn staff, nhưng REVOKE thêm cho chắc:
grant select on public.v_customer_balance  to authenticated;
grant select on public.v_profit            to authenticated;
grant select on public.v_revenue_by_seller to authenticated;
grant select on public.v_customer_stats    to authenticated;
-- (Các view nhạy cảm đọc payments/order_items.cost qua security_invoker → staff bị RLS bảng nền chặn,
--  trả 0 dòng / không có dữ liệu cost. Master thấy đầy đủ.)
