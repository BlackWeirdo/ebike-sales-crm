import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { requireMaster } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatVND } from "@/lib/format";
import type { Customer, CustomerBalance } from "@/lib/types";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Column } from "@/components/data-table";

type Row = Customer & { balance: number };

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await requireMaster();
  const { q } = await searchParams;
  const supabase = await createClient();

  let query = supabase
    .from("customers")
    .select("id, name, type, phone, address, created_at")
    .order("name");
  if (q) query = query.ilike("phone", `%${q}%`);

  const [{ data: custs }, { data: balances }] = await Promise.all([
    query,
    supabase.from("v_customer_balance").select("customer_id, balance"),
  ]);

  const balMap = new Map<string, number>(
    ((balances ?? []) as CustomerBalance[]).map((b) => [b.customer_id, Number(b.balance ?? 0)]),
  );
  const rows: Row[] = ((custs ?? []) as Customer[]).map((c) => ({
    ...c,
    balance: balMap.get(c.id) ?? 0,
  }));

  const columns: Column<Row>[] = [
    {
      key: "name",
      header: "Tên",
      cell: (c) => (
        <Link className="font-medium text-primary hover:underline" href={`/customers/${c.id}`}>
          {c.name}
        </Link>
      ),
    },
    {
      key: "type",
      header: "Loại",
      cell: (c) =>
        c.type === "wholesale" ? (
          <Badge>Đại lý</Badge>
        ) : (
          <Badge variant="secondary">Lẻ</Badge>
        ),
    },
    { key: "phone", header: "SĐT", cell: (c) => c.phone ?? "—" },
    {
      key: "balance",
      header: "Công nợ",
      className: "text-right",
      cell: (c) => (
        <span className={c.balance > 0 ? "font-medium text-destructive" : ""}>
          {formatVND(c.balance)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Khách hàng</h1>
        <Link href="/customers/new" className={buttonVariants()}>
          <Plus className="size-4" /> Thêm khách
        </Link>
      </div>

      <form className="flex max-w-sm items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input name="q" defaultValue={q} placeholder="Tìm theo SĐT..." className="pl-8" />
        </div>
        <Button type="submit" variant="outline">Tìm</Button>
      </form>

      <DataTable columns={columns} rows={rows} rowKey={(c) => c.id} empty="Chưa có khách hàng." />
    </div>
  );
}
