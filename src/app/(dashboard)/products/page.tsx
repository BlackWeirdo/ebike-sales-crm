import Link from "next/link";
import { Plus } from "lucide-react";
import { requireMaster } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatVND } from "@/lib/format";
import type { Product } from "@/lib/types";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Column } from "@/components/data-table";
import { ProductImportDialog } from "@/components/products/product-import-dialog";

export default async function ProductsPage() {
  await requireMaster();
  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select("id, code, name, list_price, avg_cost, stock_qty, min_stock, active, created_at")
    .order("code");
  const products = (data ?? []) as Product[];

  const columns: Column<Product>[] = [
    { key: "code", header: "Mã", cell: (p) => <span className="font-mono">{p.code}</span> },
    {
      key: "name",
      header: "Tên sản phẩm",
      cell: (p) => (
        <Link className="font-medium text-primary hover:underline" href={`/products/${p.id}`}>
          {p.name}
        </Link>
      ),
    },
    { key: "list_price", header: "Giá bán", className: "text-right", cell: (p) => formatVND(p.list_price) },
    { key: "avg_cost", header: "Giá vốn", className: "text-right", cell: (p) => formatVND(p.avg_cost) },
    {
      key: "stock",
      header: "Tồn",
      className: "text-right",
      cell: (p) => (
        <span className="inline-flex items-center gap-2">
          {p.stock_qty}
          {p.stock_qty <= p.min_stock && (
            <Badge variant="destructive" className="text-[10px]">sắp hết</Badge>
          )}
        </span>
      ),
    },
    {
      key: "active",
      header: "Trạng thái",
      cell: (p) =>
        p.active ? (
          <Badge variant="secondary">Đang bán</Badge>
        ) : (
          <Badge variant="outline">Ngừng</Badge>
        ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Sản phẩm</h1>
        <div className="flex items-center gap-2">
          <ProductImportDialog existingCodes={products.map((p) => p.code)} />
          <Link href="/products/new" className={buttonVariants()}>
            <Plus className="size-4" /> Thêm sản phẩm
          </Link>
        </div>
      </div>
      <DataTable
        columns={columns}
        rows={products}
        rowKey={(p) => p.id}
        empty="Chưa có sản phẩm. Bấm “Thêm sản phẩm” để bắt đầu."
      />
    </div>
  );
}
