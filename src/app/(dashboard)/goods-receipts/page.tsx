import Link from "next/link";
import { Plus } from "lucide-react";
import { requireMaster } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatVND, formatDate } from "@/lib/format";
import { buttonVariants } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/data-table";

type ReceiptRow = {
  id: string;
  receipt_no: string;
  receipt_date: string;
  note: string | null;
  line_count: number;
  total: number;
};

export default async function GoodsReceiptsPage() {
  await requireMaster();
  const supabase = await createClient();
  const { data } = await supabase
    .from("goods_receipts")
    .select("id, receipt_no, receipt_date, note, goods_receipt_items(qty, cost_price)")
    .order("receipt_date", { ascending: false })
    .order("created_at", { ascending: false });

  const rows: ReceiptRow[] = (data ?? []).map((r) => {
    const items = (r.goods_receipt_items ?? []) as { qty: number; cost_price: number }[];
    return {
      id: r.id,
      receipt_no: r.receipt_no,
      receipt_date: r.receipt_date,
      note: r.note,
      line_count: items.length,
      total: items.reduce((s, it) => s + Number(it.qty) * Number(it.cost_price), 0),
    };
  });

  const columns: Column<ReceiptRow>[] = [
    { key: "no", header: "Số phiếu", cell: (r) => <span className="font-mono">{r.receipt_no}</span> },
    { key: "date", header: "Ngày", cell: (r) => formatDate(r.receipt_date) },
    { key: "lines", header: "Số dòng", className: "text-right", cell: (r) => r.line_count },
    { key: "total", header: "Tổng nhập", className: "text-right", cell: (r) => formatVND(r.total) },
    { key: "note", header: "Ghi chú", cell: (r) => r.note ?? "—", hideOnCard: true },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Nhập hàng</h1>
        <Link href="/goods-receipts/new" className={buttonVariants()}>
          <Plus className="size-4" /> Tạo phiếu nhập
        </Link>
      </div>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        empty="Chưa có phiếu nhập. Bấm “Tạo phiếu nhập”."
      />
    </div>
  );
}
