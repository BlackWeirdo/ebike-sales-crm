"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";
import type { ActionResult, Product } from "@/lib/types";
import { useActionFeedback } from "@/lib/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { SubmitButton } from "@/components/submit-button";

type Action = (prev: ActionResult | undefined, fd: FormData) => Promise<ActionResult>;

export function ProductForm({
  action,
  product,
}: {
  action: Action;
  product?: Product;
}) {
  const router = useRouter();
  const [state, formAction] = useActionState(action, undefined);
  useActionFeedback(state, { success: "Đã lưu sản phẩm", redirectTo: "/products" });

  return (
    <form action={formAction} className="max-w-lg space-y-4">
      <div className="grid gap-2">
        <Label htmlFor="code">Mã sản phẩm *</Label>
        <Input id="code" name="code" defaultValue={product?.code} required />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="name">Tên sản phẩm *</Label>
        <Input id="name" name="name" defaultValue={product?.name} required />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="grid gap-2">
          <Label htmlFor="list_price">Giá bán (đ)</Label>
          <Input
            id="list_price"
            name="list_price"
            type="number"
            min={0}
            step={1000}
            defaultValue={product?.list_price ?? 0}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="min_stock">Tồn tối thiểu</Label>
          <Input
            id="min_stock"
            name="min_stock"
            type="number"
            min={0}
            defaultValue={product?.min_stock ?? 0}
          />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Switch id="active" name="active" defaultChecked={product?.active ?? true} />
        <Label htmlFor="active">Đang kinh doanh</Label>
      </div>
      {product && (
        <p className="text-xs text-muted-foreground">
          Tồn kho ({product.stock_qty}) & giá vốn chỉ thay đổi qua phiếu nhập hàng.
        </p>
      )}
      <div className="flex gap-2">
        <SubmitButton />
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Hủy
        </Button>
      </div>
    </form>
  );
}
