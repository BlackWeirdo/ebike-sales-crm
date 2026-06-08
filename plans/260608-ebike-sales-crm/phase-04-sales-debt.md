# Phase 04 — Sales & debt (công nợ)

## Context links

- Parent plan: [plan.md](./plan.md)
- Depends on: [phase-02-database-security.md](./phase-02-database-security.md) (`post_sale_order` RPC, `v_order_totals`, `v_customer_balance`, RLS), [phase-03-master-crud.md](./phase-03-master-crud.md) (products w/ stock, customers exist).
- Blocks: Phase 05 (staff order experience refines this).
- Research: [researcher-02-nextjs-stack.md](./research/researcher-02-nextjs-stack.md) §2 (actions), [researcher-01-supabase-security.md](./research/researcher-01-supabase-security.md) §2,§4 (order RLS, sale RPC).
- Spec: `d:/CRM/docs/brainstorm-sales-crm.md` §3 (rules 1-7,11,14), §4 (orders/payments, A vs B), §7.

## Overview

- **Date:** 2026-06-08
- **Description:** Order creation (multi-line, per-line discount, seller_id auto, retail quick-create customer by phone) calling RPC `post_sale_order`; order list + detail; **void order (master, via `void_sale_order` RPC — restores stock, blocked if linked payment)**; payments (retail per-order A + wholesale account-level B, `order_id` nullable); customer công nợ screen. Works for master (all) + staff (retail, own orders) — staff specifics polished in Phase 05.
- **Priority:** High (core value — replaces Excel sales/debt)
- **Implementation status:** Not started
- **Review status:** Pending

## Key Insights

- Order create = single atomic RPC `post_sale_order`. No client-side stock math. line_total + cost_at_sale computed server/DB-side. (Phase 02)
- `customer_id` REQUIRED (rule 14). Retail flow: search by phone → if found pick; if not, quick-create (name+phone) inline without leaving sale screen.
- seller_id auto = `auth.uid()` (set inside RPC). Staff orders auto-attributed; staff cannot pick another seller.
- Two payment types, ONE schema: A retail = payment with `order_id` set (typically full order); B wholesale = payment with `order_id=null` (account-level). Debt always = Σ order_totals − Σ payments per customer. (rule, §4)
- Payments are master-only (staff can't see/record công nợ — RLS Phase 02). Staff create order; collecting money + debt = master.
- Order detail for master shows cost/profit; staff sees `v_staff_orders` (no cost) — Phase 05 wires staff view; here master path complete + staff sees own via base RLS minus cost handled by view in 05.

## Requirements

**Functional**
- Create order: pick/quick-create customer (phone search), add ≥1 line (product from sellable list, qty, unit_price prefilled from list_price editable, discount%), live total. Submit → RPC → stock decremented, order posted.
- Quick-create customer inline (retail): name + phone → insert customer(type=retail) → use immediately.
- Insufficient stock → clear error, no partial post.
- Order list: order_no, date, customer, seller, total, status. Master sees all; staff own (RLS).
- Order detail: lines (qty, unit_price, discount, line_total), total. Master also cost_at_sale + profit.
- **Void order (master only):** button on order detail (status='posted' only) → confirm dialog → `void_sale_order` RPC. On success status→void, stock restored. If order has linked payment → show RPC's clear error ("remove/refund payment first"). Voided order stays visible (status badge) but excluded from revenue/debt.
- Payments (master): record payment for a customer; optional link to an order (A) or account-level (B). List payments per customer.
- Công nợ screen (master): list customers with balance (`v_customer_balance`), drill to customer → orders + payments + running balance.

**Non-functional**
- Enter a 5-line order < 2 min (success criterion §7). Tra công nợ < 5s. Responsive.

## Architecture

```
/sales (orders list)            server: v_order_totals + joins (RLS scopes)
  /sales/new                    client multiline form
     ↳ customer search (phone)  client → action searchCustomer / quickCreateCustomer
     ↳ product picker           from v_sellable_products (stock + low-stock)
     ↳ submit → action createOrder → rpc post_sale_order  → redirect /sales/[id]
  /sales/[id]                   server: order + items (master: + cost/profit)
/payments (master)              record + list payments
/debt (công nợ, master)         v_customer_balance list → /debt/[customerId] detail
```
- Product picker source: `v_sellable_products` (in-stock only, low-stock flag, no avg_cost) — same source staff uses (DRY; Phase 05 just adds highlight polish).
- `createOrder` action builds jsonb items, calls RPC; on success revalidate `/sales`,`/products`.

## Related code files (to create)

- `d:/CRM/src/lib/validators.ts` — add `orderSchema`, `quickCustomerSchema`, `paymentSchema`
- `d:/CRM/src/app/(dashboard)/sales/page.tsx` — order list (server)
- `d:/CRM/src/app/(dashboard)/sales/actions.ts` — `createOrder`, `searchCustomerByPhone`, `quickCreateCustomer`, `voidOrder` (master)
- `d:/CRM/src/app/(dashboard)/sales/new/page.tsx` — server wrapper (load sellable products)
- `d:/CRM/src/components/sales/order-form.tsx` — client multiline + customer picker
- `d:/CRM/src/components/sales/customer-picker.tsx` — client phone-search + quick-create
- `d:/CRM/src/app/(dashboard)/sales/[id]/page.tsx` — order detail (role-aware fields)
- `d:/CRM/src/app/(dashboard)/payments/page.tsx` + `actions.ts` (master) — `recordPayment`
- `d:/CRM/src/components/payments/payment-form.tsx` (client)
- `d:/CRM/src/app/(dashboard)/debt/page.tsx` — công nợ list (master)
- `d:/CRM/src/app/(dashboard)/debt/[customerId]/page.tsx` — debt detail

## Implementation Steps

1. **validators**: `orderSchema` { customer_id uuid, note?, items: array≥1 of {product_id, qty>0, unit_price≥0, discount 0..100} }. `quickCustomerSchema` { name, phone }. `paymentSchema` { customer_id, order_id?, payment_date, amount>0, method?, note? }.
2. **Customer picker** (`customer-picker.tsx`, client):
   - Phone input → debounced call to `searchCustomerByPhone(phone)` action (`ilike`). Show matches (name+phone). Select sets customer_id.
   - "Khách mới" → inline name+phone → `quickCreateCustomer` action → returns new id → auto-selected.
   ```ts
   // quickCreateCustomer action
   const { data, error } = await supabase.from('customers')
     .insert({ name, phone, type: 'retail' }).select('id,name,phone').single();
   ```
   Note: insert customers requires master per Phase 02 RLS. **Staff must also quick-create retail customers** → add RLS policy allowing authenticated INSERT of `type='retail'` customers (WITH CHECK type='retail'). Update Phase 02 `02_03_rls.sql` accordingly (cross-phase note).
3. **Order form** (`order-form.tsx`, client):
   - Embeds customer-picker. Lines: product Select from `v_sellable_products` (label shows name + "(còn N)" + red if is_low_stock). unit_price prefilled = list_price, editable. discount% input. qty input (≤ stock shown as hint). Add/remove line. Live total = Σ round(qty*price*(1-disc/100),0) using `formatVND`.
   - Submit → `createOrder` action.
4. **createOrder action** (order_no auto-generated inside RPC — client passes none):
   ```ts
   'use server'
   // validate orderSchema
   const supabase = await createClient();
   const { data, error } = await supabase.rpc('post_sale_order', {
     p_order_date: order_date ?? null, p_customer_id: customer_id, p_note: note ?? null,
     p_items: items, // {product_id,qty,unit_price,discount}[]
   });
   if (error) return { error: error.message };  // e.g. "insufficient stock"
   revalidatePath('/sales'); revalidatePath('/products');
   redirect(`/sales/${data}`);
   ```
5. **Order list** (`sales/page.tsx`, server): select from `v_order_totals` joined customers/profiles names; RLS auto-scopes (staff own). Columns: order_no, date, customer, seller (master only col), total, status. Link to detail.
6. **Order detail** (`sales/[id]/page.tsx`, server): fetch order + items. If master: include cost_at_sale + profit per line (from base order_items / v_profit). If staff: fetch via `v_staff_orders` + items without cost (full staff wiring in Phase 05; for now detail page reads base with RLS — cost cols simply not rendered for staff, but Phase 05 enforces via view). Show customer, lines, total. (Print receipt = Phase 2.)
6b. **Void order** (master): on `sales/[id]` show "Hủy đơn" button only if `role=master && status='posted'`. Confirm dialog → `voidOrder(orderId)` action → `requireMaster()` → `supabase.rpc('void_sale_order',{p_order_id})`. Surface RPC error verbatim (e.g. "cannot void: order has 1 linked payment(s)..."). On success revalidate `/sales`,`/sales/[id]`,`/products`,`/debt`. Render `void` orders with a muted "Đã hủy" badge; they stay in the list for audit but drop from totals automatically (view filter).
7. **Payments** (master): `/payments` — `payment-form.tsx`: customer select, optional order select (filtered to that customer's orders) for type A, else leave null for B; payment_date, amount, method, note. `recordPayment` action → `requireMaster()` → insert payments → revalidate `/debt`,`/payments`.
8. **Công nợ** (master): `/debt` list from `v_customer_balance` (name, type, balance; sort desc). `/debt/[customerId]`: customer info + orders (with totals) + payments + computed running balance. Target: load < 5s (trivial at scale).
9. **Test**: create retail order as master (existing + quick-create customer); verify stock decremented + total. Oversell → error. Record full payment (A) → balance 0. Wholesale: create order (master) + account payment (B, order_id null) → balance = total − amount.

## Todo list

- [ ] validators: order/quickCustomer/payment
- [ ] customer-picker: phone search + quick-create retail
- [ ] RLS update: allow authenticated INSERT retail customers (amend Phase 02 file)
- [ ] order-form: multiline, product from v_sellable_products, live total
- [ ] createOrder action → post_sale_order RPC; oversell error handling (order_no auto-gen in RPC — no client value)
- [ ] order list (RLS-scoped) + order detail (role-aware fields)
- [ ] void order (master): button + confirm + voidOrder action → void_sale_order RPC; void badge in list
- [ ] payments: form + recordPayment (master), A (order-linked) + B (account)
- [ ] công nợ list + customer drill-down with running balance
- [ ] end-to-end test: retail full-pay, wholesale partial, oversell, void (with + without payment)

## Success Criteria

- 5-line order created in < 2 min; stock decremented exactly; total correct.
- Oversell blocked atomically (no order row, no stock change).
- Quick-create-by-phone works for retail without leaving sale screen.
- Payment A (order-linked) and B (account-level, order_id null) both reduce `v_customer_balance` correctly.
- Công nợ per customer correct (Σ orders − Σ payments) and loads < 5s.
- Staff order auto-tagged seller_id = self; staff cannot set another seller.
- Master can void a posted order → stock restored, avg_cost recomputed, order excluded from revenue/debt; void blocked (clear msg) if order has a payment; staff has no void button and `void_sale_order` rejects staff.

## Risk Assessment

- **Discount %/rounding mismatch** between UI live total and DB generated col. Mitigation: use identical `round(qty*price*(1-disc/100),0)` in UI; DB is source of truth (re-fetch after post).
- **Quick-create customer RLS** blocks staff. Mitigation: explicit retail-insert policy (step 2 note) — verify in security test (Phase 05).
- **Payment over-allocation** (B account-level) ambiguity. Mitigation: MVP shows net balance only; per-order allocation deferred (plan.md Q4).
- **Concurrent oversell** same product. Mitigation: RPC FOR UPDATE (Phase 02) — re-verify here.

## Security Considerations

- Payments + công nợ master-only (RLS + `requireMaster()` on actions).
- seller_id enforced server-side in RPC (auth.uid()), not from client input — staff cannot spoof.
- Staff wholesale block enforced in RPC + (Phase 05) view; verify staff cannot create đại lý order.
- Order detail must NOT leak cost/profit to staff — Phase 05 routes staff through `v_staff_orders`; until then do not render cost fields when role=staff (defense in UI + view).

## Next steps

- Phase 05: wire staff through restricted views (`v_sellable_products`, `v_staff_orders`), role-conditional nav, responsive polish, full security test, 1-week trial.
