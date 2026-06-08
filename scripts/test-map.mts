// Unit test cho logic parse thuần (client-only): chạy bằng `npx tsx scripts/test-map.mts`
import { mapRowsToProducts } from "../src/lib/product-import.ts";

const results: { n: string; c: boolean }[] = [];
const ok = (n: string, c: boolean, d = "") => {
  results.push({ n, c });
  console.log(`${c ? "✅" : "❌"} ${n}${d ? ` — ${d}` : ""}`);
};

// Header tiếng Việt có dấu + alias + 'đ' + dòng trống + thiếu mã + trùng + active
const raw = [
  { "Mã": "XE-001", "Tên sản phẩm": "Xe A", "Giá bán": 1000000, "Tồn tối thiểu": 2, "Đang bán": "có" },
  { "ma": "PK-001", "ten": "Phụ kiện B", "gia": "500000", "min": 5, "active": "không" }, // alias + active=false
  { "Mã": "", "Tên sản phẩm": "Thiếu mã" }, // invalid: thiếu mã
  { "Mã": "XE-001", "Tên sản phẩm": "Trùng" }, // dup trong file
  { "Mã": "", "Tên sản phẩm": "" }, // dòng trống → bỏ qua
  { "Mã": "XE-EXIST", "Tên sản phẩm": "Đã có trong DB", "Giá bán": 9 }, // update
];

const res = mapRowsToProducts(raw, ["xe-exist"]);

ok("Đếm hợp lệ = 3 (XE-001, PK-001, XE-EXIST)", res.validCount === 3, `valid=${res.validCount}`);
ok("Đếm lỗi = 2 (thiếu mã + trùng)", res.invalidCount === 2, `invalid=${res.invalidCount}`);
ok("Bỏ qua dòng trống (tổng rows = 5, không phải 6)", res.rows.length === 5, `rows=${res.rows.length}`);
ok("newCount=2, updateCount=1", res.newCount === 2 && res.updateCount === 1, `new=${res.newCount}, upd=${res.updateCount}`);

const pk = res.rows.find((r) => r.data?.code === "PK-001");
ok("Alias header (ma/ten/gia/min) map đúng", !!pk && pk.data!.list_price === 500000, `price=${pk?.data?.list_price}`);
ok("active='không' → false", pk?.data?.active === false, `active=${pk?.data?.active}`);

const xe = res.rows.find((r) => r.data?.code === "XE-001");
ok("Header có dấu 'Mã/Giá bán' map đúng", !!xe && xe.data!.list_price === 1000000);
ok("Mã đã có trong DB → isUpdate=true", res.rows.find((r) => r.data?.code === "XE-EXIST")?.isUpdate === true);
ok("Dòng trùng mã trong file → báo lỗi", res.rows.some((r) => r.error === "Trùng mã trong file"));

const passed = results.filter((r) => r.c).length;
console.log(`\n===== ${passed}/${results.length} PASS =====`);
if (passed !== results.length) process.exitCode = 1;
else console.log("🎉 Logic parse Excel ĐẠT.");
