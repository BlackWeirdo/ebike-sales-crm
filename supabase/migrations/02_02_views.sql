-- ============================================================
-- 02_02 — VIEWS. MỌI view PHẢI có security_invoker = on
-- (nếu quên → staff thấy hết. Đây là lỗi nguy hiểm nhất.)
-- View dùng để ẨN CỘT nhạy cảm (avg_cost / cost_at_sale / profit / balance).
-- ============================================================

-- Tổng tiền theo đơn (chỉ đơn 'posted') --------------------
create or replace view public.v_order_totals as
  select o.id as order_id, o.order_no, o.order_date, o.customer_id, o.seller_id, o.status,
         coalesce(sum(oi.line_total),0) as order_total
  from public.orders o
  left join public.order_items oi on oi.order_id = o.id
  where o.status = 'posted'
  group by o.id;
alter view public.v_order_totals set (security_invoker = on);

-- Công nợ theo khách = Σ tiền hàng − Σ thanh toán (CHỈ master) --
-- Lọc vai trò NGAY trong view → staff query trực tiếp nhận 0 dòng.
create or replace view public.v_customer_balance as
  select c.id as customer_id, c.name, c.type,
         coalesce((select sum(t.order_total) from public.v_order_totals t where t.customer_id=c.id),0)
         - coalesce((select sum(p.amount) from public.payments p where p.customer_id=c.id),0)
         as balance
  from public.customers c
  where public.current_role_name() = 'master';
alter view public.v_customer_balance set (security_invoker = on);

-- Sản phẩm bán được (KHÔNG có avg_cost) — picker bán hàng ---
create or replace view public.v_sellable_products as
  select id, code, name, list_price, stock_qty, min_stock,
         (stock_qty <= min_stock) as is_low_stock
  from public.products
  where active and stock_qty > 0;
alter view public.v_sellable_products set (security_invoker = on);

-- Đơn của staff (KHÔNG có cost/profit) ----------------------
create or replace view public.v_staff_orders as
  select o.id, o.order_no, o.order_date, o.customer_id, o.seller_id, o.status,
         t.order_total
  from public.orders o
  join public.v_order_totals t on t.order_id = o.id;
alter view public.v_staff_orders set (security_invoker = on);

-- Lợi nhuận theo dòng đơn (CHỈ master) ----------------------
create or replace view public.v_profit as
  select oi.order_id, oi.product_id, oi.qty, oi.line_total,
         (oi.line_total - oi.qty*oi.cost_at_sale) as profit
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  where o.status = 'posted' and public.current_role_name() = 'master';
alter view public.v_profit set (security_invoker = on);

-- Doanh thu theo nhân viên (chỉ đơn BÁN LẺ, theo tháng) -----
create or replace view public.v_revenue_by_seller as
  select o.seller_id, date_trunc('month', o.order_date) as month,
         sum(t.order_total) as revenue
  from public.v_order_totals t
  join public.orders o on o.id = t.order_id
  join public.customers c on c.id = o.customer_id
  where c.type = 'retail'
    and (public.current_role_name() = 'master' or o.seller_id = auth.uid())
  group by o.seller_id, date_trunc('month', o.order_date);
alter view public.v_revenue_by_seller set (security_invoker = on);

-- Thống kê theo khách (master) ------------------------------
create or replace view public.v_customer_stats as
  select c.id as customer_id, c.name, c.type,
         count(distinct t.order_id) as order_count,
         coalesce(sum(t.order_total),0) as total_revenue,
         coalesce((select sum(pr.profit) from public.v_profit pr
                   join public.orders o2 on o2.id=pr.order_id where o2.customer_id=c.id),0) as total_profit,
         max(t.order_date) as last_purchase,
         (select balance from public.v_customer_balance b where b.customer_id=c.id) as balance
  from public.customers c
  left join public.v_order_totals t on t.customer_id=c.id
  where public.current_role_name() = 'master'
  group by c.id;
alter view public.v_customer_stats set (security_invoker = on);
