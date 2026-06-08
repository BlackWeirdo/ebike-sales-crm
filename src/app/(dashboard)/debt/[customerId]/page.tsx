import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireMaster } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatVND, formatDate } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Entry = { date: string; type: "order" | "payment"; label: string; amount: number };

export default async function DebtDetailPage({
  params,
}: {
  params: Promise<{ customerId: string }>;
}) {
  await requireMaster();
  const { customerId } = await params;
  const supabase = await createClient();

  const [{ data: customer }, { data: totals }, { data: payments }] = await Promise.all([
    supabase.from("customers").select("id, name, type, phone, address").eq("id", customerId).single(),
    supabase
      .from("v_order_totals")
      .select("order_id, order_no, order_date, order_total")
      .eq("customer_id", customerId),
    supabase
      .from("payments")
      .select("id, payment_date, amount, method, order_id")
      .eq("customer_id", customerId),
  ]);

  if (!customer) notFound();

  const orderEntries: Entry[] = ((totals ?? []) as {
    order_no: string;
    order_date: string;
    order_total: number;
  }[]).map((o) => ({
    date: o.order_date,
    type: "order",
    label: `Đơn ${o.order_no}`,
    amount: Number(o.order_total),
  }));

  const payEntries: Entry[] = (payments ?? []).map((p) => ({
    date: p.payment_date,
    type: "payment",
    label: p.method ? `Thanh toán (${p.method})` : "Thanh toán",
    amount: -Number(p.amount),
  }));

  const entries = [...orderEntries, ...payEntries].sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : 0,
  );

  // running balance
  let running = 0;
  const withRunning = entries.map((e) => {
    running += e.amount;
    return { ...e, running };
  });
  const balance = running;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Link href="/debt" className="text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-5" />
        </Link>
        <h1 className="text-xl font-semibold">{customer.name}</h1>
        {customer.type === "wholesale" ? <Badge>Đại lý</Badge> : <Badge variant="secondary">Lẻ</Badge>}
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-6">
          <div className="text-sm text-muted-foreground">
            {customer.phone ?? "—"}
            {customer.address ? ` · ${customer.address}` : ""}
          </div>
          <div className="text-right">
            <div className="text-xs text-muted-foreground">Công nợ hiện tại</div>
            <div className={`text-2xl font-bold ${balance > 0 ? "text-destructive" : "text-emerald-600"}`}>
              {formatVND(balance)}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Lịch sử giao dịch</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {withRunning.length === 0 && (
            <p className="text-sm text-muted-foreground">Chưa có giao dịch.</p>
          )}
          {withRunning.map((e, i) => (
            <div key={i} className="flex items-center justify-between border-b py-2 text-sm last:border-0">
              <div>
                <span className="font-medium">{e.label}</span>
                <span className="ml-2 text-muted-foreground">{formatDate(e.date)}</span>
              </div>
              <div className="flex items-center gap-4">
                <span className={e.amount < 0 ? "text-emerald-600" : ""}>
                  {e.amount < 0 ? "" : "+"}
                  {formatVND(e.amount)}
                </span>
                <span className="w-28 text-right font-medium">{formatVND(e.running)}</span>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
