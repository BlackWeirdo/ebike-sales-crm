import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

/**
 * Lấy profile của user đang đăng nhập (server-side).
 * Dùng getUser() (revalidate token) — KHÔNG dùng getSession().
 * Trả null nếu chưa đăng nhập hoặc không có profile.
 */
export async function getCurrentProfile(): Promise<Profile | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, role, active, created_at")
    .eq("id", user.id)
    .single();

  return (profile as Profile) ?? null;
}

/** Chặn route: yêu cầu đã đăng nhập + active. Trả profile hoặc redirect /login. */
export async function requireUser(): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile || !profile.active) redirect("/login");
  return profile;
}

/** Chặn route master-only: staff bị đẩy về /sales. */
export async function requireMaster(): Promise<Profile> {
  const profile = await requireUser();
  if (profile.role !== "master") redirect("/sales");
  return profile;
}
