import { redirect } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, Package, ShoppingCart, Wallet } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatVND } from "@/lib/format";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function DashboardPage() {
  const profile = await requireUser();
  if (profile.role !== "master") redirect("/sales");

  const supabase = await createClient();

  // KPI nhanh. Supabase trả {data,error} (không throw) nên Promise.all luôn resolve.
  const [{ count: productCount }, { data: lowStock }, { data: balances }, { count: orderCount }] =
    await Promise.all([
      supabase.from("products").select("id", { count: "exact", head: true }).eq("active", true),
      supabase.from("products").select("stock_qty, min_stock").eq("active", true),
      supabase.from("v_customer_balance").select("balance"),
      supabase.from("orders").select("id", { count: "exact", head: true }).eq("status", "posted"),
    ]);

  const lowStockCount = (lowStock ?? []).filter((p) => p.stock_qty <= p.min_stock).length;
  const totalDebt = (balances ?? []).reduce(
    (s: number, b: { balance: number | null }) => s + Math.max(0, Number(b.balance ?? 0)),
    0,
  );

  const kpis = [
    { label: "Sản phẩm đang bán", value: String(productCount ?? 0), icon: Package, href: "/products" },
    { label: "Đơn đã ghi", value: String(orderCount ?? 0), icon: ShoppingCart, href: "/sales" },
    { label: "Tổng công nợ", value: formatVND(totalDebt), icon: Wallet, href: "/debt" },
    { label: "SP sắp hết", value: String(lowStockCount), icon: AlertTriangle, href: "/products" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Tổng quan</h1>
        <p className="text-muted-foreground">Xin chào, {profile.full_name}</p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpis.map(({ label, value, icon: Icon, href }) => (
          <Link key={label} href={href}>
            <Card className="transition-colors hover:bg-muted/50">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {label}
                </CardTitle>
                <Icon className="size-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{value}</div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Bắt đầu nhanh</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3 text-sm">
          <Link className="text-primary underline-offset-4 hover:underline" href="/sales/new">
            + Tạo đơn bán
          </Link>
          <Link className="text-primary underline-offset-4 hover:underline" href="/goods-receipts/new">
            + Nhập hàng
          </Link>
          <Link className="text-primary underline-offset-4 hover:underline" href="/products/new">
            + Thêm sản phẩm
          </Link>
          <Link className="text-primary underline-offset-4 hover:underline" href="/customers/new">
            + Thêm khách hàng
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
