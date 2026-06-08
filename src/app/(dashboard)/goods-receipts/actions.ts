"use server";

import { revalidatePath } from "next/cache";
import { requireMaster } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { receiptSchema } from "@/lib/validators";

type Result = { error?: string; receiptId?: string };

export async function postReceipt(input: unknown): Promise<Result> {
  await requireMaster();
  const parsed = receiptSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("post_goods_receipt", {
    p_receipt_date: parsed.data.receipt_date,
    p_note: parsed.data.note || null,
    p_items: parsed.data.items, // [{product_id, qty, cost_price}]
  });

  if (error) return { error: error.message };

  revalidatePath("/products");
  revalidatePath("/goods-receipts");
  return { receiptId: data as string };
}
