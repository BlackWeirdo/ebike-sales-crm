import Link from "next/link";
import { Plus } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatVND, formatDate } from "@/lib/format";
import { one } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Column } from "@/components/data-table";

type OrderRow = {
  id: string;
  order_no: string;
  order_date: string;
  status: "posted" | "void";
  customer: string;
  seller: string;
  total: number;
};

export default async function SalesPage() {
  const profile = await requireUser();
  const isMaster = profile.role === "master";
  const supabase = await createClient();

  // RLS tự lọc: staff chỉ thấy đơn của mình. KHÔNG chọn cột cost.
  const { data } = await supabase
    .from("orders")
    .select(
      "id, order_no, order_date, status, customers(name), profiles(full_name), order_items(line_total)",
    )
    .order("order_date", { ascending: false })
    .order("created_at", { ascending: false });

  const rows: OrderRow[] = (data ?? []).map((o) => {
    const items = (o.order_items ?? []) as { line_total: number }[];
    const customer = one<{ name: string }>(o.customers)?.name ?? "—";
    const seller = one<{ full_name: string }>(o.profiles)?.full_name ?? "—";
    return {
      id: o.id,
      order_no: o.order_no,
      order_date: o.order_date,
      status: o.status,
      customer,
      seller,
      total:
        o.status === "void"
          ? 0
          : items.reduce((s, it) => s + Number(it.line_total), 0),
    };
  });

  const columns: Column<OrderRow>[] = [
    {
      key: "no",
      header: "Số đơn",
      cell: (o) => (
        <Link className="font-mono text-primary hover:underline" href={`/sales/${o.id}`}>
          {o.order_no}
        </Link>
      ),
    },
    { key: "date", header: "Ngày", cell: (o) => formatDate(o.order_date) },
    { key: "customer", header: "Khách", cell: (o) => o.customer },
    ...(isMaster
      ? [{ key: "seller", header: "NV bán", cell: (o: OrderRow) => o.seller } as Column<OrderRow>]
      : []),
    {
      key: "total",
      header: "Tổng tiền",
      className: "text-right",
      cell: (o) => (o.status === "void" ? "—" : formatVND(o.total)),
    },
    {
      key: "status",
      header: "TT",
      cell: (o) =>
        o.status === "void" ? (
          <Badge variant="outline" className="text-muted-foreground">Đã hủy</Badge>
        ) : (
          <Badge variant="secondary">Đã ghi</Badge>
        ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{isMaster ? "Đơn hàng" : "Đơn của tôi"}</h1>
        <Link href="/sales/new" className={buttonVariants()}>
          <Plus className="size-4" /> Tạo đơn
        </Link>
      </div>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(o) => o.id}
        empty="Chưa có đơn hàng. Bấm “Tạo đơn”."
      />
    </div>
  );
}
