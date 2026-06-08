# Checklist chạy thử 1 tuần (dữ liệu thật)

> Mục tiêu: xác nhận app thay được Excel, số liệu khớp thực tế, staff không thấy dữ liệu nhạy cảm. Hết tuần 0 sai lệch → MVP đạt.

## Trước khi bắt đầu
- [ ] Đã tạo project Supabase, chạy đủ migrations 01 → 02_04 + seed (xem README / onboarding).
- [ ] Tạo 1 user `master` + ≥1 user `staff` (Dashboard → Auth), đã chèn profile tương ứng.
- [ ] `.env.local` điền đúng URL + anon key; `npm run dev` chạy được, đăng nhập OK.
- [ ] Nhập tồn kho đầu kỳ thật qua **Phiếu nhập** (không sửa tay stock).

## Hằng ngày (cả tuần)
- [ ] Nhân viên tạo đơn bán lẻ thật trên điện thoại (kiểm < 2 phút/đơn 5 dòng).
- [ ] Master tạo đơn đại lý + ghi nhận thanh toán (đơn lẻ A + cấp tài khoản B).
- [ ] Nhập hàng mới khi có lô về → kiểm giá vốn bình quân cập nhật đúng.
- [ ] Cuối ngày: đối chiếu tồn kho app vs đếm thực tế (phải khớp).

## Đối chiếu (giữa & cuối tuần)
- [ ] Công nợ từng đại lý trên app == sổ Excel cũ.
- [ ] Doanh thu theo nhân viên (đơn lẻ) hợp lý.
- [ ] Tổng tiền đơn == tay tính (số nguyên đồng, có chiết khấu).
- [ ] Thử hủy 1 đơn ghi nhầm (master) → kho hoàn lại đúng; thử hủy đơn đã thu tiền → bị chặn.

## Kiểm bảo mật (bắt buộc — staff)
- [ ] Đăng nhập = staff: KHÔNG thấy menu Sản phẩm/Nhập hàng/Khách hàng/Thanh toán/Công nợ.
- [ ] Staff chỉ thấy đơn của mình; không thấy giá vốn/lợi nhuận ở đơn.
- [ ] Chạy `docs/security-test-checklist.md` (gọi API trực tiếp) → tất cả xanh.

## Ghi nhận vấn đề
- [ ] Lỗi/khó dùng → ghi lại, phân loại: (a) bảo mật/sai số → sửa NGAY; (b) tiện ích → để Phase 2.
- [ ] Hết tuần: 0 sai lệch công nợ/tồn/lợi nhuận → ✅ MVP đạt → chuyển Phase 2 (báo cáo + in phiếu + UI tài khoản + import Excel).
