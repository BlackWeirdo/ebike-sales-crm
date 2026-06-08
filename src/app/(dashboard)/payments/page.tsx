import { requireMaster } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatVND, formatDate } from "@/lib/format";
import { one } from "@/lib/utils";
import { PaymentForm } from "@/components/payments/payment-form";
import { DataTable, type Column } from "@/components/data-table";

type PaymentRow = {
  id: string;
  payment_date: string;
  customer: string;
  order_no: string | null;
  amount: number;
  method: string | null;
};

export default async function PaymentsPage() {
  await requireMaster();
  const supabase = await createClient();

  const [{ data: customers }, { data: totals }, { data: payments }] = await Promise.all([
    supabase.from("customers").select("id, name, type").order("name"),
    supabase.from("v_order_totals").select("order_id, order_no, customer_id, order_total"),
    supabase
      .from("payments")
      .select("id, payment_date, amount, method, customers(name), orders(order_no)")
      .order("payment_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const orders = ((totals ?? []) as {
    order_id: string;
    order_no: string;
    customer_id: string;
    order_total: number;
  }[]).map((t) => ({
    id: t.order_id,
    order_no: t.order_no,
    customer_id: t.customer_id,
    total: Number(t.order_total),
  }));

  const rows: PaymentRow[] = (payments ?? []).map((p) => ({
    id: p.id,
    payment_date: p.payment_date,
    customer: one<{ name: string }>(p.customers)?.name ?? "—",
    order_no: one<{ order_no: string }>(p.orders)?.order_no ?? null,
    amount: Number(p.amount),
    method: p.method,
  }));

  const columns: Column<PaymentRow>[] = [
    { key: "date", header: "Ngày", cell: (p) => formatDate(p.payment_date) },
    { key: "customer", header: "Khách", cell: (p) => p.customer },
    { key: "order", header: "Đơn", cell: (p) => p.order_no ?? "Cấp tài khoản" },
    { key: "amount", header: "Số tiền", className: "text-right", cell: (p) => formatVND(p.amount) },
    { key: "method", header: "Hình thức", cell: (p) => p.method ?? "—", hideOnCard: true },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Thanh toán</h1>
      <PaymentForm customers={customers ?? []} orders={orders} />
      <div className="space-y-2">
        <h2 className="font-medium">Thanh toán gần đây</h2>
        <DataTable columns={columns} rows={rows} rowKey={(p) => p.id} empty="Chưa có thanh toán." />
      </div>
    </div>
  );
}
