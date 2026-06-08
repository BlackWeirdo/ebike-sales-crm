import { notFound } from "next/navigation";
import { requireMaster } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { updateProduct } from "../actions";
import { ProductForm } from "@/components/products/product-form";
import type { Product } from "@/lib/types";

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireMaster();
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select("id, code, name, list_price, avg_cost, stock_qty, min_stock, active, created_at")
    .eq("id", id)
    .single();

  if (!data) notFound();
  const product = data as Product;
  const action = updateProduct.bind(null, product.id);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Sửa sản phẩm</h1>
      <ProductForm action={action} product={product} />
    </div>
  );
}
