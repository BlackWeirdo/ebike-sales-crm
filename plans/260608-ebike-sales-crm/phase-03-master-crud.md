# Phase 03 — Master domain CRUD

## Context links

- Parent plan: [plan.md](./plan.md)
- Depends on: [phase-01-foundation.md](./phase-01-foundation.md) (auth, layout, clients), [phase-02-database-security.md](./phase-02-database-security.md) (tables, `post_goods_receipt` RPC, RLS).
- Blocks: Phase 04 (orders need products/customers + stock).
- Research: [researcher-02-nextjs-stack.md](./research/researcher-02-nextjs-stack.md) §2-3 (Server Components reads, Server Actions mutations, shadcn forms/tables).
- Spec: `d:/CRM/docs/brainstorm-sales-crm.md` §4, §5 (Phase 1 scope), §8.4.

## Overview

- **Date:** 2026-06-08
- **Description:** Master-only screens: Products CRUD (with min_stock, sees avg_cost/stock_qty), Goods Receipts (nhập hàng) calling RPC `post_goods_receipt` (multi-line → +stock, recompute avg_cost), Customers CRUD. All master-only (RLS already enforces; UI guards routes).
- **Priority:** High
- **Implementation status:** Not started
- **Review status:** Pending

## Key Insights

- Reads via Server Components (RLS scopes data). Mutations via Server Actions + `revalidatePath`. (research-02 §2)
- Stock changes ONLY through `post_goods_receipt` RPC — never direct UPDATE of stock_qty/avg_cost. Products CRUD edits descriptive fields + list_price + min_stock + active, NOT stock/cost.
- Master route guard: `(dashboard)/layout` already checks auth; add per-section guard helper `requireMaster()` (redirect staff). RLS is the real wall; UI guard is UX.
- Goods receipt form = master enters receipt_no/date + N lines (product, qty, cost_price). Submit → one RPC call (atomic).
- DRY: shared `DataTable`, `formatVND`, `formatDate`, form field components.

## Requirements

**Functional**
- Products: list (code, name, list_price, avg_cost, stock_qty w/ low-stock badge, active), create, edit, toggle active. No stock/cost editing here.
- Goods receipts: list past receipts; create receipt with multi-line items → calls RPC; after post, product stock + avg_cost updated; show success + updated stock.
- Customers: list (name, type, phone, balance via `v_customer_balance` — master only), create, edit. Phone searchable.
- All three master-only; staff redirected.

**Non-functional**
- Forms validated (zod) client + server. VND inputs accept plain numbers, display formatted. Responsive tables (cards on mobile).

## Architecture

```
/products        (server) list from products + low-stock flag
  /products/new  (client form) → action createProduct → insert products
  /products/[id] edit → action updateProduct
/goods-receipts  (server) list goods_receipts (+ item count)
  /goods-receipts/new (client multiline form) → action postReceipt → rpc post_goods_receipt
/customers       (server) list join v_customer_balance
  /customers/new, /customers/[id] → create/update customer
```
- Server Actions in `src/app/(dashboard)/<section>/actions.ts`, each starts with `requireMaster()`.
- `requireMaster()` in `lib/auth.ts`: getCurrentProfile; if role!=master → redirect('/sales') (staff) or throw.

## Related code files (to create)

- `d:/CRM/src/lib/auth.ts` — add `requireMaster()` (extend Phase 01 file)
- `d:/CRM/src/lib/validators.ts` — zod schemas: product, customer, receipt
- `d:/CRM/src/components/data-table.tsx` — reusable table (shadcn)
- `d:/CRM/src/components/ui/*` — add: table, select, dialog, form, textarea, badge, switch (`npx shadcn add ...`)
- `d:/CRM/src/app/(dashboard)/products/page.tsx` + `actions.ts`
- `d:/CRM/src/app/(dashboard)/products/new/page.tsx`, `[id]/page.tsx`
- `d:/CRM/src/components/products/product-form.tsx` (client)
- `d:/CRM/src/app/(dashboard)/goods-receipts/page.tsx` + `actions.ts`
- `d:/CRM/src/app/(dashboard)/goods-receipts/new/page.tsx`
- `d:/CRM/src/components/goods-receipts/receipt-form.tsx` (client, multiline)
- `d:/CRM/src/app/(dashboard)/customers/page.tsx` + `actions.ts`
- `d:/CRM/src/app/(dashboard)/customers/new/page.tsx`, `[id]/page.tsx`
- `d:/CRM/src/components/customers/customer-form.tsx` (client)

## Implementation Steps

1. **shadcn components**: `npx shadcn@latest add table select dialog form textarea badge switch`.
2. **`requireMaster()`** in `lib/auth.ts`:
   ```ts
   export async function requireMaster() {
     const p = await getCurrentProfile();
     if (!p || !p.active) redirect('/login');
     if (p.role !== 'master') redirect('/sales');
     return p;
   }
   ```
3. **validators.ts** (zod): `productSchema` (code, name, list_price≥0, min_stock≥0, active), `customerSchema` (name, type in [retail,wholesale], phone, address), `receiptSchema` (receipt_no, receipt_date, items: array≥1 of {product_id, qty>0, cost_price≥0}).
4. **Products**:
   - `page.tsx` (server): `await requireMaster()`; select `id,code,name,list_price,avg_cost,stock_qty,min_stock,active`; render DataTable with low-stock badge (`stock_qty<=min_stock`). "Thêm sản phẩm" button.
   - `product-form.tsx` (client): fields code/name/list_price/min_stock/active. On submit → `createProduct`/`updateProduct` action.
   - `actions.ts`: `createProduct` → `requireMaster()`, validate, `insert into products` (avg_cost/stock_qty default 0 — managed by RPC). `updateProduct` → update descriptive fields only (exclude stock_qty/avg_cost). `revalidatePath('/products')`.
5. **Goods receipts** (the key screen):
   - `new/page.tsx` renders `receipt-form.tsx`. Form: receipt_no (auto-suggest or manual — see plan.md Q1), receipt_date (default today), note, dynamic line rows: product Select (from products list passed as prop), qty, cost_price. Add/remove row buttons. Show running "tổng giá trị nhập".
   - On submit → `postReceipt` action: `requireMaster()`, validate, build `p_items` jsonb, call `supabase.rpc('post_goods_receipt', { p_receipt_no, p_receipt_date, p_note, p_items })`. On error → toast error. On success → toast + redirect `/goods-receipts`, `revalidatePath('/products')` (stock changed).
   - `page.tsx` list: receipt_no, date, line count, total value.
   ```ts
   // postReceipt (server action) core
   const { data, error } = await supabase.rpc('post_goods_receipt', {
     p_receipt_no, p_receipt_date, p_note, p_items: items, // items: {product_id,qty,cost_price}[]
   });
   if (error) return { error: error.message };
   revalidatePath('/products'); revalidatePath('/goods-receipts');
   ```
6. **Customers**:
   - `page.tsx` (server): `requireMaster()`; join `customers` + `v_customer_balance` (show balance). Searchable by phone (simple `ilike` filter via search param).
   - `customer-form.tsx`: name, type select, phone, address. Actions create/update + revalidate.
7. **Nav**: ensure master nav links to /products, /goods-receipts, /customers (Phase 01 nav).
8. **Manual test**: create product → create receipt for it → verify stock_qty + avg_cost updated on products page; create second receipt different cost → verify weighted avg; create customer.

## Todo list

- [ ] add shadcn table/select/dialog/form/textarea/badge/switch
- [ ] `requireMaster()` helper
- [ ] zod validators (product/customer/receipt)
- [ ] reusable DataTable component
- [ ] Products: list + create + edit (no stock/cost edit) + low-stock badge
- [ ] Goods receipts: list + multiline create calling RPC
- [ ] verify avg_cost weighted + stock_qty after receipts
- [ ] Customers: list (w/ balance) + create + edit + phone search
- [ ] master nav links wired; staff cannot reach (redirect)
- [ ] manual end-to-end test passes

## Success Criteria

- Master creates/edits products; cannot accidentally edit stock_qty/avg_cost via UI.
- Posting a goods receipt with 3 lines updates all 3 products' stock + avg_cost atomically (weighted average correct).
- Two receipts at different cost_price yield correct weighted avg_cost.
- Customers CRUD works; balance column shows correct value from view.
- Staff visiting /products|/goods-receipts|/customers is redirected (and RLS would block data anyway).

## Risk Assessment

- **Direct stock edit temptation** → corrupts avg_cost logic. Mitigation: exclude stock_qty/avg_cost from product update action + form.
- **Receipt partial failure** → handled by RPC atomicity (Phase 02); UI just shows error.
- **Large product list in Select** (future) → fine at MVP scale; add search later (YAGNI).
- **receipt_no uniqueness collision** → unique constraint errors surface as toast; finalize numbering (plan.md Q1).

## Security Considerations

- Every action calls `requireMaster()` first (defense beyond RLS).
- Stock/cost mutations only via RPC (definer) — never client-side arithmetic written to DB.
- Customer balance read only by master (view not granted to staff — Phase 02).

## Next steps

- Phase 04: sales order creation (consumes products stock via `post_sale_order`), payments, công nợ — for both master and staff (retail).
