import { requireMaster } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ReceiptForm } from "@/components/goods-receipts/receipt-form";

export default async function NewReceiptPage() {
  await requireMaster();
  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select("id, code, name, avg_cost")
    .eq("active", true)
    .order("code");

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Nhập hàng</h1>
      <p className="text-sm text-muted-foreground">
        Ghi phiếu nhập → tăng tồn kho + cập nhật giá vốn bình quân (tự động, an toàn giao dịch).
      </p>
      <ReceiptForm products={data ?? []} />
    </div>
  );
}
