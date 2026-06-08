"use server";

import { revalidatePath } from "next/cache";
import { requireMaster } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { productSchema, type ProductInput } from "@/lib/validators";
import { z } from "zod";
import type { ActionResult } from "@/lib/types";

function parse(formData: FormData) {
  return productSchema.safeParse({
    code: formData.get("code"),
    name: formData.get("name"),
    list_price: formData.get("list_price"),
    min_stock: formData.get("min_stock"),
    active: formData.get("active") === "on" || formData.get("active") === "true",
  });
}

export async function createProduct(
  _prev: ActionResult | undefined,
  formData: FormData,
): Promise<ActionResult> {
  await requireMaster();
  const parsed = parse(formData);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" };
  }
  const supabase = await createClient();
  // KHÔNG set stock_qty/avg_cost — do RPC nhập hàng quản lý.
  const { error } = await supabase.from("products").insert({
    code: parsed.data.code,
    name: parsed.data.name,
    list_price: parsed.data.list_price,
    min_stock: parsed.data.min_stock,
    active: parsed.data.active,
  });
  if (error) {
    return {
      error: error.code === "23505" ? "Mã sản phẩm đã tồn tại" : error.message,
    };
  }
  revalidatePath("/products");
  return { ok: true };
}

export async function updateProduct(
  id: string,
  _prev: ActionResult | undefined,
  formData: FormData,
): Promise<ActionResult> {
  await requireMaster();
  const parsed = parse(formData);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" };
  }
  const supabase = await createClient();
  // Chỉ sửa trường mô tả + list_price + min_stock + active. KHÔNG đụng stock_qty/avg_cost.
  const { error } = await supabase
    .from("products")
    .update({
      code: parsed.data.code,
      name: parsed.data.name,
      list_price: parsed.data.list_price,
      min_stock: parsed.data.min_stock,
      active: parsed.data.active,
    })
    .eq("id", id);
  if (error) {
    return {
      error: error.code === "23505" ? "Mã sản phẩm đã tồn tại" : error.message,
    };
  }
  revalidatePath("/products");
  return { ok: true };
}

export type ImportSummary = {
  error?: string;
  created?: number;
  updated?: number;
  failed?: number;
};

/**
 * Nhập danh mục SP hàng loạt từ Excel (đã parse + validate phía client).
 * Re-validate server-side (không tin client). Upsert theo `code`:
 * mã mới → thêm (tồn=0, giá vốn=0); mã đã có → cập nhật, GIỮ NGUYÊN tồn/giá vốn.
 * KHÔNG đụng stock_qty/avg_cost (chỉ qua phiếu nhập).
 */
export async function importProducts(rows: ProductInput[]): Promise<ImportSummary> {
  await requireMaster();

  const valid = z.array(productSchema).safeParse(rows);
  if (!valid.success) return { error: "Dữ liệu import không hợp lệ" };
  if (valid.data.length === 0) return { error: "Không có dòng hợp lệ để nhập" };

  const supabase = await createClient();
  const codes = valid.data.map((r) => r.code);

  // đếm mới vs cập nhật
  const { data: existing } = await supabase.from("products").select("code").in("code", codes);
  const existingSet = new Set((existing ?? []).map((e) => e.code));

  const payload = valid.data.map((r) => ({
    code: r.code,
    name: r.name,
    list_price: r.list_price,
    min_stock: r.min_stock,
    active: r.active,
  }));

  const { error } = await supabase.from("products").upsert(payload, { onConflict: "code" });
  if (error) return { error: error.message };

  revalidatePath("/products");
  const updated = codes.filter((c) => existingSet.has(c)).length;
  return { created: codes.length - updated, updated, failed: 0 };
}
