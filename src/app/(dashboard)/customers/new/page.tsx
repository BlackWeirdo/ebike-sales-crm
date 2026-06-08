import { requireMaster } from "@/lib/auth";
import { createCustomer } from "../actions";
import { CustomerForm } from "@/components/customers/customer-form";

export default async function NewCustomerPage() {
  await requireMaster();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Thêm khách hàng</h1>
      <CustomerForm action={createCustomer} />
    </div>
  );
}
