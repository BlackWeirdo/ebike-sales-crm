/**
 * Đọc + kiểm tra biến môi trường Supabase.
 * Kiểm tra LÚC GỌI (runtime), không throw lúc import → `next build` không vỡ
 * khi .env.local còn placeholder.
 */
function read(name: string): string {
  const v = process.env[name] ?? "";
  if (!v || v.includes("YOUR-PROJECT-REF") || v === "your-anon-public-key") {
    throw new Error(
      `Thiếu biến môi trường ${name}. Hãy điền giá trị thật vào .env.local (Supabase Dashboard → Project Settings → API).`,
    );
  }
  return v;
}

export function supabaseEnv() {
  return {
    url: read("NEXT_PUBLIC_SUPABASE_URL"),
    anonKey: read("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  };
}
