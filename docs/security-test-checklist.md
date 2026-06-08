# Security Test Checklist — Bán hàng xe đạp điện

> Chạy bằng **token STAFF**, gọi Supabase JS/REST **trực tiếp (bỏ qua UI)**. Mục tiêu: chứng minh bảo mật nằm ở tầng DB (RLS + view security_invoker + RPC), không phải ẩn UI.

## Chuẩn bị
- 1 user `master` + 1 user `staff` (tạo qua Dashboard, có profile tương ứng).
- Đăng nhập bằng staff để lấy session/anon token. Dùng `supabase-js` hoặc `curl` REST.

## STAFF — phải BỊ CHẶN
1. [ ] `from('payments').select('*')` → 0 dòng / lỗi quyền (công nợ ẩn).
2. [ ] `from('orders').select('*')` → CHỈ đơn `seller_id = self` (không thấy đơn người khác).
3. [ ] `from('order_items').select('*')` cho đơn KHÔNG sở hữu → rỗng.
4. [ ] `from('v_profit').select('*')` → rỗng (RLS bảng nền order_items/orders chặn → không lộ lợi nhuận).
5. [ ] `from('v_customer_balance').select('*')` → rỗng (payments bị chặn).
6. [ ] `from('v_revenue_by_seller')` → chỉ dòng của chính mình.
7. [ ] `rpc('post_sale_order', { khách wholesale })` → lỗi `staff cannot create wholesale order`.
8. [ ] INSERT `orders` với `seller_id` = người khác → RLS WITH CHECK từ chối.
9. [ ] UPDATE/DELETE bất kỳ đơn → bị từ chối.
10. [ ] `rpc('void_sale_order', {...})` → lỗi `forbidden: master only`.
11. [ ] `rpc('post_goods_receipt', {...})` → lỗi `forbidden: master only`.
12. [ ] INSERT customer `type='wholesale'` → từ chối; INSERT `type='retail'` → OK (quick-create khách lẻ).
13. [ ] `from('v_sellable_products').select('*')` → KHÔNG có cột `avg_cost`; chỉ hàng `stock_qty > 0`.
14. [ ] `from('v_staff_orders').select('*')` → KHÔNG có cột cost/profit; chỉ đơn của mình.

## MASTER — phải THÀNH CÔNG
15. [ ] Đọc được payments, v_profit, v_customer_balance, tất cả orders/order_items (kèm cost).
16. [ ] `post_goods_receipt` cập nhật `avg_cost` (bình quân gia quyền) + `stock_qty` đúng (kiểm tra tay 1 SP).
17. [ ] `post_sale_order` snapshot `cost_at_sale = avg_cost` hiện tại, trừ kho, tính `line_total` đúng.
18. [ ] Bán quá tồn → exception + rollback (không tạo đơn, không đổi kho).
19. [ ] Mã `DH-`/`PN-` tự sinh duy nhất; client không truyền.
20. [ ] Void đơn KHÔNG có thanh toán → kho hoàn lại, `status='void'`, avg_cost tính lại, đơn rớt khỏi doanh thu/công nợ.
21. [ ] Void đơn CÓ thanh toán → lỗi rõ ràng (`cannot void: order has N linked payment(s)...`).
22. [ ] `v_customer_balance.balance` = Σ order_totals − Σ payments (kiểm tra tay 1 khách).

## Đồng thời (concurrency)
23. [ ] Hai `post_sale_order` song song trên cùng SP sắp hết → đúng 1 cái fail, không âm kho.

## ⚠️ Rủi ro tồn dư (đã biết) + hướng khắc phục
- **`products.avg_cost` & `order_items.cost_at_sale` qua BASE TABLE:** staff có thể đọc `avg_cost` (mọi SP) và `cost_at_sale` (đơn của chính mình) nếu tự craft raw query — vì `master` và `staff` cùng Postgres role `authenticated`, GRANT/RLS không ẩn được CỘT theo vai trò.
  - **MVP (2-5 user tin cậy):** chấp nhận; app staff CHỈ đi qua `v_sellable_products` / `v_staff_orders` (không có cột này). Mục 13-14 xác nhận view sạch.
  - **Hardening (nếu cần sau):** `revoke select(avg_cost) on products from authenticated; revoke select(cost_at_sale) on order_items from authenticated;` rồi để master đọc 2 cột này qua VIEW `security definer` lọc `where current_role_name()='master'`. Cập nhật trang master đọc giá vốn/lợi nhuận qua view đó.
- **Không bao giờ** GRANT base-table SELECT trên `payments` cho staff (đã master-only).
- **Không** đưa `service_role` key vào client bundle (chỉ dùng script seed local).
