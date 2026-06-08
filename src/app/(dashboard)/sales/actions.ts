"use server";

import { revalidatePath } from "next/cache";
import { requireUser, requireMaster } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { orderSchema, quickCustomerSchema } from "@/lib/validators";

export async function searchCustomerByPhone(phone: string) {
  await requireUser();
  const q = phone.trim();
  if (!q) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("customers")
    .select("id, name, type, phone")
    .ilike("phone", `%${q}%`)
    .limit(8);
  return data ?? [];
}

export async function quickCreateCustomer(input: { name: string; phone: string }) {
  await requireUser();
  const parsed = quickCustomerSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" };
  }
  const supabase = await createClient();
  // type='retail' → RLS cho phép cả staff quick-create.
  const { data, error } = await supabase
    .from("customers")
    .insert({ name: parsed.data.name, phone: parsed.data.phone, type: "retail" })
    .select("id, name, type, phone")
    .single();
  if (error) return { error: error.message };
  return { customer: data };
}

export async function createOrder(input: unknown) {
  await requireUser();
  const parsed = orderSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("post_sale_order", {
    p_order_date: parsed.data.order_date,
    p_customer_id: parsed.data.customer_id,
    p_note: parsed.data.note || null,
    p_items: parsed.data.items, // [{product_id, qty, unit_price, discount}]
  });
  if (error) {
    // dịch lỗi RPC thường gặp sang tiếng Việt
    let msg = error.message;
    if (msg.includes("insufficient stock")) msg = "Không đủ tồn kho cho sản phẩm đã chọn.";
    else if (msg.includes("staff cannot create wholesale"))
      msg = "Nhân viên không được tạo đơn cho đại lý.";
    return { error: msg };
  }
  revalidatePath("/sales");
  revalidatePath("/products");
  return { orderId: data as string };
}

export async function voidOrder(orderId: string) {
  await requireMaster();
  const supabase = await createClient();
  const { error } = await supabase.rpc("void_sale_order", { p_order_id: orderId });
  if (error) return { error: error.message };
  revalidatePath("/sales");
  revalidatePath(`/sales/${orderId}`);
  revalidatePath("/products");
  revalidatePath("/debt");
  return { ok: true };
}
