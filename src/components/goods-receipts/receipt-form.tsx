"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { postReceipt } from "@/app/(dashboard)/goods-receipts/actions";
import { formatVND, todayISO } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type ProductOption = { id: string; code: string; name: string; avg_cost: number };
type Line = { product_id: string; qty: string; cost_price: string };

const emptyLine = (): Line => ({ product_id: "", qty: "1", cost_price: "" });

export function ReceiptForm({ products }: { products: ProductOption[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<Line[]>([emptyLine()]);

  // map id→nhãn để Select hiển thị TÊN (không phải UUID) khi đã chọn
  const productLabels: Record<string, string> = Object.fromEntries(
    products.map((p) => [p.id, `${p.code} — ${p.name}`]),
  );

  const update = (i: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  const addLine = () => setLines((ls) => [...ls, emptyLine()]);
  const removeLine = (i: number) =>
    setLines((ls) => (ls.length > 1 ? ls.filter((_, idx) => idx !== i) : ls));

  const total = lines.reduce(
    (s, l) => s + (Number(l.qty) || 0) * (Number(l.cost_price) || 0),
    0,
  );

  function onSubmit() {
    const items = lines
      .filter((l) => l.product_id)
      .map((l) => ({
        product_id: l.product_id,
        qty: Number(l.qty),
        cost_price: Number(l.cost_price),
      }));
    if (items.length === 0) {
      toast.error("Cần ít nhất 1 dòng hàng có chọn sản phẩm");
      return;
    }
    startTransition(async () => {
      const res = await postReceipt({ receipt_date: date, note, items });
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success("Đã ghi phiếu nhập, tồn kho đã cập nhật");
      router.push("/goods-receipts");
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <div className="grid max-w-lg grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="date">Ngày nhập</Label>
          <Input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="note">Ghi chú</Label>
          <Input id="note" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </div>

      <div className="space-y-3">
        <Label>Hàng nhập</Label>
        {lines.map((line, i) => (
          <div
            key={i}
            className="grid grid-cols-1 gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_90px_140px_auto] sm:items-end"
          >
            <div className="grid gap-1">
              <Label className="text-xs text-muted-foreground sm:hidden">Sản phẩm</Label>
              <Select
                items={productLabels}
                value={line.product_id}
                onValueChange={(v) => {
                  const id = String(v ?? "");
                  const p = products.find((x) => x.id === id);
                  update(i, {
                    product_id: id,
                    // gợi ý giá nhập = giá vốn hiện tại nếu chưa nhập
                    cost_price: line.cost_price || (p ? String(p.avg_cost) : ""),
                  });
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Chọn sản phẩm" />
                </SelectTrigger>
                <SelectContent>
                  {products.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1">
              <Label className="text-xs text-muted-foreground sm:hidden">SL</Label>
              <Input
                type="number"
                min={1}
                value={line.qty}
                onChange={(e) => update(i, { qty: e.target.value })}
                placeholder="SL"
              />
            </div>
            <div className="grid gap-1">
              <Label className="text-xs text-muted-foreground sm:hidden">Giá nhập</Label>
              <Input
                type="number"
                min={0}
                step={1000}
                value={line.cost_price}
                onChange={(e) => update(i, { cost_price: e.target.value })}
                placeholder="Giá nhập"
              />
            </div>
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
        ))}
        <Button type="button" variant="outline" size="sm" onClick={addLine}>
          <Plus className="size-4" /> Thêm dòng
        </Button>
      </div>

      <div className="flex items-center justify-between border-t pt-4">
        <span className="text-sm text-muted-foreground">Tổng giá trị nhập</span>
        <span className="text-xl font-bold">{formatVND(total)}</span>
      </div>

      <div className="flex gap-2">
        <Button onClick={onSubmit} disabled={pending}>
          {pending ? "Đang ghi..." : "Ghi phiếu nhập"}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Hủy
        </Button>
      </div>
    </div>
  );
}
