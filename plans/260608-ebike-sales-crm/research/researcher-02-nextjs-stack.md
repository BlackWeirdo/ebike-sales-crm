# Research Report: Next.js + Supabase + TypeScript Stack (2025-2026)

**Date**: June 8, 2026  
**Target Audience**: Beginner-ish developer building small e-bikes CRM  
**Stack**: Next.js App Router + Supabase + TypeScript  
**Localization**: Vietnamese (VND, dd/mm/yyyy)

---

## Executive Summary

For a small CRUD sales app, use **create-next-app** with features-based folder structure (`(features)` route groups, private `_components` folders). Supabase auth via `@supabase/ssr` w/ Server Components + Server Actions for mutations (KISS principle). **shadcn/ui + Tailwind v4** for beginner-friendly forms/tables—zero config. **Tremor** (Recharts wrapper) for dashboards. **Browser CSS @media print** for receipts (simplest, no PDF lib). All official docs exist; no experimental tech needed.

---

## 1. Project Scaffolding & Structure

### Setup
```bash
npx create-next-app@latest ebike-crm --typescript --tailwind
cd ebike-crm
npm install @supabase/supabase-js @supabase/ssr
```

### Folder Structure (Features-Based)
```
src/
├── app/
│   ├── (auth)/
│   │   ├── login/page.tsx
│   │   └── signup/page.tsx
│   ├── (dashboard)/
│   │   ├── layout.tsx          # Protected layout
│   │   ├── page.tsx            # Dashboard home
│   │   └── sales/
│   │       ├── page.tsx        # Sales list
│   │       ├── [id]/page.tsx   # Sales detail
│   │       └── new/page.tsx    # Create sale
│   ├── layout.tsx
│   ├── page.tsx
│   └── api/
│       └── supabase-route.ts   # Auth callback
├── components/
│   ├── _ui/                    # shadcn/ui radix components
│   │   ├── button.tsx
│   │   ├── dialog.tsx
│   │   └── form.tsx
│   └── _sales/                 # Feature-specific
│       ├── sales-table.tsx
│       └── sale-form.tsx
├── lib/
│   ├── supabase/
│   │   ├── server.ts           # createServerClient for actions
│   │   ├── client.ts           # createBrowserClient for UI
│   │   └── middleware.ts       # Token refresh
│   ├── utils.ts
│   └── types.ts
├── hooks/
│   └── use-user.ts             # Auth context (optional)
└── env.local.example
```

**Why this structure:**
- Route groups `(auth)` / `(dashboard)` organize without URL changes
- Private `_components`, `_ui` folders keep internal files hidden
- `lib/supabase/` centralizes auth client setup (critical for SSR)
- Feature folders (`_sales/`) stay near their routes

**Citation**: [Next.js Project Structure Docs](https://nextjs.org/docs/app/getting-started/project-structure)

---

## 2. Data Fetching & Mutations

### Server Components (Reads)
```tsx
// app/(dashboard)/sales/page.tsx
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

export default async function SalesPage() {
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll() },
        setAll(cookiesToSet) { 
          cookiesToSet.forEach(({ name, value }) => 
            cookieStore.set(name, value)
          )
        },
      },
    }
  )
  
  const { data: sales } = await supabase
    .from('sales')
    .select('*')
    .order('created_at', { ascending: false })
  
  return <SalesTable sales={sales} />
}
```

### Server Actions (Mutations)
```tsx
// lib/actions/sales.ts
'use server'

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'

export async function createSale(formData: FormData) {
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), /* ... */ } }
  )
  
  const { error } = await supabase.from('sales').insert({
    amount: parseFloat(formData.get('amount') as string),
    customer_name: formData.get('customer_name'),
    created_at: new Date(),
  })
  
  if (error) throw error
  revalidatePath('/sales')
}
```

### Client Component (Forms with State)
```tsx
// components/_sales/sale-form.tsx
'use client'

import { createSale } from '@/lib/actions/sales'
import { Button } from '@/components/_ui/button'

export function SaleForm() {
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    await createSale(formData)
    e.currentTarget.reset()
  }
  
  return (
    <form onSubmit={handleSubmit}>
      {/* Form fields */}
      <Button type="submit">Create Sale</Button>
    </form>
  )
}
```

**Pattern Decision**:
- **Server Components** for data fetching (no JS shipped to browser, instant page load)
- **Server Actions** for mutations (handle DB queries server-side, auto-revalidate)
- **Client Components** only for interactive forms, dialogs, state (minimal JS)

**Citation**: [Supabase Server-Side Auth for Next.js](https://supabase.com/docs/guides/auth/server-side/nextjs)

---

## 3. UI Component Library

### Recommendation: shadcn/ui + Tailwind CSS v4

**Setup** (zero-config for Next.js 15):
```bash
npx shadcn-ui@latest init
npx shadcn-ui@latest add button form input table dialog
```

**Why for beginners:**
- Copy-paste components (no npm dependency hell)
- Built on Radix (accessible primitives)
- Tailwind v4 token theming (no config file needed)
- Extensive form examples w/ React Hook Form
- Tables via TanStack React Table (production-ready)

### Vietnamese Localization

**Date Formatting** (dd/mm/yyyy):
```tsx
const formatVietDate = (date: Date) => 
  new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
```

**Currency** (VND):
```tsx
const formatVND = (amount: number) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  }).format(amount)
```

**Citation**: [shadcn/ui Next.js Installation](https://ui.shadcn.com/docs/installation/next)  
[Tailwind v4 shadcn/ui Docs](https://ui.shadcn.com/docs/tailwind-v4)

---

## 4. Dashboard Charts

### Recommendation: Tremor (Recharts wrapper)

**Why Tremor > Recharts for beginners:**
- Pre-styled dashboard components (no styling headache)
- Tremor blocks library (copy-paste dashboard templates)
- Tailwind integrated, dark mode built-in
- Acquired by Vercel (actively maintained 2025+)
- Works seamlessly w/ shadcn/ui + Tailwind

**Setup**:
```bash
npm install @tremor/react recharts
```

**Example** (Revenue Dashboard):
```tsx
// app/(dashboard)/page.tsx
'use client'

import { AreaChart, BarChart, Card, Title } from '@tremor/react'
import { useEffect, useState } from 'react'

export default function Dashboard() {
  const [sales, setSales] = useState([])
  
  useEffect(() => {
    // Fetch via Server Component or API route
  }, [])
  
  return (
    <div className="grid gap-4">
      <Card>
        <Title>Revenue (VND)</Title>
        <AreaChart
          data={sales}
          index="date"
          categories={['revenue']}
          valueFormatter={(v) => new Intl.NumberFormat('vi-VN', {
            style: 'currency',
            currency: 'VND'
          }).format(v)}
        />
      </Card>
    </div>
  )
}
```

**Citation**: [Tremor Docs](https://www.tremor.so/)  
[Tremor Next.js Install](https://www.tremor.so/docs/getting-started/installation/next)

---

## 5. Invoice/Receipt PDF

### Recommendation: Browser CSS @media print (simplest)

**Why** (for a small shop):
- No extra library dependency
- Use existing HTML/React components
- Users print → save as PDF natively
- Fastest path to MVP

**Implementation**:
```tsx
// components/_sales/receipt.tsx
export function Receipt({ sale }: { sale: Sale }) {
  return (
    <div className="receipt">
      <div className="print:text-center print:font-bold print:text-lg">
        E-Bikes Sale Receipt
      </div>
      
      <table className="w-full mt-4 print:text-sm">
        <tr>
          <td>Order ID:</td>
          <td>{sale.id}</td>
        </tr>
        <tr>
          <td>Customer:</td>
          <td>{sale.customer_name}</td>
        </tr>
        <tr>
          <td>Amount:</td>
          <td>{formatVND(sale.amount)}</td>
        </tr>
      </table>
      
      <button 
        onClick={() => window.print()}
        className="print:hidden mt-4"
      >
        Print Receipt
      </button>
    </div>
  )
}
```

**CSS** (global):
```css
@media print {
  body { margin: 0; }
  .print\:hidden { display: none !important; }
  .no-print { display: none !important; }
}
```

**Alternative** (if styled PDFs needed): **react-pdf** for code-driven layouts, but adds complexity. Not recommended for MVP.

**Citation**: [PDF4.dev: PDF Generation in Next.js](https://pdf4.dev/blog/pdf-generation-nextjs)

---

## Recommendations Summary

| Topic | Choice | Why |
|-------|--------|-----|
| **Scaffolding** | `create-next-app` + features-based folders | Official, zero config, scalable |
| **Auth/Data** | `@supabase/ssr` + Server Components + Server Actions | Official SSR pattern, secure token handling |
| **UI Library** | shadcn/ui + Tailwind v4 | Copy-paste, beginner-friendly, accessible |
| **Charts** | Tremor | Pre-styled, dashboard-ready, maintained by Vercel |
| **Receipts** | CSS @media print | Simplest, no library, native browser print-to-PDF |

---

## Setup Checklist (Quick Start)

```bash
# 1. Init project
npx create-next-app@latest --typescript --tailwind

# 2. Add Supabase
npm install @supabase/supabase-js @supabase/ssr

# 3. Add UI
npx shadcn-ui@latest init
npx shadcn-ui@latest add button form input table

# 4. Add charts (optional, if dashboard needed)
npm install @tremor/react recharts

# 5. Create env.local
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
```

---

## Unresolved Questions

1. **Real-time updates**: Should sales list auto-refresh when new sales added (via Supabase realtime)? Needs client-side subscription pattern (defer to Phase 2).
2. **Mobile responsiveness**: Confirmed shadcn/ui is mobile-ready, but specific gesture handling (swipe, tap) not covered in this research.
3. **Offline-first sync**: Should app work offline w/ local DB? Out of scope for MVP (server-first is fine).
4. **Payment gateway integration**: Supabase + Stripe/Momo? Not in current scope; add in Phase 2.
5. **Multi-user concurrency**: Conflict resolution when two users edit same sale? RLS policies needed (out of scope).

---

**Report Generated**: June 8, 2026  
**Model**: Haiku 4.5  
**Sources**:
- [Next.js Project Structure](https://nextjs.org/docs/app/getting-started/project-structure)
- [Supabase SSR Client Setup](https://supabase.com/docs/guides/auth/server-side/creating-a-client)
- [Supabase Auth for Next.js](https://supabase.com/docs/guides/auth/server-side/nextjs)
- [shadcn/ui Installation](https://ui.shadcn.com/docs/installation/next)
- [Tremor Documentation](https://www.tremor.so/)
- [PDF Generation in Next.js](https://pdf4.dev/blog/pdf-generation-nextjs)
