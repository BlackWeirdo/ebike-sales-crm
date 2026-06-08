import { requireMaster } from "@/lib/auth";
import { createProduct } from "../actions";
import { ProductForm } from "@/components/products/product-form";

export default async function NewProductPage() {
  await requireMaster();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Thêm sản phẩm</h1>
      <ProductForm action={createProduct} />
    </div>
  );
}
