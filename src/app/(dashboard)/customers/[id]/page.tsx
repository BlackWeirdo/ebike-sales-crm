import { notFound } from "next/navigation";
import { requireMaster } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { updateCustomer } from "../actions";
import { CustomerForm } from "@/components/customers/customer-form";
import type { Customer } from "@/lib/types";

export default async function EditCustomerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireMaster();
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase
    .from("customers")
    .select("id, name, type, phone, address, created_at")
    .eq("id", id)
    .single();

  if (!data) notFound();
  const customer = data as Customer;
  const action = updateCustomer.bind(null, customer.id);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Sửa khách hàng</h1>
      <CustomerForm action={action} customer={customer} />
    </div>
  );
}
