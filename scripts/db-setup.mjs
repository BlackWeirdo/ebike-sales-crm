// Chạy toàn bộ migration + seed lên DB Supabase (cloud) theo đúng thứ tự.
// Dùng: node scripts/db-setup.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import pg from "pg";
import { config } from "dotenv";
config({ path: ".env.local" });

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

const FILES = [
  "supabase/migrations/01_profiles.sql",
  "supabase/migrations/02_01_tables.sql",
  "supabase/migrations/02_02_views.sql",
  "supabase/migrations/02_03_rls.sql",
  "supabase/migrations/02_04_rpc.sql",
  "supabase/seed.sql",
];

const url = process.env.SUPABASE_DB_URL;
if (!url || url.includes("YOUR-")) {
  console.error("❌ Thiếu SUPABASE_DB_URL trong .env.local (Settings → Database → Connection string).");
  process.exit(1);
}

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });

try {
  await client.connect();
  console.log("✅ Kết nối DB OK\n");
  for (const f of FILES) {
    const sql = readFileSync(join(root, f), "utf8");
    process.stdout.write(`▶ ${f} ... `);
    await client.query(sql);
    console.log("OK");
  }
  console.log("\n🎉 Đã chạy xong toàn bộ migrations + seed.");
} catch (e) {
  console.error("\n❌ Lỗi:", e.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
