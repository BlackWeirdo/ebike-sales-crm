import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatVND, formatDate } from "@/lib/format";
import { one } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { VoidOrderButton } from "@/components/sales/void-order-button";

type Item = {
  id: string;
  product_id: string;
  qty: number;
  unit_price: number;
  discount: number;
  line_total: number;
  cost_at_sale?: number;
  products: { name: string; code: string } | null;
};

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const profile = await requireUser();
  const isMaster = profile.role === "master";
  const { id } = await params;
  const supabase = await createClient();

  const { data: order } = await supabase
    .from("orders")
    .select(
      "id, order_no, order_date, status, note, customers(name, type), profiles(full_name)",
    )
    .eq("id", id)
    .single();
  if (!order) notFound();

  // Master lấy cost_at_sale để tính lợi nhuận; staff KHÔNG.
  const itemCols = isMaster
    ? "id, product_id, qty, unit_price, discount, line_total, cost_at_sale, products(name, code)"
    : "id, product_id, qty, unit_price, discount, line_total, products(name, code)";
  const { data: itemsData } = await supabase
    .from("order_items")
    .select(itemCols)
    .eq("order_id", id);
  const items = (itemsData ?? []) as unknown as Item[];

  const total = items.reduce((s, it) => s + Number(it.line_total), 0);
  const profit = isMaster
    ? items.reduce((s, it) => s + (Number(it.line_total) - it.qty * Number(it.cost_at_sale ?? 0)), 0)
    : 0;

  const customer = one<{ name: string; type: string }>(order.customers);
  const seller = one<{ full_name: string }>(order.profiles)?.full_name ?? "—";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/sales" className="text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-5" />
          </Link>
          <h1 className="font-mono text-xl font-semibold">{order.order_no}</h1>
          {order.status === "void" ? (
            <Badge variant="outline" className="text-muted-foreground">Đã hủy</Badge>
          ) : (
            <Badge variant="secondary">Đã ghi</Badge>
          )}
        </div>
        {isMaster && order.status === "posted" && <VoidOrderButton orderId={order.id} />}
      </div>

      <Card>
        <CardContent className="grid grid-cols-2 gap-3 pt-6 text-sm sm:grid-cols-4">
          <Info label="Khách hàng" value={customer?.name ?? "—"} />
          <Info label="Loại" value={customer?.type === "wholesale" ? "Đại lý" : "Lẻ"} />
          <Info label="Ngày bán" value={formatDate(order.order_date)} />
          {isMaster && <Info label="NV bán" value={seller} />}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Chi tiết hàng</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sản phẩm</TableHead>
                  <TableHead className="text-right">SL</TableHead>
                  <TableHead className="text-right">Đơn giá</TableHead>
                  <TableHead className="text-right">CK%</TableHead>
                  <TableHead className="text-right">Thành tiền</TableHead>
                  {isMaster && <TableHead className="text-right">Lợi nhuận</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((it) => (
                  <TableRow key={it.id}>
                    <TableCell>{it.products?.name ?? it.product_id}</TableCell>
                    <TableCell className="text-right">{it.qty}</TableCell>
                    <TableCell className="text-right">{formatVND(it.unit_price)}</TableCell>
                    <TableCell className="text-right">{it.discount}%</TableCell>
                    <TableCell className="text-right">{formatVND(it.line_total)}</TableCell>
                    {isMaster && (
                      <TableCell className="text-right">
                        {formatVND(Number(it.line_total) - it.qty * Number(it.cost_at_sale ?? 0))}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {order.note && (
            <p className="mt-3 text-sm text-muted-foreground">Ghi chú: {order.note}</p>
          )}
        </CardContent>
      </Card>

      <div className="flex justify-end gap-8 border-t pt-4 text-right">
        <div>
          <div className="text-sm text-muted-foreground">Tổng tiền</div>
          <div className="text-2xl font-bold">{formatVND(total)}</div>
        </div>
        {isMaster && (
          <div>
            <div className="text-sm text-muted-foreground">Lợi nhuận</div>
            <div className="text-2xl font-bold text-emerald-600">{formatVND(profit)}</div>
          </div>
        )}
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="font-medium">{value}</div>
    </div>
  );
}
