// Verify TỰ ĐỘNG: chạy luồng thật + kiểm bảo mật (gọi API trực tiếp như checklist).
// Chạy SAU db-setup + create-users:  node scripts/verify-security.mjs
import { createClient } from "@supabase/supabase-js";
import WebSocket from "ws";
import { config } from "dotenv";
globalThis.WebSocket ??= WebSocket; // Node 20 chưa có WebSocket toàn cục
config({ path: ".env.local" });

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SVC = process.env.SUPABASE_SERVICE_ROLE_KEY;
const PWD = process.env.TEST_USER_PASSWORD;
const MASTER = process.env.TEST_MASTER_EMAIL;
const STAFF = process.env.TEST_STAFF_EMAIL;

if ([URL, ANON, SVC, PWD, MASTER, STAFF].some((v) => !v || String(v).includes("YOUR-") || String(v).includes("your-"))) {
  console.error("❌ Thiếu biến trong .env.local (URL/ANON/SERVICE_ROLE/TEST_*).");
  process.exit(1);
}

const results = [];
const ok = (name, cond, detail = "") => {
  results.push({ name, pass: !!cond, detail });
  console.log(`${cond ? "✅" : "❌"} ${name}${detail ? ` — ${detail}` : ""}`);
};
const errMsg = (e) => (e?.message || "").toLowerCase();
const ts = Date.now();

function anon() {
  return createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
}
async function signIn(email) {
  const c = anon();
  const { error } = await c.auth.signInWithPassword({ email, password: PWD });
  if (error) throw new Error(`Đăng nhập ${email} thất bại: ${error.message}`);
  return c;
}
const admin = createClient(URL, SVC, { auth: { persistSession: false, autoRefreshToken: false } });

async function getProduct(id) {
  const { data } = await admin.from("products").select("stock_qty, avg_cost").eq("id", id).single();
  return data;
}

try {
  const master = await signIn(MASTER);
  const staff = await signIn(STAFF);

  // ===== SETUP (master): tạo SP + nhập 2 lô để test bình quân gia quyền =====
  const code = `VERIFY-${ts}`;
  const { data: prod, error: pErr } = await master
    .from("products")
    .insert({ code, name: "SP kiểm thử", list_price: 3000000, min_stock: 2 })
    .select("id")
    .single();
  if (pErr) throw new Error(`Tạo SP lỗi: ${pErr.message}`);
  const pid = prod.id;

  await master.rpc("post_goods_receipt", {
    p_receipt_date: null, p_note: "lô 1",
    p_items: [{ product_id: pid, qty: 10, cost_price: 1000000 }],
  });
  let p = await getProduct(pid);
  ok("Nhập lô 1: stock=10, avg_cost=1.000.000", p.stock_qty === 10 && Number(p.avg_cost) === 1000000, `stock=${p.stock_qty}, avg=${p.avg_cost}`);

  await master.rpc("post_goods_receipt", {
    p_receipt_date: null, p_note: "lô 2",
    p_items: [{ product_id: pid, qty: 10, cost_price: 2000000 }],
  });
  p = await getProduct(pid);
  ok("Nhập lô 2: bình quân gia quyền → stock=20, avg_cost=1.500.000", p.stock_qty === 20 && Number(p.avg_cost) === 1500000, `stock=${p.stock_qty}, avg=${p.avg_cost}`);

  // khách lẻ + đại lý
  const { data: cr } = await master.from("customers").insert({ name: `Lẻ ${ts}`, type: "retail", phone: `09${ts}`.slice(0, 10) }).select("id").single();
  const { data: cw } = await master.from("customers").insert({ name: `Đại lý ${ts}`, type: "wholesale", phone: `08${ts}`.slice(0, 10) }).select("id").single();

  // ===== STAFF =====
  // bán lẻ → OK
  const { data: staffOrderId, error: soErr } = await staff.rpc("post_sale_order", {
    p_order_date: null, p_customer_id: cr.id, p_note: "đơn staff",
    p_items: [{ product_id: pid, qty: 5, unit_price: 3000000, discount: 0 }],
  });
  ok("Staff bán lẻ → tạo đơn OK", !soErr && staffOrderId, soErr?.message || `order=${staffOrderId}`);
  p = await getProduct(pid);
  ok("Bán xong trừ kho: 20→15", p.stock_qty === 15, `stock=${p.stock_qty}`);
  const { data: snap } = await admin.from("order_items").select("cost_at_sale, line_total").eq("order_id", staffOrderId).single();
  ok("Snapshot cost_at_sale=1.500.000, line_total=15.000.000", Number(snap.cost_at_sale) === 1500000 && Number(snap.line_total) === 15000000, `cost=${snap.cost_at_sale}, total=${snap.line_total}`);

  // bán buôn → CHẶN
  const { error: wErr } = await staff.rpc("post_sale_order", {
    p_order_date: null, p_customer_id: cw.id, p_note: "x",
    p_items: [{ product_id: pid, qty: 1, unit_price: 1, discount: 0 }],
  });
  ok("Staff bán ĐẠI LÝ → bị chặn", errMsg(wErr).includes("wholesale"), wErr?.message);

  // chỉ thấy đơn của mình
  const { data: staffOrders } = await staff.from("orders").select("id, seller_id");
  const staffUid = (await staff.auth.getUser()).data.user.id;
  ok("Staff chỉ thấy đơn của mình", (staffOrders ?? []).every((o) => o.seller_id === staffUid) && staffOrders.length >= 1, `thấy ${staffOrders?.length} đơn`);

  // payments ẩn
  const { data: pay } = await staff.from("payments").select("*");
  ok("Staff KHÔNG thấy payments (công nợ)", (pay ?? []).length === 0);

  // v_profit / v_customer_balance / v_customer_stats master-only
  const { data: vp } = await staff.from("v_profit").select("*");
  ok("Staff v_profit → rỗng", (vp ?? []).length === 0);
  const { data: vb } = await staff.from("v_customer_balance").select("*");
  ok("Staff v_customer_balance → rỗng", (vb ?? []).length === 0);
  const { data: vs } = await staff.from("v_customer_stats").select("*");
  ok("Staff v_customer_stats → rỗng", (vs ?? []).length === 0);

  // view bán hàng KHÔNG có cột nhạy cảm
  const { data: sell } = await staff.from("v_sellable_products").select("*").limit(1);
  ok("v_sellable_products KHÔNG có avg_cost", sell?.[0] ? !("avg_cost" in sell[0]) : true);
  const { data: so } = await staff.from("v_staff_orders").select("*").limit(1);
  ok("v_staff_orders KHÔNG có cost_at_sale/profit", so?.[0] ? !("cost_at_sale" in so[0]) && !("profit" in so[0]) : true);

  // staff không nhập hàng
  const { error: grErr } = await staff.rpc("post_goods_receipt", { p_receipt_date: null, p_note: "x", p_items: [{ product_id: pid, qty: 1, cost_price: 1 }] });
  ok("Staff post_goods_receipt → bị chặn", errMsg(grErr).includes("forbidden") || errMsg(grErr).includes("master"), grErr?.message);

  // staff quick-create khách lẻ OK, đại lý bị chặn
  const { error: rcErr } = await staff.from("customers").insert({ name: `QC ${ts}`, type: "retail", phone: "0900000001" });
  ok("Staff tạo khách LẺ → OK", !rcErr, rcErr?.message);
  const { error: wcErr } = await staff.from("customers").insert({ name: `QCW ${ts}`, type: "wholesale", phone: "0900000002" });
  ok("Staff tạo khách ĐẠI LÝ → bị chặn", !!wcErr, wcErr ? "đã chặn" : "LỌT!");

  // rủi ro tồn dư (thông tin): staff đọc avg_cost qua base products?
  const { data: rawAvg } = await staff.from("products").select("avg_cost").eq("id", pid).limit(1);
  const leaked = rawAvg?.[0] && rawAvg[0].avg_cost != null;
  console.log(`${leaked ? "⚠️ " : "✅"} [Rủi ro tồn dư] Staff đọc products.avg_cost qua base table: ${leaked ? "CÓ (đã ghi nhận trong checklist, chấp nhận cho MVP)" : "không"}`);

  // ===== MASTER =====
  const { data: masterOrders } = await master.from("orders").select("id");
  ok("Master thấy TẤT CẢ đơn (gồm đơn staff)", (masterOrders ?? []).some((o) => o.id === staffOrderId));

  // thu tiền đơn staff (đủ tiền) → công nợ về 0
  const { error: payErr } = await master.from("payments").insert({ customer_id: cr.id, order_id: staffOrderId, payment_date: new Date().toISOString().slice(0, 10), amount: 15000000, method: "tiền mặt" });
  ok("Master ghi thanh toán → OK", !payErr, payErr?.message);
  const { data: bal } = await master.from("v_customer_balance").select("balance").eq("customer_id", cr.id).single();
  ok("Công nợ khách lẻ về 0 sau thanh toán đủ", Number(bal.balance) === 0, `balance=${bal.balance}`);

  // bán quá tồn → chặn
  const { error: osErr } = await master.rpc("post_sale_order", { p_order_date: null, p_customer_id: cr.id, p_note: "x", p_items: [{ product_id: pid, qty: 9999, unit_price: 1, discount: 0 }] });
  ok("Bán quá tồn → bị chặn (rollback)", errMsg(osErr).includes("insufficient"), osErr?.message);

  // void đơn ĐÃ có thanh toán → chặn
  const { error: vErr1 } = await master.rpc("void_sale_order", { p_order_id: staffOrderId });
  ok("Hủy đơn đã có thanh toán → bị chặn", errMsg(vErr1).includes("payment"), vErr1?.message);

  // void đơn CHƯA thanh toán → hoàn kho
  const { data: order2 } = await master.rpc("post_sale_order", { p_order_date: null, p_customer_id: cr.id, p_note: "để hủy", p_items: [{ product_id: pid, qty: 2, unit_price: 3000000, discount: 0 }] });
  p = await getProduct(pid); const beforeVoid = p.stock_qty; // 15 - 2 = 13
  const { error: vErr2 } = await master.rpc("void_sale_order", { p_order_id: order2 });
  p = await getProduct(pid);
  ok("Hủy đơn chưa thanh toán → hoàn kho", !vErr2 && p.stock_qty === beforeVoid + 2, vErr2?.message || `stock ${beforeVoid}→${p.stock_qty}`);

  // ===== TỔNG KẾT =====
  const passed = results.filter((r) => r.pass).length;
  console.log(`\n===== KẾT QUẢ: ${passed}/${results.length} PASS =====`);
  const failed = results.filter((r) => !r.pass);
  if (failed.length) {
    console.log("❌ FAIL:");
    failed.forEach((r) => console.log(`   - ${r.name} (${r.detail})`));
    process.exitCode = 1;
  } else {
    console.log("🎉 Toàn bộ kiểm thử bảo mật + nghiệp vụ ĐẠT.");
  }
} catch (e) {
  console.error("\n❌ Lỗi chạy verify:", e.message);
  process.exitCode = 1;
}
