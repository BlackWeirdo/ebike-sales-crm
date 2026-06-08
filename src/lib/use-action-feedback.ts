"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/types";

/**
 * Phản hồi chung cho form Server Action: hiện toast lỗi/thành công và điều hướng.
 * Dùng cùng useActionState.
 */
export function useActionFeedback(
  state: ActionResult | undefined,
  opts: { success: string; redirectTo?: string },
) {
  const router = useRouter();
  useEffect(() => {
    if (state?.error) toast.error(state.error);
    if (state?.ok) {
      toast.success(opts.success);
      if (opts.redirectTo) router.push(opts.redirectTo);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
}
