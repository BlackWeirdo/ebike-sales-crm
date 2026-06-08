# Phase 05 — Staff experience & hardening

## Context links

- Parent plan: [plan.md](./plan.md)
- Depends on: [phase-02-database-security.md](./phase-02-database-security.md) (`v_staff_orders`, `v_sellable_products`, RLS), [phase-04-sales-debt.md](./phase-04-sales-debt.md) (order create/list/detail).
- Blocks: none (final MVP phase). Gate to 1-week real-data trial → Product Phase 2.
- Research: [researcher-01-supabase-security.md](./research/researcher-01-supabase-security.md) (views/RLS), [researcher-02-nextjs-stack.md](./research/researcher-02-nextjs-stack.md) §3 (responsive shadcn).
- Spec: `d:/CRM/docs/brainstorm-sales-crm.md` §3 (rules 12-13), §4 (RBAC matrix, staff views), §6, §7, §8.5-6.

## Overview

- **Date:** 2026-06-08
- **Description:** Wire staff fully through restricted views (`v_sellable_products` picker + low-stock highlight, `v_staff_orders` own-only list with NO cost/profit), role-conditional navigation/pages, responsive polish, full security-test pass, 1-week real-data trial checklist. Hardening pass — make the DB-layer security guarantees real in the UI and verified.
- **Priority:** High (security correctness + UX completeness gate)
- **Implementation status:** Not started
- **Review status:** Pending

## Key Insights

- Staff must read ONLY through views: products → `v_sellable_products`, orders → `v_staff_orders`. Base-table queries for staff should never appear in staff code paths. (brainstorm §4 "An toàn")
- UI hiding is convenience; the wall is RLS + views (Phase 02). This phase verifies the wall holds via direct-API tests (success criterion §7: "kiểm chứng bằng cách gọi API trực tiếp").
- Two layers for "staff sells in-stock only": UX layer = `v_sellable_products` (stock>0) picker; hard layer = RPC negative-stock block. Both required (rule 13).
- Role-conditional rendering centralized: nav by role (Phase 01), per-page `requireMaster()` guards (Phase 03), order detail field gating by role (Phase 04) — audit all here.
- Responsive: tables → card lists on mobile (sale entry must work on phone, §1).

## Requirements

**Functional**
- Staff sales-create uses `v_sellable_products`: only in-stock items, shows remaining qty, low-stock items highlighted red. Cannot pick out-of-stock.
- Staff order list = `v_staff_orders` (own only, no cost/profit columns).
- Staff order detail shows no cost_at_sale/profit.
- Staff nav: only Bán hàng (create + own list). No products/receipts/customers-mgmt/payments/debt/reports links. Direct URL access to master routes → redirect.
- Master unchanged (sees everything).
- Responsive across mobile/tablet/desktop.

**Non-functional**
- Full SECURITY TEST checklist (Phase 02) re-run + extended staff scenarios → all green.
- 1-week trial checklist prepared.

## Architecture

```
Role gate points (audit all):
  middleware.ts            → auth only
  (dashboard)/layout.tsx   → nav by role + auth guard
  <section>/actions.ts     → requireMaster() on master-only mutations
  master pages             → requireMaster() at top (redirect staff)
  staff sale flow          → reads v_sellable_products + v_staff_orders ONLY

Staff data path:
  /sales (staff)  → select from v_staff_orders (own, no cost)
  /sales/new      → picker from v_sellable_products (stock+low_stock flag)
  /sales/[id]     → if staff: v_staff_orders + items via staff-safe query (no cost cols)
```

## Related code files (to create / modify)

- `d:/CRM/src/components/nav.tsx` — finalize role-conditional links (modify)
- `d:/CRM/src/lib/auth.ts` — confirm `requireMaster()` used on all master routes (audit)
- `d:/CRM/src/app/(dashboard)/sales/page.tsx` — branch: staff → `v_staff_orders` (modify)
- `d:/CRM/src/app/(dashboard)/sales/[id]/page.tsx` — branch fields by role; staff via staff-safe select (modify)
- `d:/CRM/src/components/sales/order-form.tsx` — low-stock highlight + remaining qty + block out-of-stock (modify)
- `d:/CRM/src/app/(dashboard)/page.tsx` — staff dashboard variant (own revenue placeholder) (modify)
- `d:/CRM/src/components/data-table.tsx` — responsive (card on mobile) (modify)
- `d:/CRM/docs/security-test-checklist.md` — extend with staff scenarios (modify)
- `d:/CRM/docs/trial-checklist.md` — 1-week trial checklist (create)

## Implementation Steps

1. **Audit role gates**: confirm every master-only page calls `requireMaster()` and every master-only action checks role. List: products/*, goods-receipts/*, customers/* (mgmt), payments/*, debt/*. Staff hitting these → redirect `/sales`.
2. **Staff order list**: in `sales/page.tsx`, branch on role. Staff: `from('v_staff_orders').select(...)` (RLS already own-only; view has no cost). Master: existing path with seller column. Verify staff query never touches base `orders` with cost joins.
3. **Staff order detail**: staff branch selects from `v_staff_orders` + order_items WITHOUT cost_at_sale/profit (only qty, unit_price, discount, line_total). Master branch: full incl cost/profit. Do not render cost UI for staff.
4. **Product picker hardening** (`order-form.tsx`): source = `v_sellable_products`. Option label: `${name} — còn ${stock_qty}`, red style if `is_low_stock`. Disable/exclude qty > stock_qty at input (hint). (Hard block still RPC.) Out-of-stock items absent (view filters stock>0).
5. **Nav** (`nav.tsx`): staff links = [Bán hàng (/sales), Tạo đơn (/sales/new)]. Master = full set. Hide everything else for staff.
6. **Staff dashboard** (`page.tsx`): if staff, show simple "Đơn của tôi" summary (count/own revenue this month from `v_revenue_by_seller` own row) — minimal, or just redirect staff to /sales (KISS). Decide: redirect staff → /sales (simplest).
7. **Responsive polish**: DataTable → stacked cards under `md`. Order form usable at 360px (single-column lines). Test login/sale on mobile viewport.
8. **Run full SECURITY TEST** (Phase 02 checklist) as staff via direct Supabase JS (anon key + staff login), NOT through UI. Extend with:
   - [ ] staff `from('v_staff_orders')` → only own, no cost columns present in payload.
   - [ ] staff `from('v_sellable_products')` → no avg_cost field present.
   - [ ] staff quick-create retail customer succeeds; staff create wholesale customer/order blocked.
   - [ ] staff cannot read another staff's order detail/items.
   - [ ] staff `rpc('post_goods_receipt')` → forbidden (role check).
9. **Trial checklist** (`docs/trial-checklist.md`): daily real-data tasks for 1 week (enter real receipts, real orders by each user, reconcile công nợ vs Excel, check stock matches physical, confirm staff sees no sensitive data). Acceptance per §7 success criteria.
10. Fix any leak found before declaring MVP done.

## Todo list

- [ ] audit all master routes/actions use requireMaster()
- [ ] staff order list via v_staff_orders (own, no cost)
- [ ] staff order detail hides cost/profit (staff-safe select)
- [ ] order picker: v_sellable_products + remaining qty + low-stock red + no out-of-stock
- [ ] role-conditional nav finalized; staff redirected from master URLs
- [ ] staff dashboard decision (redirect to /sales)
- [ ] responsive: tables→cards mobile, sale form at 360px
- [ ] full SECURITY TEST (direct API) extended + all green
- [ ] trial checklist doc created
- [ ] fix any discovered leaks; MVP sign-off

## Success Criteria

- Staff, via direct API (not UI), CANNOT read: giá vốn, lợi nhuận, công nợ, other staff orders (§7).
- Staff sale picker shows only in-stock products with remaining qty + low-stock warning; cannot pick/oversell out-of-stock.
- Staff order list/detail contain zero cost/profit data in network payload.
- Master experience fully intact (all data visible).
- App responsive; 5-line order on phone < 2 min.
- 1-week trial completes with 0 công nợ/stock/profit discrepancies vs reality.

## Risk Assessment

- **Residual base-table column leak (avg_cost)** for staff if any staff code path queries base `products`. Mitigation: grep staff paths; ensure only views used; consider column-GRANT split if leak found (note Phase 02 residual risk).
- **A forgotten master action without requireMaster()** → privilege gap (RLS still protects data, but UX/role intent broken). Mitigation: audit step 1 + security test.
- **Responsive regressions** hide actions. Mitigation: manual mobile test of full sale flow.
- **Trial reveals workflow gaps** → scope creep. Mitigation: log issues for Phase 2; only fix security/correctness bugs now (YAGNI).

## Security Considerations

- Final verification that DB-layer security (RLS + security_invoker views + RPC checks) — not UI hiding — is what protects sensitive data. Test by bypassing UI.
- Confirm no service_role key anywhere in client bundle.
- Confirm staff JWT cannot escalate via RPC (role checked inside definer functions).
- Document any residual risks + mitigations in `docs/security-test-checklist.md`.

## Next steps

- On green security test + successful 1-week trial → MVP done. Begin **Product Phase 2** (reports: v_profit/v_revenue_by_seller/v_customer_stats + Tremor charts; PDF/print receipt; staff account-management UI; Excel import). See plan.md Future phases.
