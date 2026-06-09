"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";
import type { ActionResult, Customer } from "@/lib/types";
import { useActionFeedback } from "@/lib/use-action-feedback";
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
import { SubmitButton } from "@/components/submit-button";

type Action = (prev: ActionResult | undefined, fd: FormData) => Promise<ActionResult>;

export function CustomerForm({
  action,
  customer,
}: {
  action: Action;
  customer?: Customer;
}) {
  const router = useRouter();
  const [state, formAction] = useActionState(action, undefined);
  useActionFeedback(state, { success: "Đã lưu khách hàng", redirectTo: "/customers" });

  return (
    <form action={formAction} className="max-w-lg space-y-4">
      <div className="grid gap-2">
        <Label htmlFor="name">Tên khách hàng *</Label>
        <Input id="name" name="name" defaultValue={customer?.name} required />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="type">Loại khách</Label>
        <Select
          name="type"
          defaultValue={customer?.type ?? "retail"}
          items={{ retail: "Khách lẻ", wholesale: "Đại lý (công nợ)" }}
        >
          <SelectTrigger id="type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="retail">Khách lẻ</SelectItem>
            <SelectItem value="wholesale">Đại lý (công nợ)</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="phone">Số điện thoại</Label>
        <Input id="phone" name="phone" defaultValue={customer?.phone ?? ""} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="address">Địa chỉ</Label>
        <Textarea id="address" name="address" defaultValue={customer?.address ?? ""} />
      </div>
      <div className="flex gap-2">
        <SubmitButton />
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Hủy
        </Button>
      </div>
    </form>
  );
}
