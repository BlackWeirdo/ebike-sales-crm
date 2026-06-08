# Research Report: Supabase Security & Data-Integrity Patterns (Next.js CRM)

**Date:** 2026-06-08 | **Target:** Next.js App Router + Supabase (Postgres) | **Scope:** 2-5 users, 2 roles (master | staff)

---

## 1. RBAC with Supabase: Role Storage & JWT Claims

### Pattern
Store roles in `profiles` table, linked to `auth.users.id`. Query role in RLS policies using `auth.uid()` + join to profiles **OR** store role in custom JWT claims via auth hook.

### Current Best Practice (2025-2026)
**Recommended:** Query `profiles` table in policies (simpler, no hooks needed). For high-performance scenarios, custom JWT claims via Supabase auth hook reduce DB hits.

```sql
-- profiles table
CREATE TABLE profiles (
  id UUID REFERENCES auth.users(id) PRIMARY KEY,
  role TEXT CHECK (role IN ('master', 'staff')),
  created_at TIMESTAMP DEFAULT NOW()
);

-- Usage in policy: join to check role
SELECT ... FROM orders WHERE seller_id = auth.uid();
-- For role-aware query: subquery approach
SELECT * FROM orders 
WHERE (SELECT role FROM profiles WHERE id = auth.uid()) = 'master' 
   OR seller_id = auth.uid();
```

### Citation
[Supabase RLS Docs](https://supabase.com/docs/guides/auth/row-level-security) | [Server-Side Auth Guide](https://supabase.com/docs/guides/auth/server-side/nextjs)

**Recommendation:** Use profiles table queries (no hooks). Add index on `profiles.id` & `profiles.role` for policy speed.

---

## 2. Row-Level Security Policies: Staff vs Master Pattern

### Pattern
RLS adds WHERE clause to queries. Four policy types: SELECT (USING), INSERT (WITH CHECK), UPDATE (USING + WITH CHECK), DELETE (USING).

### Staff-Only & Master-All Pattern
```sql
-- Enable RLS
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;

-- SELECT: staff see only own, master sees all
CREATE POLICY "select_orders"
  ON orders FOR SELECT
  USING (
    (SELECT role FROM profiles WHERE id = auth.uid()) = 'master'
    OR seller_id = auth.uid()
  );

-- INSERT: only authenticated users can insert, owned by inserter
CREATE POLICY "insert_orders"
  ON orders FOR INSERT
  WITH CHECK (seller_id = auth.uid());

-- UPDATE: can only update own, master can update any
CREATE POLICY "update_orders"
  ON orders FOR UPDATE
  USING (
    (SELECT role FROM profiles WHERE id = auth.uid()) = 'master'
    OR seller_id = auth.uid()
  )
  WITH CHECK (seller_id = auth.uid());

-- DELETE: staff can't delete, master can
CREATE POLICY "delete_orders"
  ON orders FOR DELETE
  USING (
    (SELECT role FROM profiles WHERE id = auth.uid()) = 'master'
  );
```

### Citation
[RLS Policy Types](https://supabase.com/docs/guides/database/postgres/row-level-security)

**Recommendation:** Always specify role with `TO authenticated` for performance. Index policy-referenced columns (seller_id, profile.id, role).

---

## 3. Column Hiding: Security-Definer Views vs Column GRANTs

### The Challenge
RLS is row-level only. Hiding columns (e.g., cost_price, profit margin) from staff requires a different layer.

### Three Approaches

#### A. Security-Definer Views (Recommended for Supabase)
Create a view that selects only safe columns. **Important:** In Postgres 15+, views bypass RLS by default. Use `SECURITY INVOKER = ON` to respect RLS.

```sql
-- Base table
CREATE TABLE products (
  id UUID PRIMARY KEY,
  name TEXT,
  cost_price DECIMAL,
  selling_price DECIMAL,
  profit DECIMAL GENERATED ALWAYS AS (selling_price - cost_price) STORED
);

-- Safe view for staff (security invoker = RLS respected)
CREATE VIEW products_safe AS
  SELECT id, name, selling_price FROM products;

ALTER VIEW products_safe SET (security_invoker = ON);

-- Grant view access
GRANT SELECT ON products_safe TO authenticated;
REVOKE SELECT ON products TO authenticated;
```

#### B. Postgres Column-Level GRANTs
Restrict column access per role. **Caveat:** Requires explicit schema management; less flexible than views.

```sql
-- Revoke all, then grant only safe columns
REVOKE ALL ON products FROM authenticated;
GRANT SELECT (id, name, selling_price) ON products TO authenticated;
```

#### C. Separate Tables
Create `products_public` (no costs), use RLS + JOINs. **Pro:** Cleaner schema. **Con:** Data duplication, sync complexity.

### Current Best Practice (2025-2026)
**Security-definer views with `SECURITY INVOKER = ON`** (Postgres 15+, all modern Supabase instances). Combines view simplicity with RLS respect.

### Citation
[Column-Level Security](https://supabase.com/docs/guides/database/postgres/column-level-security) | [Postgres 15 Release Notes](https://www.postgresql.org/docs/15/release-15.html) | [Supabase 2025 Security Retro](https://supabase.com/blog/supabase-security-2025-retro)

**Recommendation:** Use security-invoker views for staff product visibility. Do NOT rely on views without security_invoker—they bypass RLS entirely and expose sensitive columns.

---

## 4. Transactional Stock + Weighted-Average-Cost Updates

### Pattern
Implement atomic stock decrement + cost snapshot via security-definer Postgres function (RPC), guarded by row locking & check constraints.

```sql
-- Stock table
CREATE TABLE inventory (
  id UUID PRIMARY KEY,
  product_id UUID NOT NULL,
  quantity INT CHECK (quantity >= 0),
  avg_cost DECIMAL,
  UNIQUE(product_id)
);

-- Atomic function: decrement stock, return cost snapshot
CREATE OR REPLACE FUNCTION decrement_stock_atomic(
  p_product_id UUID,
  p_qty INT
)
RETURNS TABLE (success BOOL, avg_cost DECIMAL, msg TEXT)
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cost DECIMAL;
  v_new_qty INT;
BEGIN
  -- Row-level lock ensures atomic read-modify-write
  SELECT avg_cost, quantity INTO v_cost, v_new_qty
  FROM inventory
  WHERE product_id = p_product_id
  FOR UPDATE;

  IF v_new_qty IS NULL THEN
    RETURN QUERY SELECT FALSE, NULL::DECIMAL, 'Product not found';
    RETURN;
  END IF;

  IF v_new_qty < p_qty THEN
    RETURN QUERY SELECT FALSE, NULL::DECIMAL, 'Insufficient stock';
    RETURN;
  END IF;

  -- Update & snapshot cost
  UPDATE inventory
  SET quantity = quantity - p_qty
  WHERE product_id = p_product_id;

  RETURN QUERY SELECT TRUE, v_cost, 'Decremented';
END;
$$;

-- Grant RPC access
GRANT EXECUTE ON FUNCTION decrement_stock_atomic TO authenticated;
```

### Client Call
```typescript
const { data, error } = await supabase.rpc('decrement_stock_atomic', {
  p_product_id: productId,
  p_qty: qty
});
```

### Concurrency Guarantee
- **`FOR UPDATE`** locks row, prevents concurrent oversell
- **CHECK constraint** `quantity >= 0` backup protection
- Function execution is atomic transaction within Postgres

### Citation
[Supabase Database Functions](https://supabase.com/docs/guides/database/functions) | [Postgres Transactions](https://www.postgresql.org/docs/15/tutorial-transactions.html)

**Recommendation:** Always use `FOR UPDATE` in security-definer functions for concurrent stock ops. Set `search_path` explicitly to prevent privilege escalation. Test with `pgbench` or load test for concurrency edge cases.

---

## 5. Next.js App Router + Supabase Auth: Current Pattern (2025-2026)

### Recommended Stack
Use **@supabase/ssr** package (replaces deprecated auth-helpers). Middleware handles token refresh; server components use `getUser()`.

```typescript
// middleware.ts
import { createServerClient } from '@supabase/ssr'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({
    request: { headers: request.headers }
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        }
      }
    }
  )

  // Refresh token (getUser revalidates on Auth server)
  await supabase.auth.getUser()

  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico).*)'
  ]
}
```

```typescript
// app/dashboard/page.tsx (Server Component)
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

export default async function Dashboard() {
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          )
        }
      }
    }
  )

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return <div>Not authenticated</div>

  return <div>Welcome, {user.email}</div>
}
```

### Key Security Notes
- **Always use `getUser()`** on server (revalidates token on Auth server, safe)
- **Never trust `getSession()`** in server code (doesn't revalidate, token may be expired)
- Middleware refreshes token automatically; Server Components don't re-refresh unnecessarily

### Citation
[Creating SSR Client](https://supabase.com/docs/guides/auth/server-side/creating-a-client) | [Server-Side Auth Next.js](https://supabase.com/docs/guides/auth/server-side/nextjs) | [Advanced Guide](https://supabase.com/docs/guides/auth/server-side/advanced-guide)

**Recommendation:** Use @supabase/ssr (not auth-helpers). Call `getUser()` in server actions for role checks. Store role in `profiles` table, fetch on auth in server component.

---

## Summary Table

| Topic | Recommended Pattern | Key Gotcha |
|-------|---------------------|-----------|
| RBAC | profiles table + auth.uid() join in policy | No JWT hooks needed for small team |
| RLS | USING for SELECT/DELETE, WITH CHECK for INSERT/UPDATE | Always index policy columns |
| Column Hiding | Security-invoker views (Postgres 15+) | Views bypass RLS unless `security_invoker = ON` |
| Stock Atomicity | Security-definer function with FOR UPDATE lock | Check constraints as backup; test concurrency |
| Next.js Auth | @supabase/ssr + middleware + getUser() | getSession() unsafe on server; always use getUser() |

---

## Unresolved Questions

1. **Custom JWT hooks**: Supabase docs mention auth hooks for custom JWT claims but don't detail performance impact vs profiles table queries in RLS policies. When does JWT approach become necessary? (Likely: queries >1000s rows with role-based filtering; not applicable for 2-5 users.)
2. **Event Triggers for auto-RLS**: Supabase 2025 added Event Triggers. Best practice for auto-enabling RLS on all new tables via migrations vs manual setup?
3. **Column GRANT vs View performance**: No benchmark data found comparing column-level GRANTs vs views with security_invoker in Supabase. Which scales better to 100+ tables?
4. **Weighted-average-cost updates**: Example shown uses single-product lock. Pattern for bulk operations (e.g., recount cost for 50 products) without deadlock?

---

## References

- [Supabase RLS Docs](https://supabase.com/docs/guides/auth/row-level-security)
- [Supabase Column-Level Security](https://supabase.com/docs/guides/database/postgres/column-level-security)
- [Supabase Server-Side Auth (Next.js)](https://supabase.com/docs/guides/auth/server-side/nextjs)
- [Supabase Creating SSR Client](https://supabase.com/docs/guides/auth/server-side/creating-a-client)
- [Supabase Database Functions](https://supabase.com/docs/guides/database/functions)
- [Supabase Security 2025 Retro](https://supabase.com/blog/supabase-security-2025-retro)
- [PostgreSQL 15 Release Notes](https://www.postgresql.org/docs/15/release-15.html)
