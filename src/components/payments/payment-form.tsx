"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { recordPayment } from "@/app/(dashboard)/payments/actions";
import { formatVND, todayISO } from "@/lib/format";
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

type CustomerOpt = { id: string; name: string; type: string };
type OrderOpt = { id: string; order_no: string; customer_id: string; total: number };

export function PaymentForm({
  customers,
  orders,
  defaultCustomerId,
}: {
  customers: CustomerOpt[];
  orders: OrderOpt[];
  defaultCustomerId?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [customerId, setCustomerId] = useState(defaultCustomerId ?? "");
  const [orderId, setOrderId] = useState("");
  const [date, setDate] = useState(todayISO());
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("");
  const [note, setNote] = useState("");

  const customerOrders = useMemo(
    () => orders.filter((o) => o.customer_id === customerId),
    [orders, customerId],
  );

  // map id→nhãn để Select hiển thị tên/số đơn (không phải UUID)
  const customerLabels: Record<string, string> = Object.fromEntries(
    customers.map((c) => [c.id, `${c.name} ${c.type === "wholesale" ? "(Đại lý)" : "(Lẻ)"}`]),
  );
  const orderLabels: Record<string, string> = Object.fromEntries(
    customerOrders.map((o) => [o.id, `${o.order_no} · ${formatVND(o.total)}`]),
  );

  function submit() {
    if (!customerId) {
      toast.error("Chọn khách hàng");
      return;
    }
    if (!amount || Number(amount) <= 0) {
      toast.error("Nhập số tiền > 0");
      return;
    }
    start(async () => {
      const res = await recordPayment({
        customer_id: customerId,
        order_id: orderId || "",
        payment_date: date,
        amount: Number(amount),
        method,
        note,
      });
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success("Đã ghi nhận thanh toán");
      router.refresh();
      setAmount("");
      setNote("");
      setOrderId("");
    });
  }

  return (
    <div className="max-w-lg space-y-4 rounded-lg border p-4">
      <div className="grid gap-2">
        <Label>Khách hàng *</Label>
        <Select
          items={customerLabels}
          value={customerId}
          onValueChange={(v) => {
            setCustomerId(String(v ?? ""));
            setOrderId("");
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Chọn khách hàng" />
          </SelectTrigger>
          <SelectContent>
            {customers.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name} {c.type === "wholesale" ? "(Đại lý)" : "(Lẻ)"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-2">
        <Label>Gắn với đơn (tùy chọn — bỏ trống = thanh toán cấp tài khoản)</Label>
        <Select items={orderLabels} value={orderId} onValueChange={(v) => setOrderId(String(v ?? ""))} disabled={!customerId}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="— Không gắn đơn —" />
          </SelectTrigger>
          <SelectContent>
            {customerOrders.map((o) => (
              <SelectItem key={o.id} value={o.id}>
                {o.order_no} · {formatVND(o.total)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="grid gap-2">
          <Label htmlFor="date">Ngày</Label>
          <Input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="amount">Số tiền *</Label>
          <Input
            id="amount"
            type="number"
            min={0}
            step={1000}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="method">Hình thức (tiền mặt / chuyển khoản...)</Label>
        <Input id="method" value={method} onChange={(e) => setMethod(e.target.value)} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="note">Ghi chú</Label>
        <Textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>

      <Button onClick={submit} disabled={pending}>
        {pending ? "Đang lưu..." : "Ghi nhận thanh toán"}
      </Button>
    </div>
  );
}
