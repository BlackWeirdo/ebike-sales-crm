-- ============================================================
-- SEED — dữ liệu mẫu để thử. Chạy SAU 02_01..02_04.
-- Lưu ý: master/staff user tạo qua Dashboard (Auth). Đây chỉ seed danh mục.
-- stock_qty/avg_cost ở đây set thẳng cho TIỆN THỬ (thực tế tăng qua phiếu nhập).
-- ============================================================

insert into public.products (code, name, list_price, avg_cost, stock_qty, min_stock, active) values
  ('XE-001', 'Xe đạp điện VinFast Klara S', 25000000, 19000000, 5, 2, true),
  ('XE-002', 'Xe đạp điện Yadea Oris',       21500000, 16500000, 8, 3, true),
  ('XE-003', 'Xe đạp điện Dibao Nami',       17900000, 13000000, 2, 3, true),   -- low stock
  ('XE-004', 'Xe máy điện Pega Aura',        24900000, 18500000, 0, 2, true),   -- het hang
  ('PK-001', 'Ắc quy 48V 20Ah',               1800000,  1200000, 15, 5, true),
  ('PK-002', 'Sạc 48V chính hãng',             450000,   280000, 30, 10, true),
  ('PK-003', 'Yên xe da cao cấp',              320000,   190000, 3, 5, true),   -- low stock
  ('PK-004', 'Gương chiếu hậu (cặp)',          150000,    80000, 50, 10, true)
on conflict (code) do nothing;

insert into public.customers (name, type, phone, address) values
  ('Khách lẻ - Nguyễn Văn An', 'retail',    '0901234567', '12 Lê Lợi, Q1'),
  ('Khách lẻ - Trần Thị Bình', 'retail',    '0907654321', '34 Hai Bà Trưng, Q3'),
  ('Đại lý Xe Điện Miền Tây',  'wholesale', '0913000111', 'TP Cần Thơ'),
  ('Đại lý Phú Cường',         'wholesale', '0922000222', 'TP Biên Hòa')
on conflict do nothing;

-- ============================================================
-- Tạo staff mẫu: trên Dashboard → Auth → Add user (email+pass),
-- rồi chèn profile (thay <UUID>):
--   insert into public.profiles (id, full_name, role)
--   values ('<UUID-staff>', 'Nhân viên A', 'staff');
-- ============================================================
