"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

/** Nút submit cho form dùng Server Action: tự disable + đổi chữ khi đang gửi. */
export function SubmitButton({
  children = "Lưu",
  pendingText = "Đang lưu...",
  className,
}: {
  children?: React.ReactNode;
  pendingText?: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} className={className}>
      {pending ? pendingText : children}
    </Button>
  );
}
