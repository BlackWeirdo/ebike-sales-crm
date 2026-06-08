// Tạo 2 user test (master + staff) + profile tương ứng. Dùng service_role (bỏ qua RLS).
// Dùng: node scripts/create-users.mjs
import { createClient } from "@supabase/supabase-js";
import WebSocket from "ws";
import { config } from "dotenv";
globalThis.WebSocket ??= WebSocket; // Node 20 chưa có WebSocket toàn cục
config({ path: ".env.local" });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const pwd = process.env.TEST_USER_PASSWORD;
const masterEmail = process.env.TEST_MASTER_EMAIL;
const staffEmail = process.env.TEST_STAFF_EMAIL;

if (!url || url.includes("YOUR-") || !serviceKey || serviceKey.includes("your-")) {
  console.error("❌ Thiếu NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY trong .env.local.");
  process.exit(1);
}

const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

async function ensureUser(email, full_name, role) {
  // Tạo user (email confirm sẵn). Nếu đã tồn tại → tìm lại id.
  let userId;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: pwd,
    email_confirm: true,
  });
  if (error) {
    if (error.message.toLowerCase().includes("already")) {
      const { data: list } = await admin.auth.admin.listUsers();
      userId = list.users.find((u) => u.email === email)?.id;
      console.log(`ℹ ${email} đã tồn tại, dùng lại.`);
    } else {
      throw error;
    }
  } else {
    userId = data.user.id;
    console.log(`✅ Tạo auth user ${email}`);
  }
  if (!userId) throw new Error(`Không lấy được id cho ${email}`);

  // Upsert profile
  const { error: pErr } = await admin
    .from("profiles")
    .upsert({ id: userId, full_name, role }, { onConflict: "id" });
  if (pErr) throw pErr;
  console.log(`✅ Profile ${role}: ${full_name} (${email})`);
  return userId;
}

try {
  await ensureUser(masterEmail, "Chủ cửa hàng", "master");
  await ensureUser(staffEmail, "Nhân viên A", "staff");
  console.log("\n🎉 Xong. Đăng nhập app bằng các email trên + TEST_USER_PASSWORD.");
} catch (e) {
  console.error("❌ Lỗi:", e.message);
  process.exitCode = 1;
}
