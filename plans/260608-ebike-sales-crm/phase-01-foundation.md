# Phase 01 — Foundation

## Context links

- Parent plan: [plan.md](./plan.md)
- Dependencies: none (first phase). Blocks: all subsequent phases.
- Research: [researcher-02-nextjs-stack.md](./research/researcher-02-nextjs-stack.md) (scaffold, folder structure, @supabase/ssr clients), [researcher-01-supabase-security.md](./research/researcher-01-supabase-security.md) §5 (middleware, getUser).
- Spec: `d:/CRM/docs/brainstorm-sales-crm.md` §2, §4 (profiles), §8.3.

## Overview

- **Date:** 2026-06-08
- **Description:** Scaffold Next.js+TS+Tailwind app, wire Supabase (`@supabase/ssr` server/client/middleware), login page, `profiles` table (role), middleware route protection + role-based redirect, base layout/nav. Foundation only — no domain features.
- **Priority:** Critical (blocks everything)
- **Implementation status:** Not started
- **Review status:** Pending

## Key Insights

- Use `@supabase/ssr` (NOT deprecated auth-helpers). Three clients: server, browser, middleware. (research-02 §1-2)
- ALWAYS `supabase.auth.getUser()` on server (revalidates token). NEVER `getSession()` server-side. (research-01 §5)
- Middleware refreshes token on every request + guards routes. Role-redirect lives in protected layout, not middleware (middleware uses anon Edge runtime; keep it to auth check + token refresh).
- `profiles.id = auth.users.id`. Role queried from `profiles` in RLS later (Phase 02). Here we only create the table + a fetch helper.
- KISS: no signup page (accounts created via Supabase dashboard). Login only.

## Requirements

**Functional**
- User can log in with email+password; bad creds show error.
- Authenticated user hitting `/` or any `(dashboard)` route stays; unauthenticated redirected to `/login`.
- Logged-in user redirected away from `/login`.
- Role fetched after login; `master` → `/` dashboard, `staff` → `/sales` (sales-first). (Full role nav in Phase 05; here just basic split.)
- Logout works.

**Non-functional**
- Responsive shell (mobile-first). Vietnamese labels. VND/date formatters available in `lib/format.ts`.
- TypeScript strict. Env vars validated at startup.

## Architecture

```
Browser ──login form (client)──> Supabase Auth ──sets cookies──┐
                                                                v
middleware.ts (every request): getUser() refresh + redirect if no session
                                                                v
(dashboard)/layout.tsx (server): getUser() + fetch profile.role ──> render nav by role
```

- Route groups: `(auth)` for login, `(dashboard)` for protected app.
- `lib/supabase/{server,client,middleware}.ts` centralize client creation.
- `lib/auth.ts`: `getCurrentProfile()` server helper → `{id, full_name, role, active}` or null.

## Related code files (to create)

- `d:/CRM/package.json`, `tsconfig.json`, `next.config.ts`, `tailwind` config — via create-next-app
- `d:/CRM/.env.local` (+ `.env.example`) — Supabase URL + anon key
- `d:/CRM/middleware.ts` — token refresh + route guard
- `d:/CRM/src/lib/supabase/server.ts` — `createClient()` (server, cookies)
- `d:/CRM/src/lib/supabase/client.ts` — `createClient()` (browser)
- `d:/CRM/src/lib/supabase/middleware.ts` — `updateSession(request)`
- `d:/CRM/src/lib/auth.ts` — `getCurrentProfile()`
- `d:/CRM/src/lib/format.ts` — `formatVND()`, `formatDate()`
- `d:/CRM/src/lib/types.ts` — `Profile`, `Role` types (DB types added Phase 02)
- `d:/CRM/src/app/layout.tsx` — root layout (html/body, fonts)
- `d:/CRM/src/app/(auth)/login/page.tsx` — login page (server) + `login-form.tsx` (client)
- `d:/CRM/src/app/(auth)/login/actions.ts` — `login()` server action
- `d:/CRM/src/app/(dashboard)/layout.tsx` — protected layout + nav (role-aware)
- `d:/CRM/src/app/(dashboard)/page.tsx` — dashboard home placeholder
- `d:/CRM/src/app/(dashboard)/sales/page.tsx` — placeholder (staff landing)
- `d:/CRM/src/components/nav.tsx`, `d:/CRM/src/components/logout-button.tsx`
- `d:/CRM/src/components/ui/*` — shadcn (button, input, label, card, sonner)

## Implementation Steps

1. **Scaffold** (run in `d:/CRM`):
   ```bash
   npx create-next-app@latest . --typescript --tailwind --app --src-dir --import-alias "@/*"
   npm install @supabase/supabase-js @supabase/ssr
   npx shadcn@latest init
   npx shadcn@latest add button input label card sonner
   ```
2. **Env**: create `.env.local` with `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (from Supabase dashboard → Project Settings → API). Add `.env.example` (no secrets). Ensure `.env.local` in `.gitignore`.
3. **Supabase clients** (`src/lib/supabase/`):
   - `server.ts`: `createServerClient(url, anon, { cookies: { getAll, setAll } })` using `cookies()` from `next/headers` (await it — Next 15).
   - `client.ts`: `createBrowserClient(url, anon)`.
   - `middleware.ts`: `updateSession(request)` per research-01 §5 — creates response, server client wired to `request.cookies` + `response.cookies`, calls `await supabase.auth.getUser()`, returns `{ response, user }`.
4. **middleware.ts** (root): call `updateSession`. If no user AND path not `/login` → redirect `/login`. If user AND path `/login` → redirect `/`. Matcher excludes `_next/static`, `_next/image`, `favicon.ico`, public assets.
5. **profiles table** — run SQL in Supabase SQL editor (full RLS in Phase 02; minimal here):
   ```sql
   create table public.profiles (
     id uuid primary key references auth.users(id) on delete cascade,
     full_name text not null,
     role text not null check (role in ('master','staff')),
     active boolean not null default true,
     created_at timestamptz not null default now()
   );
   alter table public.profiles enable row level security;
   create policy "own profile read" on public.profiles
     for select to authenticated using (id = auth.uid());
   ```
   Create 1 master user via dashboard (Auth → Add user), then insert matching profile row with role='master'.
6. **lib/auth.ts** — `getCurrentProfile()`: server client → `getUser()`; if user, select profile by id; return typed profile or null.
7. **login** — `login-form.tsx` (client): email+password inputs, calls `login` server action; show error via `sonner`. `actions.ts` `login(formData)`: server client `signInWithPassword`; on error return `{error}`; on success `redirect('/')`.
8. **(dashboard)/layout.tsx** (server): `const profile = await getCurrentProfile()`; if `!profile || !profile.active` → `redirect('/login')`. Render `<Nav role={profile.role} />` + children. (Role-based redirect: if staff hits a master-only route, Phase 05 adds per-route guards; here nav just hides links.)
9. **Nav + logout**: links — master: Dashboard, Sản phẩm, Nhập hàng, Khách hàng, Đơn hàng, Công nợ; staff: Bán hàng (orders), (placeholders for now). `logout-button.tsx`: client, calls server action `signOut` → `redirect('/login')`.
10. **format.ts**: `formatVND` (Intl `vi-VN`, currency VND, maximumFractionDigits 0), `formatDate` (dd/mm/yyyy via `vi-VN`).
11. **Smoke test**: `npm run dev` → unauth redirect to login → login as master → land dashboard → logout → back to login.

## Todo list

- [ ] Scaffold Next.js + Tailwind + shadcn, install supabase libs
- [ ] `.env.local` + `.env.example`, verify gitignore
- [ ] server/client/middleware supabase clients
- [ ] root `middleware.ts` route guard + token refresh
- [ ] `profiles` table + minimal RLS + 1 master user/profile
- [ ] `lib/auth.ts` getCurrentProfile
- [ ] login page + form + login/signOut server actions
- [ ] protected `(dashboard)/layout.tsx` with role-aware nav
- [ ] dashboard + sales placeholder pages
- [ ] `lib/format.ts` VND + date helpers
- [ ] smoke test login/redirect/logout

## Success Criteria

- Unauth user cannot reach any `(dashboard)` route (server-enforced, not just hidden link).
- Login/logout works; wrong password shows VN error.
- Master lands dashboard; staff lands sales (basic split).
- `getUser()` used everywhere server-side; no `getSession()` in server code.
- App responsive on mobile width (360px).

## Risk Assessment

- **Cookie/SSR misconfig** (most common @supabase/ssr bug) → blank session. Mitigation: copy clients verbatim from research-01 §5; test token refresh by reloading after login.
- **Next 15 async `cookies()`** → must `await`. Mitigation: TS will flag.
- **Env vars missing in prod** → defer (Vercel later); document in `.env.example`.

## Security Considerations

- Only anon key in client/env (never service_role in app). Service_role only for one-off seed scripts, kept out of repo.
- `getUser()` revalidates against Auth server (research-01 §5) — trustworthy for guards.
- Real authorization is DB-layer (Phase 02). UI nav hiding is convenience only; do NOT treat as security.
- `profiles` RLS already on so a logged-in user reads only own profile.

## Next steps

- Proceed to **Phase 02** (schema, views, RLS, RPC) — the security core every later phase trusts. Do not build domain CRUD before 02 passes its security test.
