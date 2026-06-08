"use server";

import { revalidatePath } from "next/cache";
import { requireMaster } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { customerSchema } from "@/lib/validators";
import type { ActionResult } from "@/lib/types";

function parse(formData: FormData) {
  return customerSchema.safeParse({
    name: formData.get("name"),
    type: formData.get("type"),
    phone: formData.get("phone"),
    address: formData.get("address"),
  });
}

export async function createCustomer(
  _prev: ActionResult | undefined,
  formData: FormData,
): Promise<ActionResult> {
  await requireMaster();
  const parsed = parse(formData);
  if (!parsed.success)
    return { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" };

  const supabase = await createClient();
  const { error } = await supabase.from("customers").insert({
    name: parsed.data.name,
    type: parsed.data.type,
    phone: parsed.data.phone || null,
    address: parsed.data.address || null,
  });
  if (error) return { error: error.message };
  revalidatePath("/customers");
  return { ok: true };
}

export async function updateCustomer(
  id: string,
  _prev: ActionResult | undefined,
  formData: FormData,
): Promise<ActionResult> {
  await requireMaster();
  const parsed = parse(formData);
  if (!parsed.success)
    return { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" };

  const supabase = await createClient();
  const { error } = await supabase
    .from("customers")
    .update({
      name: parsed.data.name,
      type: parsed.data.type,
      phone: parsed.data.phone || null,
      address: parsed.data.address || null,
    })
    .eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/customers");
  return { ok: true };
}
