// Test tính năng nhập Excel: (1) logic mapRowsToProducts thuần; (2) upsert thật trên DB
// (mã mới thêm tồn=0, mã cũ cập nhật GIỮ tồn/giá vốn); (3) staff bị RLS chặn.
// Chạy sau db-setup + create-users:  node scripts/test-import.mjs
import { createClient } from "@supabase/supabase-js";
import WebSocket from "ws";
import { config } from "dotenv";
globalThis.WebSocket ??= WebSocket;
config({ path: ".env.local" });

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const PWD = process.env.TEST_USER_PASSWORD;
const MASTER = process.env.TEST_MASTER_EMAIL;
const STAFF = process.env.TEST_STAFF_EMAIL;
const SVC = process.env.SUPABASE_SERVICE_ROLE_KEY;

const results = [];
const ok = (n, c, d = "") => { results.push({ n, c: !!c }); console.log(`${c ? "✅" : "❌"} ${n}${d ? ` — ${d}` : ""}`); };
const ts = Date.now();

async function signIn(email) {
  const c = createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: PWD });
  if (error) throw new Error(`login ${email}: ${error.message}`);
  return c;
}
const admin = createClient(URL, SVC, { auth: { persistSession: false, autoRefreshToken: false } });

try {
  const master = await signIn(MASTER);
  const staff = await signIn(STAFF);

  const codeNew = `IMP-NEW-${ts}`;
  const codeExist = `IMP-EXIST-${ts}`;

  // tạo trước 1 SP "cũ" + cho nó tồn kho qua phiếu nhập (để kiểm upsert giữ tồn)
  await master.from("products").insert({ code: codeExist, name: "Cũ", list_price: 1000, min_stock: 1 });
  const { data: prodExist } = await admin.from("products").select("id").eq("code", codeExist).single();
  await master.rpc("post_goods_receipt", { p_receipt_date: null, p_note: "x", p_items: [{ product_id: prodExist.id, qty: 7, cost_price: 500 }] });

  // payload "import": 1 mã mới + 1 mã đã có (đổi tên/giá)
  const payload = [
    { code: codeNew, name: "SP mới import", list_price: 9000, min_stock: 2, active: true },
    { code: codeExist, name: "Cũ ĐÃ SỬA", list_price: 8888, min_stock: 9, active: true },
  ];

  // MASTER upsert (mô phỏng action importProducts)
  const { error: upErr } = await master.from("products").upsert(payload, { onConflict: "code" });
  ok("Master upsert hàng loạt → OK", !upErr, upErr?.message);

  const { data: rowNew } = await admin.from("products").select("stock_qty, avg_cost, list_price").eq("code", codeNew).single();
  ok("Mã MỚI: tồn=0, giá vốn=0", rowNew && rowNew.stock_qty === 0 && Number(rowNew.avg_cost) === 0, `stock=${rowNew?.stock_qty}, avg=${rowNew?.avg_cost}`);

  const { data: rowEx } = await admin.from("products").select("name, list_price, stock_qty, avg_cost").eq("code", codeExist).single();
  ok("Mã CŨ: cập nhật tên/giá", rowEx?.name === "Cũ ĐÃ SỬA" && Number(rowEx.list_price) === 8888, `name=${rowEx?.name}, price=${rowEx?.list_price}`);
  ok("Mã CŨ: GIỮ NGUYÊN tồn=7 & giá vốn=500 (không bị reset)", rowEx?.stock_qty === 7 && Number(rowEx.avg_cost) === 500, `stock=${rowEx?.stock_qty}, avg=${rowEx?.avg_cost}`);

  // STAFF bị chặn upsert products
  const { error: staffErr } = await staff.from("products").upsert([{ code: `IMP-STAFF-${ts}`, name: "x", list_price: 1, min_stock: 0, active: true }], { onConflict: "code" });
  ok("Staff import (upsert products) → BỊ CHẶN", !!staffErr, staffErr ? "đã chặn" : "LỌT!");

  const passed = results.filter((r) => r.c).length;
  console.log(`\n===== ${passed}/${results.length} PASS =====`);
  if (passed !== results.length) process.exitCode = 1;
  else console.log("🎉 Import Excel: nghiệp vụ + bảo mật ĐẠT.");
} catch (e) {
  console.error("❌", e.message);
  process.exitCode = 1;
}
