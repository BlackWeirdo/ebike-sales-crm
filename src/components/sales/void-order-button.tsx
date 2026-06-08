"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban } from "lucide-react";
import { toast } from "sonner";
import { voidOrder } from "@/app/(dashboard)/sales/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function VoidOrderButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  function confirm() {
    start(async () => {
      const res = await voidOrder(orderId);
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success("Đã hủy đơn, tồn kho đã hoàn lại");
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="destructive" size="sm">
            <Ban className="size-4" /> Hủy đơn
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Hủy đơn hàng?</DialogTitle>
          <DialogDescription>
            Hoàn lại tồn kho và đánh dấu đơn “Đã hủy”. Đơn vẫn lưu để truy vết.
            Nếu đơn đã có thanh toán, hệ thống sẽ chặn (cần xử lý tiền trước).
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline">Đóng</Button>} />
          <Button variant="destructive" onClick={confirm} disabled={pending}>
            {pending ? "Đang hủy..." : "Xác nhận hủy"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
