-- ============================================================
-- 02_04 — RPC (ghi DỮ LIỆU chỉ qua đây). Atomic.
-- security definer + set search_path=public + FOR UPDATE (chống race/âm kho).
-- Mã đơn/phiếu TỰ SINH trong RPC (client không truyền).
-- ============================================================

create sequence if not exists public.order_no_seq;
create sequence if not exists public.receipt_no_seq;

-- ---------- NHẬP HÀNG: +kho, cập nhật avg_cost (bình quân gia quyền) ----------
create or replace function public.post_goods_receipt(
  p_receipt_date date,
  p_note text,
  p_items jsonb            -- [{product_id, qty, cost_price}]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_receipt_id uuid; v_no text; v_item jsonb;
  v_pid uuid; v_qty int; v_cost numeric; v_sq int; v_ac numeric;
begin
  if public.current_role_name() <> 'master' then
    raise exception 'forbidden: master only';
  end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'receipt must have at least one item';
  end if;

  v_no := 'PN-'||to_char(coalesce(p_receipt_date,current_date),'YYYYMMDD')||'-'||lpad(nextval('receipt_no_seq')::text,6,'0');
  insert into goods_receipts(receipt_no, receipt_date, note)
    values (v_no, coalesce(p_receipt_date,current_date), p_note)
    returning id into v_receipt_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_pid  := (v_item->>'product_id')::uuid;
    v_qty  := (v_item->>'qty')::int;
    v_cost := (v_item->>'cost_price')::numeric;
    if v_qty <= 0 then raise exception 'qty must be > 0'; end if;
    if v_cost < 0 then raise exception 'cost_price must be >= 0'; end if;

    insert into goods_receipt_items(receipt_id, product_id, qty, cost_price)
      values (v_receipt_id, v_pid, v_qty, v_cost);

    select stock_qty, avg_cost into v_sq, v_ac from products where id = v_pid for update;
    if v_sq is null then raise exception 'product % not found', v_pid; end if;

    update products set
      avg_cost = case when v_sq + v_qty = 0 then 0
                      else round((v_sq*v_ac + v_qty*v_cost)/(v_sq+v_qty), 2) end,
      stock_qty = v_sq + v_qty
    where id = v_pid;
  end loop;

  return v_receipt_id;
end; $$;

-- ---------- BÁN HÀNG: −kho, snapshot cost_at_sale, chặn âm + chặn staff bán buôn ----------
create or replace function public.post_sale_order(
  p_order_date date,
  p_customer_id uuid,
  p_note text,
  p_items jsonb            -- [{product_id, qty, unit_price, discount}]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_order_id uuid; v_no text; v_item jsonb;
  v_pid uuid; v_qty int; v_price numeric; v_disc numeric; v_sq int; v_ac numeric;
  v_role text; v_ctype text;
begin
  v_role := public.current_role_name();
  if v_role is null then raise exception 'unauthenticated'; end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'order must have at least one item';
  end if;

  select type into v_ctype from customers where id = p_customer_id;
  if v_ctype is null then raise exception 'customer not found'; end if;
  if v_role = 'staff' and v_ctype = 'wholesale' then
    raise exception 'staff cannot create wholesale order';
  end if;

  v_no := 'DH-'||to_char(coalesce(p_order_date,current_date),'YYYYMMDD')||'-'||lpad(nextval('order_no_seq')::text,6,'0');
  insert into orders(order_no, order_date, customer_id, seller_id, note, status)
    values (v_no, coalesce(p_order_date,current_date), p_customer_id, auth.uid(), p_note, 'posted')
    returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_pid   := (v_item->>'product_id')::uuid;
    v_qty   := (v_item->>'qty')::int;
    v_price := (v_item->>'unit_price')::numeric;
    v_disc  := coalesce((v_item->>'discount')::numeric, 0);
    if v_qty <= 0 then raise exception 'qty must be > 0'; end if;

    select stock_qty, avg_cost into v_sq, v_ac from products where id = v_pid for update;
    if v_sq is null then raise exception 'product % not found', v_pid; end if;
    if v_sq < v_qty then raise exception 'insufficient stock for product %', v_pid; end if;

    insert into order_items(order_id, product_id, qty, unit_price, discount, cost_at_sale)
      values (v_order_id, v_pid, v_qty, v_price, v_disc, v_ac);   -- line_total tự tính

    update products set stock_qty = v_sq - v_qty where id = v_pid;
  end loop;

  return v_order_id;
end; $$;

-- ---------- HỦY ĐƠN (master): hoàn kho + tính lại avg_cost; CHẶN nếu có thanh toán ----------
create or replace function public.void_sale_order(p_order_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare v_role text; v_status text; v_item record; v_sq int; v_ac numeric; v_pay_cnt int;
begin
  v_role := public.current_role_name();
  if v_role <> 'master' then raise exception 'forbidden: master only'; end if;

  select status into v_status from orders where id = p_order_id for update;
  if v_status is null then raise exception 'order not found'; end if;
  if v_status = 'void' then raise exception 'order already void'; end if;

  select count(*) into v_pay_cnt from payments where order_id = p_order_id;
  if v_pay_cnt > 0 then
    raise exception 'cannot void: order has % linked payment(s). Remove/refund payment first.', v_pay_cnt;
  end if;

  for v_item in select product_id, qty, cost_at_sale from order_items where order_id = p_order_id loop
    select stock_qty, avg_cost into v_sq, v_ac from products where id = v_item.product_id for update;
    update products set
      avg_cost = case when v_sq + v_item.qty = 0 then 0
                      else round((v_sq*v_ac + v_item.qty*v_item.cost_at_sale)/(v_sq+v_item.qty), 2) end,
      stock_qty = v_sq + v_item.qty
    where id = v_item.product_id;
  end loop;

  update orders set status = 'void' where id = p_order_id;
end; $$;

grant execute on function public.post_goods_receipt to authenticated;
grant execute on function public.post_sale_order     to authenticated;
grant execute on function public.void_sale_order     to authenticated;
