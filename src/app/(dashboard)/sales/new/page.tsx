import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { OrderForm } from "@/components/sales/order-form";
import type { SellableProduct } from "@/lib/types";

export default async function NewOrderPage() {
  const profile = await requireUser();
  const supabase = await createClient();
  const { data } = await supabase
    .from("v_sellable_products")
    .select("id, code, name, list_price, stock_qty, min_stock, is_low_stock")
    .order("name");

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Tạo đơn bán</h1>
      <OrderForm
        products={(data ?? []) as SellableProduct[]}
        canWholesale={profile.role === "master"}
      />
    </div>
  );
}
