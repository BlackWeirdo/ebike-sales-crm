# Phase 02 — Database & Security core

## Context links

- Parent plan: [plan.md](./plan.md)
- Depends on: [phase-01-foundation.md](./phase-01-foundation.md) (Supabase project + `profiles` table + master user exist).
- Blocks: Phase 03, 04, 05 (everything reads through these views/RPC).
- Research: [researcher-01-supabase-security.md](./research/researcher-01-supabase-security.md) (RLS, security_invoker views, atomic RPC) — primary reference.
- Spec: `d:/CRM/docs/brainstorm-sales-crm.md` §3, §4 (8 tables, views, RBAC), §6 (risks).

## Overview

- **Date:** 2026-06-08
- **Description:** Build full 8-table schema (constraints, generated `line_total`, indexes), all VIEWS (`security_invoker=on`), RLS for every table, the 2 atomic RPC functions, seed script. Includes a SECURITY TEST checklist. This phase is pure SQL + verification; no UI.
- **Priority:** Critical (security foundation — most error-prone part per brainstorm §6)
- **Implementation status:** Not started
- **Review status:** Pending

## Key Insights

- **stock_qty + avg_cost + min_stock live ON `products`** — NOT a separate inventory table. Adapt research-01 §4 RPC (which used a separate `inventory` table) to lock/update `products`.
- Views bypass RLS unless `security_invoker = on` (Postgres 15+). Forgetting this = staff sees everything. Hardest-to-spot bug (brainstorm §6 "Cao"). (research-01 §3)
- Column hiding = via VIEW (drop sensitive cols), NOT RLS (row-only). Staff gets GRANT on safe views only; REVOKE on base tables. (research-01 §3)
- Atomic RPC: `SECURITY DEFINER` + `SET search_path = public` (prevent privilege escalation) + `FOR UPDATE` row lock (prevent oversell/cost race). CHECK `stock_qty >= 0` as backup. (research-01 §4)
- `line_total` = GENERATED column (DB computes, never hand-entered). `cost_at_sale` snapshotted by RPC at sale time. Profit computed in view only.
- Money = `numeric(14,2)` (VND has no decimals in practice but keep numeric; round line_total to 0 dp — see unresolved Q2 in plan.md).
- RLS role check: subquery `(select role from profiles where id = auth.uid())`. Index `profiles(id)` (PK already) — fine for 2-5 users.

## Requirements

**Functional**
- All 8 tables created with FKs, CHECKs, defaults, indexes.
- 8 views: `v_order_totals`, `v_customer_balance`, `v_profit`, `v_revenue_by_seller`, `v_customer_stats`, `v_staff_orders`, `v_sellable_products` (+ `v_order_totals` reused). All `security_invoker=on`.
- RLS policy set on every base table per role matrix (brainstorm §4).
- 2 sequences (`order_no_seq`, `receipt_no_seq`) for AUTO-generated doc numbers (`DH-`/`PN-YYYYMMDD-NNNNNN`).
- RPC `post_goods_receipt(...)`, `post_sale_order(...)`, `void_sale_order(...)` — atomic, no negative stock; void = master-only, restores stock + recomputes avg_cost, blocks if linked payments exist.
- Seed: sample products, customers (master/staff users already created via dashboard in Phase 01; add 1 sample staff).
- Security test checklist passes (staff cannot read cost/profit/debt/other orders via direct API).

**Non-functional**
- Idempotent migration scripts (use `create ... if not exists` / `drop ... if exists` guarded). Numbered SQL files for re-run order.

## Architecture

### Table map (8)
```
profiles(id,full_name,role,active,created_at)              -- Phase 01, RLS extended here
customers(id,name,type[retail|wholesale],phone,address,created_at)
products(id,code uniq,name,list_price,avg_cost,stock_qty,min_stock,active,created_at)
goods_receipts(id,receipt_no uniq,receipt_date,note,created_at)
goods_receipt_items(id,receipt_id fk cascade,product_id fk,qty,cost_price)
orders(id,order_no uniq,order_date,customer_id fk,seller_id fk profiles,status,note,created_at)
order_items(id,order_id fk cascade,product_id fk,qty,unit_price,discount,cost_at_sale,
            line_total GENERATED = round(qty*unit_price*(1-discount/100),0))
payments(id,customer_id fk,order_id fk NULLABLE,payment_date,amount,method,note,created_at)
```

### View → consumer
| View | security_invoker | Master | Staff | Used by |
|------|:---:|:---:|:---:|---|
| v_order_totals | on | ✅ | (via v_staff_orders) | order list/detail |
| v_customer_balance | on | ✅ | ❌ | công nợ (P04) |
| v_profit | on | ✅ | ❌ | reports (P2) |
| v_revenue_by_seller | on | ✅(all) staff(own) | own | reports (P2) |
| v_customer_stats | on | ✅ | ❌ | reports (P2) |
| v_staff_orders | on | ✅ | ✅(own) | staff order list (P05) — NO cost/profit cols |
| v_sellable_products | on | ✅ | ✅ | order create picker (P04/05) — NO avg_cost |

### Data flow (writes only via RPC)
```
Goods receipt UI → rpc post_goods_receipt → INSERT receipt+items, per item: lock product FOR UPDATE,
   avg_cost = (stock_qty*avg_cost + qty*cost_price)/(stock_qty+qty), stock_qty += qty
Order UI → rpc post_sale_order → check role/customer, INSERT order+items, per item: lock product FOR UPDATE,
   if stock_qty < qty → RAISE (abort tx), else cost_at_sale = avg_cost, stock_qty -= qty
```

## Related code files (to create)

- `d:/CRM/supabase/migrations/02_01_tables.sql` — 8 tables + indexes + generated col
- `d:/CRM/supabase/migrations/02_02_views.sql` — all views, `security_invoker=on`
- `d:/CRM/supabase/migrations/02_03_rls.sql` — RLS policies + GRANT/REVOKE
- `d:/CRM/supabase/migrations/02_04_rpc.sql` — `post_goods_receipt`, `post_sale_order`
- `d:/CRM/supabase/seed.sql` — sample products/customers + sample staff profile
- `d:/CRM/src/lib/types.ts` — extend with DB row types (or generate via `supabase gen types`)
- `d:/CRM/docs/security-test-checklist.md` — copy of checklist below (living doc)

> Run SQL via Supabase SQL editor (MVP) or `supabase db push` if CLI linked. Keep files in repo for history.

## Implementation Steps

1. **Tables** (`02_01_tables.sql`). Key snippets:
   ```sql
   create table public.products (
     id uuid primary key default gen_random_uuid(),
     code text not null unique,
     name text not null,
     list_price numeric(14,2) not null default 0,
     avg_cost   numeric(14,2) not null default 0,
     stock_qty  integer not null default 0 check (stock_qty >= 0),
     min_stock  integer not null default 0 check (min_stock >= 0),
     active boolean not null default true,
     created_at timestamptz not null default now()
   );
   create table public.orders (
     id uuid primary key default gen_random_uuid(),
     order_no text not null unique,
     order_date date not null default current_date,
     customer_id uuid not null references public.customers(id),
     seller_id   uuid not null references public.profiles(id),
     status text not null default 'posted' check (status in ('posted','void')),
     note text,
     created_at timestamptz not null default now()
   );
   create table public.order_items (
     id uuid primary key default gen_random_uuid(),
     order_id uuid not null references public.orders(id) on delete cascade,
     product_id uuid not null references public.products(id),
     qty integer not null check (qty > 0),
     unit_price numeric(14,2) not null check (unit_price >= 0),
     discount numeric(5,2) not null default 0 check (discount >= 0 and discount <= 100),
     cost_at_sale numeric(14,2) not null default 0,
     line_total numeric(14,2) generated always as
       (round(qty * unit_price * (1 - discount/100), 0)) stored
   );
   create table public.payments (
     id uuid primary key default gen_random_uuid(),
     customer_id uuid not null references public.customers(id),
     order_id uuid references public.orders(id),       -- NULLABLE (wholesale)
     payment_date date not null default current_date,
     amount numeric(14,2) not null check (amount > 0),
     method text, note text,
     created_at timestamptz not null default now()
   );
   -- indexes
   create index on public.orders(seller_id);
   create index on public.orders(customer_id);
   create index on public.order_items(order_id);
   create index on public.order_items(product_id);
   create index on public.payments(customer_id);
   create index on public.goods_receipt_items(receipt_id);
   ```
   (Also create `customers`, `goods_receipts`, `goods_receipt_items` similarly.)
2. **Views** (`02_02_views.sql`). Every view ends with `alter view ... set (security_invoker = on);`
   ```sql
   create or replace view public.v_order_totals as
     select o.id as order_id, o.order_no, o.order_date, o.customer_id, o.seller_id, o.status,
            coalesce(sum(oi.line_total),0) as order_total
     from public.orders o
     left join public.order_items oi on oi.order_id = o.id
     where o.status = 'posted'
     group by o.id;
   alter view public.v_order_totals set (security_invoker = on);

   create or replace view public.v_customer_balance as
     select c.id as customer_id, c.name, c.type,
            coalesce((select sum(t.order_total) from public.v_order_totals t where t.customer_id=c.id),0)
            - coalesce((select sum(p.amount) from public.payments p where p.customer_id=c.id),0)
            as balance
     from public.customers c;
   alter view public.v_customer_balance set (security_invoker = on);

   create or replace view public.v_sellable_products as
     select id, code, name, list_price, stock_qty, min_stock,
            (stock_qty <= min_stock) as is_low_stock           -- NO avg_cost
     from public.products
     where active and stock_qty > 0;
   alter view public.v_sellable_products set (security_invoker = on);

   create or replace view public.v_staff_orders as          -- NO cost_at_sale/profit/avg_cost
     select o.id, o.order_no, o.order_date, o.customer_id, o.seller_id, o.status,
            t.order_total
     from public.orders o
     join public.v_order_totals t on t.order_id = o.id;
   alter view public.v_staff_orders set (security_invoker = on);

   -- v_profit (master): per order/product, line_total - qty*cost_at_sale
   create or replace view public.v_profit as
     select oi.order_id, oi.product_id, oi.line_total,
            (oi.line_total - oi.qty*oi.cost_at_sale) as profit
     from public.order_items oi;
   alter view public.v_profit set (security_invoker = on);

   -- v_revenue_by_seller (retail orders only, by month)
   create or replace view public.v_revenue_by_seller as
     select o.seller_id, date_trunc('month', o.order_date) as month,
            sum(t.order_total) as revenue
     from public.v_order_totals t join public.orders o on o.id=t.order_id
     join public.customers c on c.id=o.customer_id
     where c.type = 'retail'
     group by o.seller_id, date_trunc('month', o.order_date);
   alter view public.v_revenue_by_seller set (security_invoker = on);

   -- v_customer_stats (master) — orders, revenue, profit, last purchase, balance, type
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
     group by c.id;
   alter view public.v_customer_stats set (security_invoker = on);
   ```
3. **RLS + GRANTs** (`02_03_rls.sql`). Enable RLS on all base tables. Helper convention: role subquery. Policies per brainstorm §4 matrix:
   - `products`, `customers`, `goods_receipts`, `goods_receipt_items`: SELECT authenticated; INSERT/UPDATE/DELETE **master only**. (Staff reads products via `v_sellable_products`, not base table — REVOKE base `products` SELECT from staff path; see note.)
   - `orders`: SELECT `master OR seller_id=auth.uid()`; INSERT `WITH CHECK seller_id=auth.uid()`; UPDATE/DELETE master only.
   - `order_items`: SELECT/INSERT gated by parent order ownership (subquery to orders). UPDATE/DELETE master only.
   - `payments`: master only (staff cannot see/touch công nợ).
   - `profiles`: SELECT own + master sees all; UPDATE master only.
   ```sql
   alter table public.orders enable row level security;
   create policy sel_orders on public.orders for select to authenticated using (
     (select role from public.profiles where id = auth.uid()) = 'master'
     or seller_id = auth.uid());
   create policy ins_orders on public.orders for insert to authenticated
     with check (seller_id = auth.uid());
   create policy upd_orders on public.orders for update to authenticated using (
     (select role from public.profiles where id = auth.uid()) = 'master');
   create policy del_orders on public.orders for delete to authenticated using (
     (select role from public.profiles where id = auth.uid()) = 'master');

   alter table public.payments enable row level security;
   create policy all_payments_master on public.payments for all to authenticated
     using ((select role from public.profiles where id=auth.uid())='master')
     with check ((select role from public.profiles where id=auth.uid())='master');
   ```
   **Column hiding for products:** RLS can't drop columns. Two-layer approach:
   - Keep base `products` SELECT for authenticated (master needs avg_cost). To hide `avg_cost` from staff: use column GRANT — `revoke all on public.products from authenticated; grant select(id,code,name,list_price,stock_qty,min_stock,active,created_at) on public.products to authenticated; grant select(avg_cost) on public.products to authenticated;` — but that re-grants to all. **Simpler/safer (KISS):** staff app only ever queries `v_sellable_products` (no avg_cost). Master app queries base table. Enforce by: `revoke select on public.products from authenticated; grant select on public.products to authenticated;` then rely on view for staff + RLS. **Decision:** since staff never SELECTs base `products` directly in app, and worst case a staff user crafting a raw query could read avg_cost, add column-GRANT hardening: revoke `avg_cost` from a `staff`-only path is not possible with single `authenticated` role. → **Use security_invoker view as the only staff path AND add explicit column GRANT excluding avg_cost** if shop later allows staff raw access. For MVP with 2-5 trusted users, view-only path + documented checklist is acceptable; note residual risk in Risk Assessment.
   > **Action:** GRANT SELECT on all `v_*` staff views to `authenticated`. Confirm `v_sellable_products`/`v_staff_orders` carry NO sensitive cols (cost/profit/avg_cost) — primary defense.
4. **RPC** (`02_04_rpc.sql`). Doc-numbers AUTO-generated inside RPC (client never passes them). First create sequences:
   ```sql
   create sequence if not exists public.order_no_seq;
   create sequence if not exists public.receipt_no_seq;
   -- helper format: DH-YYYYMMDD-000123 / PN-YYYYMMDD-000123 (global counter, date prefix; unique)
   ```
   ```sql
   create or replace function public.post_goods_receipt(
     p_receipt_date date, p_note text,
     p_items jsonb            -- [{product_id, qty, cost_price}]
   ) returns uuid
   language plpgsql security definer set search_path = public as $$
   declare v_receipt_id uuid; v_no text; v_item jsonb; v_pid uuid; v_qty int; v_cost numeric;
           v_sq int; v_ac numeric;
   begin
     if (select role from profiles where id=auth.uid()) <> 'master' then
       raise exception 'forbidden';
     end if;
     v_no := 'PN-'||to_char(coalesce(p_receipt_date,current_date),'YYYYMMDD')||'-'||lpad(nextval('receipt_no_seq')::text,6,'0');
     insert into goods_receipts(receipt_no,receipt_date,note)
       values(v_no,coalesce(p_receipt_date,current_date),p_note) returning id into v_receipt_id;
     for v_item in select * from jsonb_array_elements(p_items) loop
       v_pid := (v_item->>'product_id')::uuid;
       v_qty := (v_item->>'qty')::int;
       v_cost := (v_item->>'cost_price')::numeric;
       insert into goods_receipt_items(receipt_id,product_id,qty,cost_price)
         values(v_receipt_id,v_pid,v_qty,v_cost);
       select stock_qty,avg_cost into v_sq,v_ac from products where id=v_pid for update;
       update products set
         avg_cost = case when v_sq + v_qty = 0 then 0
                    else round((v_sq*v_ac + v_qty*v_cost)/(v_sq+v_qty),2) end,
         stock_qty = v_sq + v_qty
       where id=v_pid;
     end loop;
     return v_receipt_id;
   end; $$;

   create or replace function public.post_sale_order(
     p_order_date date, p_customer_id uuid, p_note text,
     p_items jsonb            -- [{product_id, qty, unit_price, discount}]
   ) returns uuid
   language plpgsql security definer set search_path = public as $$
   declare v_order_id uuid; v_no text; v_item jsonb; v_pid uuid; v_qty int;
           v_price numeric; v_disc numeric; v_sq int; v_ac numeric;
           v_role text; v_ctype text;
   begin
     v_role := (select role from profiles where id=auth.uid());
     if v_role is null then raise exception 'unauthenticated'; end if;
     select type into v_ctype from customers where id=p_customer_id;
     if v_ctype is null then raise exception 'customer not found'; end if;
     if v_role = 'staff' and v_ctype = 'wholesale' then         -- staff cannot create wholesale
       raise exception 'staff cannot create wholesale order';
     end if;
     v_no := 'DH-'||to_char(coalesce(p_order_date,current_date),'YYYYMMDD')||'-'||lpad(nextval('order_no_seq')::text,6,'0');
     insert into orders(order_no,order_date,customer_id,seller_id,note,status)
       values(v_no,coalesce(p_order_date,current_date),p_customer_id,auth.uid(),p_note,'posted')
       returning id into v_order_id;
     for v_item in select * from jsonb_array_elements(p_items) loop
       v_pid := (v_item->>'product_id')::uuid;
       v_qty := (v_item->>'qty')::int;
       v_price := (v_item->>'unit_price')::numeric;
       v_disc := coalesce((v_item->>'discount')::numeric,0);
       select stock_qty,avg_cost into v_sq,v_ac from products where id=v_pid for update;
       if v_sq is null then raise exception 'product % not found', v_pid; end if;
       if v_sq < v_qty then raise exception 'insufficient stock for %', v_pid; end if;
       insert into order_items(order_id,product_id,qty,unit_price,discount,cost_at_sale)
         values(v_order_id,v_pid,v_qty,v_price,v_disc,v_ac);  -- line_total generated
       update products set stock_qty = v_sq - v_qty where id=v_pid;
     end loop;
     return v_order_id;
   end; $$;

   -- VOID a posted order (master only). Restores stock + recomputes avg_cost (re-receipt at cost_at_sale).
   -- SAFE: blocks if order has linked payments (master must remove/refund payment first).
   create or replace function public.void_sale_order(p_order_id uuid)
   returns void
   language plpgsql security definer set search_path = public as $$
   declare v_role text; v_status text; v_item record; v_sq int; v_ac numeric; v_pay_cnt int;
   begin
     v_role := (select role from profiles where id=auth.uid());
     if v_role <> 'master' then raise exception 'forbidden: master only'; end if;
     select status into v_status from orders where id=p_order_id for update;
     if v_status is null then raise exception 'order not found'; end if;
     if v_status = 'void' then raise exception 'order already void'; end if;
     select count(*) into v_pay_cnt from payments where order_id = p_order_id;
     if v_pay_cnt > 0 then
       raise exception 'cannot void: order has % linked payment(s). Remove/refund payment first.', v_pay_cnt;
     end if;
     -- restore stock + weighted-avg recompute (treat return as re-receipt at cost_at_sale)
     for v_item in select product_id, qty, cost_at_sale from order_items where order_id=p_order_id loop
       select stock_qty,avg_cost into v_sq,v_ac from products where id=v_item.product_id for update;
       update products set
         avg_cost = case when v_sq + v_item.qty = 0 then 0
                    else round((v_sq*v_ac + v_item.qty*v_item.cost_at_sale)/(v_sq+v_item.qty),2) end,
         stock_qty = v_sq + v_item.qty
       where id=v_item.product_id;
     end loop;
     update orders set status='void' where id=p_order_id;
   end; $$;

   grant execute on function public.post_goods_receipt to authenticated;
   grant execute on function public.post_sale_order   to authenticated;
   grant execute on function public.void_sale_order   to authenticated;
   ```
   > Note: `insert into orders ... seller_id = auth.uid()` satisfies the RLS WITH CHECK. RPC is SECURITY DEFINER so it can write base tables even though staff lacks direct INSERT on products; role/stock checks inside enforce rules. Void recomputes avg_cost so inventory value stays consistent; voided orders drop out of `v_order_totals` (status filter) so revenue/debt auto-correct.
5. **Seed** (`seed.sql`): insert ~8 sample products (varied stock, some `stock_qty<=min_stock` to test low-stock flag), ~4 customers (mix retail/wholesale). Create 1 sample staff via dashboard Auth, then insert its profile (role='staff'). Generate 1-2 sample receipts + orders via the RPC to validate end-to-end.
6. **Run order:** 02_01 → 02_02 → 02_03 → 02_04 → seed. Then run security test (below).

## Todo list

- [ ] `02_01_tables.sql` — 8 tables, constraints, generated line_total, indexes
- [ ] `02_02_views.sql` — 7 views, ALL with `security_invoker=on`
- [ ] `02_03_rls.sql` — RLS all tables + GRANT staff views + REVOKE sensitive base access
- [ ] `02_04_rpc.sql` — sequences + post_goods_receipt, post_sale_order, void_sale_order (definer, search_path, FOR UPDATE; doc-no auto-gen)
- [ ] `seed.sql` — sample products/customers + sample staff profile
- [ ] Generate TS types (`supabase gen types typescript`)
- [ ] Run all migrations in order; seed
- [ ] Execute SECURITY TEST checklist → all pass
- [ ] Concurrency sanity: two parallel `post_sale_order` on same low-stock product → exactly one fails, no negative stock

## Success Criteria

- All tables/views/RPC created; `select * from v_sellable_products` shows no avg_cost column.
- Posting a receipt updates avg_cost (weighted) + stock_qty correctly (verify by hand on one product).
- Posting an order snapshots cost_at_sale = current avg_cost, decrements stock, computes line_total.
- Overselling raises exception + rolls back (no partial stock change, no order row).
- Doc numbers auto-generated unique (`DH-...`/`PN-...`); client passes none.
- **Void:** master voiding a posted order restores stock + recomputes avg_cost; order drops out of revenue/debt; voiding an order WITH a payment raises a clear error.
- `v_customer_balance.balance` = Σ order_totals − Σ payments (verify one customer manually).
- **Security test all green** (see checklist).

## SECURITY TEST checklist (run as STAFF token, direct Supabase JS/REST — bypass UI)

1. [ ] `from('payments').select('*')` → returns 0 rows / permission error (debt hidden).
2. [ ] `from('orders').select('*')` → returns ONLY own seller_id rows (other staff/master orders absent).
3. [ ] `from('order_items').select('cost_at_sale,...')` for an order not owned → blocked / empty.
4. [ ] `from('products').select('avg_cost')` → avg_cost not accessible via staff app path (use `v_sellable_products`; confirm view lacks avg_cost). Document residual base-table risk.
5. [ ] `from('v_profit').select('*')` → blocked/empty for staff (profit hidden).
6. [ ] `from('v_customer_balance')` → blocked/empty for staff.
7. [ ] `rpc('post_sale_order', {wholesale customer})` as staff → exception "staff cannot create wholesale order".
8. [ ] INSERT into `orders` with `seller_id` = another user → RLS WITH CHECK rejects.
9. [ ] UPDATE/DELETE any order as staff → rejected.
10. [ ] `rpc('void_sale_order', {any order})` as staff → exception "forbidden: master only".
11. [ ] As master: void an order WITH a linked payment → blocked with clear message; void an order WITHOUT payment → stock restored, status='void', avg_cost recomputed.
12. [ ] Re-run 1-10 as MASTER → all role-gated ops succeed (sees cost/profit/debt/all orders).

## Risk Assessment

- **Forgot `security_invoker=on` on a view** → staff sees all rows. Mitigation: grep all views ensure the ALTER line; checklist item 5-6. **Highest risk** (brainstorm §6).
- **Column leak of avg_cost via base `products`** if staff ever queries it directly. Mitigation: staff app uses views only; consider column-GRANT split in Phase 05 hardening if needed. Residual risk acceptable for 5 trusted users — documented.
- **RPC search_path not set** → privilege escalation. Mitigation: `set search_path=public` on both (verify).
- **Race / negative stock** under concurrency. Mitigation: `FOR UPDATE` + CHECK constraint backup; test step in todo.
- **Generated col rounding mismatch** vs reports. Mitigation: single rounding rule `round(...,0)` in generated col; reuse everywhere. (See plan.md unresolved Q2.)

## Security Considerations

- Defense in depth: RLS (rows) + security_invoker views (columns) + RPC role checks (writes) + CHECK constraints (integrity).
- Never grant base-table SELECT on `payments`/`v_profit`/`v_customer_balance` to staff.
- RPC `SECURITY DEFINER` runs as owner — every RPC must self-check role + ownership (done). `SET search_path` mandatory.
- Seed/admin scripts use service_role key locally only; never ship in client bundle.

## Next steps

- Phase 03 builds master CRUD UI on top of these tables/RPC (products, goods receipts via `post_goods_receipt`, customers).
- Do not start Phase 03 until SECURITY TEST checklist fully passes.
