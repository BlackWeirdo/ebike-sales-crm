# Brainstorm Summary — App Quản lý Bán hàng & Công nợ (Cửa hàng xe đạp điện)

> Ngày: 2026-06-08 · Loại: Web app nội bộ · Trạng thái: Đã chốt hướng, chờ build Phase 1

---

## 1. Bài toán & Yêu cầu

Cửa hàng **phân phối xe đạp điện** cần app web thay thế Excel để quản lý bán hàng + theo dõi công nợ.

**Bối cảnh đã xác nhận:**
- Người dùng: **2-5 người**, nhập liệu đồng thời.
- Quy mô: **50-300 đơn/tháng**.
- Truy cập: **online, mọi thiết bị** (web responsive, dùng được trên mobile).
- Năng lực: chủ/team **biết code chút ít, đang học** → build cùng Claude Code.
- Khách hàng: **bán lẻ** (trả đứt) + **bán buôn/đại lý** (gối đầu công nợ).

**Trường dữ liệu gốc yêu cầu:** ngày phát sinh đơn, tên đại lý, mã SP, đơn giá, chiết khấu, thành tiền, ngày thanh toán, số tiền thanh toán, công nợ.

**Tính năng mong muốn:** báo cáo & biểu đồ, quản lý tồn kho, in/xuất hóa đơn, nhắc nợ tự động.

---

## 2. Quyết định chốt

| Hạng mục | Quyết định | Lý do |
|----------|-----------|-------|
| Tên đúng | App **Quản lý Bán hàng + Công nợ** (không phải CRM thuần) | Trọng tâm là nghiệp vụ bán hàng & AR, không phải chăm sóc KH |
| Công nghệ | **Supabase (Postgres + Auth) + Next.js** | Miễn phí ở quy mô này, sở hữu lâu dài, học được nghề, Supabase lo phần khó (DB/auth/API), Claude Code dựng cùng |
| Công nợ | **Cả hai**: bán lẻ theo đơn (A), đại lý gối đầu tài khoản (B) | Một schema phục vụ cả hai (xem §4) |
| Cách làm | **Chia 3 Phase**, dùng được sau Phase 1 | YAGNI — tránh làm 4 tính năng cùng lúc rồi bỏ cuộc |

---

## 3. Nguyên tắc thiết kế bắt buộc (đừng vi phạm)

1. **Công nợ KHÔNG nhập tay** → tự tính = `Σ tiền hàng − Σ đã thanh toán`.
2. **Thành tiền KHÔNG nhập tay** → `SL × đơn giá × (1 − chiết khấu%)`.
3. **1 đơn hàng = NHIỀU dòng sản phẩm** → bảng `order_items` riêng.
4. **Snapshot đơn giá vào `order_items`** → đổi giá SP sau này KHÔNG làm sai lịch sử đơn cũ.
5. **Tiền dùng kiểu `numeric`**, không dùng float.
6. **Không xóa cứng đơn** → dùng trạng thái (void/cancel) để giữ lịch sử.
7. **Chiết khấu nhập tay từng dòng đơn** (%) — không gán mặc định theo đại lý.
8. **Tồn kho: app là nguồn DUY NHẤT** → nhập hàng (phiếu nhập) là cách tăng kho, bán hàng trừ kho tự động.
9. **Giá vốn = Bình quân gia quyền.** Nhập hàng → cập nhật `avg_cost`. Bán → snapshot `cost_at_sale` vào dòng đơn. KHÔNG dùng FIFO (over-engineer).
10. **Lợi nhuận tự tính** = thành tiền − (SL × giá vốn lúc bán). Không nhập tay.
11. **2 vai trò: master | staff.** Đơn lẻ gắn `seller_id` = NV bán. Đơn buôn (đại lý) chỉ master tạo.
12. **Bảo mật theo VIEW, không theo giao diện.** Staff chỉ thấy đơn của mình, ẩn giá vốn/lợi nhuận/công nợ qua view + RLS — KHÔNG dựa vào ẩn nút trên UI.
13. **Staff chỉ chọn được hàng CÒN tồn** (view `v_sellable_products`, lọc `stock_qty>0`). Đây là lớp UX; lớp chặn bán quá tồn THẬT nằm ở RPC (chặn tồn âm). Cần cả hai.
14. **Mỗi đơn luôn gắn 1 khách hàng** (`customer_id` bắt buộc). Bán lẻ: tìm khách theo **SĐT**, chưa có thì **tạo nhanh tại màn hình bán** (tên + SĐT) — không bắt vào menu riêng. SĐT = chìa khóa tra cứu & chăm sóc.

---

## 4. Mô hình dữ liệu (8 bảng)

```
profiles (= tài khoản đăng nhập, gắn Supabase auth.users)
- id (= auth user id)
- full_name
- role: master | staff
- active

customers                      products
- id (uuid, pk)                - id (uuid, pk)
- name                         - code (unique)         ← "mã sản phẩm"
- type: retail | wholesale     - name
- phone  ← chìa khóa tra cứu   - list_price            ← "đơn giá" niêm yết (giá bán)
- address
- created_at                   - avg_cost              ← giá vốn bình quân (auto)
                               - stock_qty             ← tồn kho (auto: nhập +, bán −)
                               - min_stock             ← ngưỡng cảnh báo "sắp hết"
                               - active (bool)
                               - created_at

ĐẦU VÀO — NHẬP HÀNG                          ĐẦU RA — BÁN HÀNG
goods_receipts (phiếu nhập)     orders                         order_items
- id (uuid, pk)                 - id (uuid, pk)                - id (uuid, pk)
- receipt_no                    - order_no                     - order_id (fk → orders, cascade)
- receipt_date                  - order_date  ← "ngày phát sinh"- product_id (fk → products)
- note                          - customer_id (fk)             - qty
- created_at                    - seller_id (fk→profiles)      - unit_price   (snapshot giá bán)
                                - status        ← NV nào bán   - discount (%)
                                - note          (chỉ gắn đơn lẻ)
goods_receipt_items             - created_at                   - cost_at_sale (snapshot giá vốn)
- id (uuid, pk)                                                - line_total = qty*unit_price*(1-discount/100)
- receipt_id (fk, cascade)                                     - profit = line_total - qty*cost_at_sale
- product_id (fk)
- qty                           payments
- cost_price  ← giá nhập lô này - id (uuid, pk)
                                - customer_id (fk)         ← BẮT BUỘC
                                - order_id (fk, NULLABLE)  ← set cho bán lẻ (A); null cho gối đầu (B)
                                - payment_date  ← "ngày thanh toán"
                                - amount        ← "số tiền thanh toán"
                                - method, note, created_at
```

**Logic khi GHI phiếu nhập (trong transaction/RPC):** mỗi dòng → cập nhật sản phẩm:
- `avg_cost = (stock_qty×avg_cost + qty×cost_price) / (stock_qty + qty)`  ← bình quân gia quyền
- `stock_qty += qty`

**Logic khi GHI đơn bán (trong transaction/RPC):** mỗi dòng → `cost_at_sale = avg_cost` hiện tại; `stock_qty -= qty` (chặn âm).

**Giá trị tính tự động (qua SQL View — không lưu cứng):**
- `v_order_totals`: tổng tiền mỗi đơn = `Σ line_total`.
- `v_customer_balance`: **công nợ** mỗi khách = `Σ order_totals − Σ payments`.
- `v_profit`: **lợi nhuận** = `Σ (line_total − qty×cost_at_sale)` theo đơn/tháng/sản phẩm. (chỉ master)
- `v_revenue_by_seller`: **doanh thu theo nhân viên** = `Σ order_totals` nhóm theo `seller_id`, **chỉ đơn bán lẻ**, theo tháng.
- `v_customer_stats`: **thống kê theo khách** (nền tảng chăm sóc/khuyến mãi) nhóm theo `customer_id` → số đơn, tổng doanh thu, **tổng lợi nhuận**, ngày mua gần nhất, công nợ hiện tại, loại KH. **Chỉ master** (có lợi nhuận). Dùng để lọc top khách / khách lâu chưa mua.
- `v_staff_orders`: view cho nhân viên — **bỏ cột `cost_at_sale`, `profit`, `avg_cost`**, RLS lọc `seller_id = auth.uid()`.
- `v_sellable_products`: view sản phẩm cho nhân viên — chỉ `stock_qty > 0 AND active`, **bỏ `avg_cost`**, có `stock_qty` (số tồn cụ thể) + cờ `is_low_stock = stock_qty <= min_stock` (tô đỏ cảnh báo). Đây là nguồn để chọn SP khi tạo đơn lẻ.

### Phân quyền (RBAC — 2 vai trò)

| Hành động | master | staff (nhân viên) |
|-----------|:------:|:----------------:|
| Đăng nhập | ✅ | ✅ |
| Xem sản phẩm để bán | tất cả + giá vốn | **chỉ hàng còn tồn** (`v_sellable_products`), ẩn giá vốn |
| Tạo đơn **bán lẻ** | ✅ | ✅ (gắn `seller_id`=mình) |
| Tạo đơn **bán buôn (đại lý)** | ✅ | ❌ |
| Xem đơn | tất cả | **chỉ của mình** |
| Sửa/hủy đơn | ✅ | ❌ |
| Thu tiền / xem công nợ | ✅ | ❌ |
| Nhập hàng, quản sản phẩm | ✅ | ❌ |
| Xem **giá vốn / lợi nhuận** | ✅ | ❌ (ẩn qua view) |
| Báo cáo doanh thu theo NV | ✅ (tất cả) | chỉ của mình |
| Quản tài khoản NV | ✅ | ❌ |

**An toàn:** staff chỉ được cấp quyền trên `v_staff_orders` + bảng cần thiết, KHÔNG truy cập thẳng `orders`/`products`/`payments`. RLS lọc dòng theo `auth.uid()`. Ẩn cột nhạy cảm bằng view, không dựa vào ẩn ở giao diện.

**Vì sao một schema chạy được cả A và B:** công thức công nợ tính theo `customer_id` luôn đúng. Bán lẻ chỉ là trường hợp payment có `order_id` + thường = tiền đơn. Đại lý là payment `order_id`=null. Khác biệt chỉ nằm ở **giao diện**, không ở dữ liệu.

---

## 5. Phân giai đoạn (YAGNI)

| Phase | Nội dung | Kết quả |
|-------|----------|---------|
| **1 — MVP** | **Auth + 2 vai trò (master/staff) + RLS + view ẩn cột nhạy cảm**; CRUD khách hàng/sản phẩm (có `min_stock`); **phiếu nhập hàng** (tăng kho + giá vốn bình quân); tạo đơn nhiều dòng (gắn `seller_id`) → **trừ kho + snapshot giá vốn**; **NV chỉ chọn hàng còn tồn + cảnh báo sắp hết**; thu tiền; **công nợ tự động** | Quản đủ vòng nhập→bán→công nợ + phân quyền + kiểm soát tồn, thay Excel |
| **2** | **Báo cáo thống kê theo khách hàng** (số đơn/doanh thu/lợi nhuận/ngày mua gần nhất — nền chăm sóc); **báo cáo doanh thu theo nhân viên**; **báo cáo lợi nhuận** (lãi/lỗ theo đơn/tháng/SP) + doanh thu + top đại lý + tổng phải thu + biểu đồ; in **phiếu bán hàng đơn giản** (PDF); **UI quản tài khoản NV** + import danh mục Excel (nếu cần) | Nhìn được lãi/lỗ + hiệu suất NV + chân dung khách |
| **3** | **Công cụ chăm sóc/khuyến mãi** (phân nhóm KH, gửi SMS/voucher); **sổ biến động kho** đầy đủ + điều chỉnh/kiểm kê; **nhắc nợ quá hạn** tự động | Tối ưu vận hành + marketing |

⚠️ **Phiếu nhập hàng nằm ở Phase 1** vì app là nguồn tồn kho duy nhất + cần giá vốn để tính lợi nhuận → đây là cách hợp lệ để cộng kho (không phải "điều chỉnh thủ công"). 
⚠️ **Import Excel:** KHÔNG làm UI ở Phase 1. Setup ban đầu nạp danh mục 1 lần bằng SQL/CSV. UI import để Phase 2, chỉ làm nếu thực sự thiếu (build cho "xịn" tốn công hơn tưởng). 
⚠️ **Tạo tài khoản NV:** Phase 1 tạo qua **Supabase Dashboard thủ công** (master tạo hộ) → khỏi build UI quản tài khoản. UI để Phase 2.

---

## 6. Rủi ro & Cách giảm thiểu

| Rủi ro | Mức | Giảm thiểu |
|--------|-----|------------|
| **Ẩn cột giá vốn/lợi nhuận khỏi staff** (RLS chỉ lọc dòng, không lọc cột) | **Cao** | Staff truy cập qua **view `v_staff_orders`** đã bỏ cột nhạy cảm + RLS lọc `seller_id`; KHÔNG cấp quyền bảng gốc. Đây là phần dễ sai nhất |
| Người học bị kẹt khi build RBAC/RLS | Cao | Chỉ **2 vai trò** (master/staff), đừng thêm. Claude Code viết policy + view sẵn. Tạo tài khoản qua Dashboard ở P1 |
| Staff thấy dữ liệu nhạy cảm do quên chặn ở backend | Cao | Bảo mật ở tầng DB (RLS+view), KHÔNG dựa vào ẩn nút UI (anon key gọi thẳng API được) |
| Sai lệch công nợ | Cao→Thấp | Tính bằng view, KHÔNG nhập tay (đã chốt) |
| Đổi giá SP làm sai đơn/lợi nhuận cũ | Trung | Snapshot `unit_price` + `cost_at_sale` vào `order_items` |
| Giá vốn tính sai (thứ tự nhập/bán) | Cao | Bình quân gia quyền, cập nhật trong transaction; KHÔNG dùng FIFO |
| Tồn kho âm / sai khi nhiều người ghi đồng thời | Cao | Trừ kho + cập nhật giá vốn trong **transaction/RPC** (ngay Phase 1, không để Phase 3) |
| Chiết khấu %/số tiền lẫn lộn, làm tròn | Trung | Chốt: chiết khấu theo **%**; quy tắc làm tròn VND rõ ràng |
| Người học bị kẹt khi viết RPC/transaction | Trung | Claude Code viết sẵn function; người dùng học dần |
| Chi phí Supabase khi lớn | Thấp | Free tier dư ở quy mô 300 đơn/tháng |

---

## 7. Tiêu chí thành công

- Thay thế hoàn toàn Excel cho việc nhập hàng, bán hàng & tra công nợ.
- Nhập 1 đơn 5 dòng < **2 phút**.
- Tra công nợ 1 đại lý < **5 giây**.
- **0 sai lệch** công nợ, tồn kho, lợi nhuận (vì auto-tính từ giao dịch gốc).
- Xem được **lãi/lỗ** theo tháng & theo sản phẩm.
- Biết **doanh thu từng nhân viên** (đơn bán lẻ) theo tháng.
- Nhân viên **chỉ chọn được hàng còn tồn**, thấy số lượng còn lại + cảnh báo sắp hết → không bán nhầm hàng đã hết.
- Lọc nhanh **top khách / khách lâu chưa mua** (theo doanh thu, lợi nhuận, ngày mua gần nhất) → làm cơ sở chăm sóc, khuyến mãi.
- **Nhân viên KHÔNG xem được** giá vốn/lợi nhuận/công nợ/đơn của người khác (kiểm chứng bằng cách gọi API trực tiếp).
- 2-5 người dùng đồng thời không xung đột (tồn kho không âm/sai).

---

## 8. Bước tiếp theo

1. ✅ Nghiệp vụ đã chốt: chiết khấu **nhập tay từng đơn**; tồn kho **app là nguồn duy nhất**; **phiếu nhập hàng + giá vốn bình quân + lợi nhuận tự tính**; không quản NCC; **2 vai trò master/staff, đơn lẻ gắn seller_id, staff chỉ thấy đơn mình & ẩn giá vốn/lợi nhuận/công nợ, chỉ master sửa/hủy**; hóa đơn **mẫu phiếu bán hàng đơn giản**.
2. Tạo project Supabase + dựng schema §4 (**8 bảng**) + seed danh mục 1 lần qua SQL/CSV. Viết **2 RPC transaction** (ghi phiếu nhập; ghi đơn bán). Viết **RLS policy + view `v_staff_orders` + `v_sellable_products`** (ẩn cột nhạy cảm, lọc hàng còn tồn + cờ sắp hết).
3. Scaffold Next.js + Supabase Auth + middleware chặn route theo vai trò. Tạo 1 tài khoản master + vài staff qua Dashboard.
4. Build màn hình Phase 1 theo thứ tự: Sản phẩm → **Phiếu nhập hàng** → Khách hàng → Tạo đơn bán (gắn người bán) → Thu tiền → Bảng công nợ. Phân nhánh giao diện theo vai trò.
5. **Test bảo mật:** đăng nhập staff, thử gọi API đọc giá vốn/đơn người khác → phải bị chặn.
6. Dùng thử 1 tuần với dữ liệu thật trước khi làm Phase 2.

---

## 9. Phương án đã loại (để tham khảo)

- **Airtable (no-code):** nhanh (vài ngày) nhưng tốn phí theo user, in PDF yếu, không sở hữu/không học được nghề. → Loại vì ưu tiên sở hữu lâu dài + học.
- **Google Sheets / AppSheet:** Sheets làm DB kém khi nhiều người ghi đồng thời + 300 đơn/tháng; quan hệ dữ liệu & báo cáo hạn chế. → Loại.
- **Full custom (Next.js + Postgres tự host + Prisma):** kiểm soát tối đa nhưng quá sức cho người đang học + phải tự lo hạ tầng/auth. → Loại, Supabase là điểm cân bằng tốt hơn.
