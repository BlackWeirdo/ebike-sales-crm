# Quản lý bán hàng — Xe đạp điện

App web quản lý **bán hàng + công nợ + tồn kho + giá vốn** cho cửa hàng phân phối xe đạp điện. Thay thế Excel.

**Stack:** Next.js 15 (App Router, TS) · Tailwind v4 + shadcn/ui · Supabase (Postgres + Auth, `@supabase/ssr`).
**Vai trò:** `master` (chủ — toàn quyền) · `staff` (nhân viên — chỉ bán lẻ, không thấy giá vốn/lợi nhuận/công nợ).

---

## Cài đặt nhanh (lần đầu)

### 1. Tạo project Supabase (miễn phí)
1. Vào https://supabase.com → New project (nhớ mật khẩu DB).
2. Vào **Project Settings → API**, copy:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`

### 2. Điền biến môi trường
Mở `.env.local`, dán 2 giá trị trên vào (thay placeholder).

### 3. Chạy SQL (Supabase Dashboard → SQL Editor), **theo đúng thứ tự**:
```
supabase/migrations/01_profiles.sql
supabase/migrations/02_01_tables.sql
supabase/migrations/02_02_views.sql
supabase/migrations/02_03_rls.sql
supabase/migrations/02_04_rpc.sql
supabase/seed.sql            (dữ liệu mẫu — tùy chọn)
```

### 4. Tạo tài khoản
1. **Dashboard → Authentication → Add user** → tạo email + mật khẩu cho CHỦ.
2. Copy `User UID` vừa tạo, chạy trong SQL Editor:
   ```sql
   insert into public.profiles (id, full_name, role)
   values ('<UID-vừa-copy>', 'Chủ cửa hàng', 'master');
   ```
3. (Tùy chọn) Lặp lại cho nhân viên với `role = 'staff'`.

### 5. Chạy app
```bash
npm install
npm run dev
```
Mở http://localhost:3000 → đăng nhập bằng tài khoản chủ.

---

## Lệnh

| Lệnh | Việc |
|------|------|
| `npm run dev` | Chạy dev server |
| `npm run build` | Build production |
| `npm run typecheck` | Kiểm tra kiểu TypeScript |
| `npm run lint` | ESLint |

---

## Nguyên tắc bất biến (KHÔNG vi phạm)

- Thành tiền / công nợ / lợi nhuận **tự tính** (SQL view + cột generated) — không nhập tay.
- Giá vốn = **bình quân gia quyền**, cập nhật khi nhập; snapshot `cost_at_sale` lúc bán.
- Tồn kho + giá vốn **chỉ** thay đổi qua RPC (`post_goods_receipt`, `post_sale_order`, `void_sale_order`) — atomic, chặn âm kho.
- Mã đơn/phiếu **tự sinh** trong RPC (`DH-`/`PN-YYYYMMDD-NNNNNN`).
- Không xóa cứng đơn → hủy = `status='void'` (hoàn kho, chặn nếu đã có thanh toán).
- **Bảo mật ở tầng DB** (RLS + view `security_invoker`), KHÔNG dựa vào ẩn UI.

## Cấu trúc

```
src/
  app/(auth)/login        đăng nhập
  app/(dashboard)/        khu vực sau đăng nhập (middleware bảo vệ)
    sales/ products/ goods-receipts/ customers/ payments/ debt/
  lib/                    supabase clients, auth, format, validators, types
  components/             nav, data-table, *-form, ui/ (shadcn)
supabase/migrations/      schema, views, RLS, RPC (chạy theo số thứ tự)
supabase/seed.sql         dữ liệu mẫu
docs/                     brainstorm, security-test-checklist, trial-checklist
plans/260608-ebike-sales-crm/   kế hoạch 5 phase
```

## Kiểm thử bảo mật & chạy thử
- `docs/security-test-checklist.md` — chạy bằng token staff, gọi API trực tiếp.
- `docs/trial-checklist.md` — quy trình chạy thử 1 tuần dữ liệu thật.

## Phase tiếp theo (chưa làm)
Báo cáo (lợi nhuận, doanh thu theo NV, thống kê khách) + biểu đồ · in phiếu PDF · UI quản lý tài khoản · import Excel danh mục. Xem `plans/260608-ebike-sales-crm/plan.md`.
