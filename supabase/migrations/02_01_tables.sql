-- ============================================================
-- 02_01 — 8 BẢNG (profiles ở 01). Idempotent (create if not exists).
-- Nguyên tắc: tiền = numeric; line_total = generated; không xóa cứng.
-- ============================================================

-- KHÁCH HÀNG ------------------------------------------------
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null default 'retail' check (type in ('retail','wholesale')),
  phone text,
  address text,
  created_at timestamptz not null default now()
);
create index if not exists customers_phone_idx on public.customers (phone);

-- SẢN PHẨM (stock_qty + avg_cost + min_stock NẰM TRÊN products) ---
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  list_price numeric(14,2) not null default 0,
  avg_cost   numeric(14,2) not null default 0,   -- giá vốn bình quân (chỉ master)
  stock_qty  integer not null default 0 check (stock_qty >= 0),
  min_stock  integer not null default 0 check (min_stock >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- PHIẾU NHẬP ------------------------------------------------
create table if not exists public.goods_receipts (
  id uuid primary key default gen_random_uuid(),
  receipt_no text not null unique,
  receipt_date date not null default current_date,
  note text,
  created_at timestamptz not null default now()
);
create table if not exists public.goods_receipt_items (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.goods_receipts(id) on delete cascade,
  product_id uuid not null references public.products(id),
  qty integer not null check (qty > 0),
  cost_price numeric(14,2) not null check (cost_price >= 0)
);
create index if not exists gri_receipt_idx on public.goods_receipt_items (receipt_id);
create index if not exists gri_product_idx on public.goods_receipt_items (product_id);

-- ĐƠN HÀNG --------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no text not null unique,
  order_date date not null default current_date,
  customer_id uuid not null references public.customers(id),
  seller_id   uuid not null references public.profiles(id),
  status text not null default 'posted' check (status in ('posted','void')),
  note text,
  created_at timestamptz not null default now()
);
create index if not exists orders_seller_idx on public.orders (seller_id);
create index if not exists orders_customer_idx on public.orders (customer_id);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.products(id),
  qty integer not null check (qty > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  discount numeric(5,2) not null default 0 check (discount >= 0 and discount <= 100),
  cost_at_sale numeric(14,2) not null default 0,   -- snapshot giá vốn lúc bán
  line_total numeric(14,2) generated always as
    (round(qty * unit_price * (1 - discount/100), 0)) stored
);
create index if not exists oi_order_idx on public.order_items (order_id);
create index if not exists oi_product_idx on public.order_items (product_id);

-- THANH TOÁN (order_id NULLABLE = thanh toán cấp tài khoản/đại lý) ---
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id),
  order_id uuid references public.orders(id),
  payment_date date not null default current_date,
  amount numeric(14,2) not null check (amount > 0),
  method text,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists payments_customer_idx on public.payments (customer_id);
create index if not exists payments_order_idx on public.payments (order_id);
