"use server";

import { revalidatePath } from "next/cache";
import { requireMaster } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { paymentSchema } from "@/lib/validators";
import type { ActionResult } from "@/lib/types";

export async function recordPayment(input: unknown): Promise<ActionResult> {
  await requireMaster();
  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("payments").insert({
    customer_id: parsed.data.customer_id,
    order_id: parsed.data.order_id || null,
    payment_date: parsed.data.payment_date,
    amount: parsed.data.amount,
    method: parsed.data.method || null,
    note: parsed.data.note || null,
  });
  if (error) return { error: error.message };
  revalidatePath("/payments");
  revalidatePath("/debt");
  return { ok: true };
}
