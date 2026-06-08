import Link from "next/link";
import { requireMaster } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatVND } from "@/lib/format";
import type { CustomerBalance } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Column } from "@/components/data-table";

export default async function DebtPage() {
  await requireMaster();
  const supabase = await createClient();
  const { data } = await supabase
    .from("v_customer_balance")
    .select("customer_id, name, type, balance")
    .order("balance", { ascending: false });

  const rows = ((data ?? []) as CustomerBalance[]).map((b) => ({
    ...b,
    balance: Number(b.balance ?? 0),
  }));
  const totalDebt = rows.reduce((s, r) => s + Math.max(0, r.balance), 0);

  const columns: Column<(typeof rows)[number]>[] = [
    {
      key: "name",
      header: "Khách hàng",
      cell: (r) => (
        <Link className="font-medium text-primary hover:underline" href={`/debt/${r.customer_id}`}>
          {r.name}
        </Link>
      ),
    },
    {
      key: "type",
      header: "Loại",
      cell: (r) => (r.type === "wholesale" ? <Badge>Đại lý</Badge> : <Badge variant="secondary">Lẻ</Badge>),
    },
    {
      key: "balance",
      header: "Công nợ",
      className: "text-right",
      cell: (r) => (
        <span className={r.balance > 0 ? "font-semibold text-destructive" : "text-muted-foreground"}>
          {formatVND(r.balance)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Công nợ</h1>
        <div className="text-right">
          <div className="text-xs text-muted-foreground">Tổng phải thu</div>
          <div className="text-xl font-bold text-destructive">{formatVND(totalDebt)}</div>
        </div>
      </div>
      <DataTable columns={columns} rows={rows} rowKey={(r) => r.customer_id} empty="Chưa có dữ liệu công nợ." />
    </div>
  );
}
