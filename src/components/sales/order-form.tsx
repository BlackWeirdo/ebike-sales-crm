"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createOrder } from "@/app/(dashboard)/sales/actions";
import { formatVND, lineTotal, todayISO } from "@/lib/format";
import type { SellableProduct } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CustomerPicker, type PickedCustomer } from "./customer-picker";

type Line = { product_id: string; qty: string; unit_price: string; discount: string };
const emptyLine = (): Line => ({ product_id: "", qty: "1", unit_price: "", discount: "0" });

export function OrderForm({
  products,
  canWholesale,
}: {
  products: SellableProduct[];
  canWholesale: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [customer, setCustomer] = useState<PickedCustomer | null>(null);
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<Line[]>([emptyLine()]);

  const prodMap = new Map(products.map((p) => [p.id, p]));
  // map id→nhãn để Select hiển thị TÊN (không phải UUID) khi đã chọn
  const productLabels: Record<string, string> = Object.fromEntries(
    products.map((p) => [p.id, `${p.name} — còn ${p.stock_qty}`]),
  );

  const update = (i: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  const addLine = () => setLines((ls) => [...ls, emptyLine()]);
  const removeLine = (i: number) =>
    setLines((ls) => (ls.length > 1 ? ls.filter((_, idx) => idx !== i) : ls));

  const total = lines.reduce(
    (s, l) =>
      s + lineTotal(Number(l.qty) || 0, Number(l.unit_price) || 0, Number(l.discount) || 0),
    0,
  );

  function submit() {
    if (!customer) {
      toast.error("Chọn khách hàng trước");
      return;
    }
    const items = lines
      .filter((l) => l.product_id)
      .map((l) => ({
        product_id: l.product_id,
        qty: Number(l.qty),
        unit_price: Number(l.unit_price),
        discount: Number(l.discount) || 0,
      }));
    if (items.length === 0) {
      toast.error("Cần ít nhất 1 dòng hàng");
      return;
    }
    // chặn sớm: SL > tồn (chốt cứng vẫn ở RPC)
    for (const it of items) {
      const p = prodMap.get(it.product_id);
      if (p && it.qty > p.stock_qty) {
        toast.error(`"${p.name}" chỉ còn ${p.stock_qty} trong kho`);
        return;
      }
    }
    start(async () => {
      const res = await createOrder({
        customer_id: customer.id,
        order_date: date,
        note,
        items,
      });
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success("Đã tạo đơn hàng");
      router.push(`/sales/${res.orderId}`);
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <CustomerPicker value={customer} onChange={setCustomer} canWholesale={canWholesale} />

      <div className="grid max-w-lg gap-2">
        <Label htmlFor="date">Ngày bán</Label>
        <Input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>

      <div className="space-y-3">
        <Label>Hàng bán</Label>
        {lines.map((line, i) => {
          const p = prodMap.get(line.product_id);
          return (
            <div
              key={i}
              className="space-y-2 rounded-lg border p-3"
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto] sm:items-center">
                <Select
                  items={productLabels}
                  value={line.product_id}
                  onValueChange={(v) => {
                    const id = String(v ?? "");
                    const prod = prodMap.get(id);
                    update(i, {
                      product_id: id,
                      unit_price: line.unit_price || (prod ? String(prod.list_price) : ""),
                    });
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Chọn sản phẩm" />
                  </SelectTrigger>
                  <SelectContent>
                    {products.map((prod) => (
                      <SelectItem key={prod.id} value={prod.id}>
                        {prod.name} — còn {prod.stock_qty}
                        {prod.is_low_stock ? " ⚠️" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => removeLine(i)}
                  aria-label="Xóa dòng"
                >
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="grid gap-1">
                  <Label className="text-xs text-muted-foreground">
                    SL{p ? ` (còn ${p.stock_qty})` : ""}
                  </Label>
                  <Input
                    type="number"
                    min={1}
                    max={p?.stock_qty}
                    value={line.qty}
                    onChange={(e) => update(i, { qty: e.target.value })}
                  />
                </div>
                <div className="grid gap-1">
                  <Label className="text-xs text-muted-foreground">Đơn giá</Label>
                  <Input
                    type="number"
                    min={0}
                    step={1000}
                    value={line.unit_price}
                    onChange={(e) => update(i, { unit_price: e.target.value })}
                  />
                </div>
                <div className="grid gap-1">
                  <Label className="text-xs text-muted-foreground">CK %</Label>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={line.discount}
                    onChange={(e) => update(i, { discount: e.target.value })}
                  />
                </div>
              </div>
              <div className="text-right text-sm text-muted-foreground">
                Thành tiền:{" "}
                <span className="font-medium text-foreground">
                  {formatVND(
                    lineTotal(
                      Number(line.qty) || 0,
                      Number(line.unit_price) || 0,
                      Number(line.discount) || 0,
                    ),
                  )}
                </span>
              </div>
            </div>
          );
        })}
        <Button type="button" variant="outline" size="sm" onClick={addLine}>
          <Plus className="size-4" /> Thêm dòng
        </Button>
      </div>

      <div className="grid max-w-lg gap-2">
        <Label htmlFor="note">Ghi chú</Label>
        <Textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>

      <div className="flex items-center justify-between border-t pt-4">
        <span className="text-sm text-muted-foreground">Tổng đơn</span>
        <span className="text-2xl font-bold">{formatVND(total)}</span>
      </div>

      <div className="flex gap-2">
        <Button onClick={submit} disabled={pending}>
          {pending ? "Đang tạo..." : "Tạo đơn"}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Hủy
        </Button>
      </div>
    </div>
  );
}
