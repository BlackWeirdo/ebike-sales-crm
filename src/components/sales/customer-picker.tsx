"use client";

import { useState, useTransition } from "react";
import { Check, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import {
  searchCustomerByPhone,
  quickCreateCustomer,
} from "@/app/(dashboard)/sales/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type PickedCustomer = {
  id: string;
  name: string;
  type: "retail" | "wholesale";
  phone: string | null;
};

export function CustomerPicker({
  value,
  onChange,
  canWholesale,
}: {
  value: PickedCustomer | null;
  onChange: (c: PickedCustomer | null) => void;
  canWholesale: boolean;
}) {
  const [phone, setPhone] = useState("");
  const [matches, setMatches] = useState<PickedCustomer[]>([]);
  const [searching, startSearch] = useTransition();
  const [creating, startCreate] = useTransition();
  const [newName, setNewName] = useState("");
  const [showNew, setShowNew] = useState(false);

  function doSearch(p: string) {
    setPhone(p);
    if (!p.trim()) {
      setMatches([]);
      return;
    }
    startSearch(async () => {
      const res = (await searchCustomerByPhone(p)) as PickedCustomer[];
      setMatches(res);
    });
  }

  function create() {
    if (!newName.trim() || !phone.trim()) {
      toast.error("Nhập tên và SĐT khách");
      return;
    }
    startCreate(async () => {
      const res = await quickCreateCustomer({ name: newName, phone });
      if ("error" in res && res.error) {
        toast.error(res.error);
        return;
      }
      if ("customer" in res && res.customer) {
        onChange(res.customer as PickedCustomer);
        setShowNew(false);
        setMatches([]);
        toast.success("Đã tạo khách mới");
      }
    });
  }

  if (value) {
    return (
      <div className="flex items-center justify-between rounded-lg border bg-muted/30 p-3">
        <div>
          <div className="font-medium">{value.name}</div>
          <div className="text-sm text-muted-foreground">
            {value.phone ?? "—"} · {value.type === "wholesale" ? "Đại lý" : "Khách lẻ"}
          </div>
        </div>
        <Button type="button" variant="ghost" size="icon" onClick={() => onChange(null)}>
          <X className="size-4" />
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Label>Khách hàng *</Label>
      <Input
        placeholder="Tìm theo số điện thoại..."
        value={phone}
        onChange={(e) => doSearch(e.target.value)}
        inputMode="tel"
      />

      {searching && <p className="text-xs text-muted-foreground">Đang tìm...</p>}

      {matches.length > 0 && (
        <div className="divide-y rounded-lg border">
          {matches.map((c) => {
            const blocked = c.type === "wholesale" && !canWholesale;
            return (
              <button
                key={c.id}
                type="button"
                disabled={blocked}
                onClick={() => onChange(c)}
                className="flex w-full items-center justify-between p-2.5 text-left text-sm hover:bg-muted disabled:opacity-50"
              >
                <span>
                  <span className="font-medium">{c.name}</span>{" "}
                  <span className="text-muted-foreground">
                    · {c.phone} · {c.type === "wholesale" ? "Đại lý" : "Lẻ"}
                  </span>
                  {blocked && <span className="ml-1 text-xs text-destructive">(NV không bán đại lý)</span>}
                </span>
                <Check className="size-4 opacity-0" />
              </button>
            );
          })}
        </div>
      )}

      {!showNew ? (
        <Button type="button" variant="outline" size="sm" onClick={() => setShowNew(true)}>
          <UserPlus className="size-4" /> Khách mới (lẻ)
        </Button>
      ) : (
        <div className="space-y-2 rounded-lg border p-3">
          <Input
            placeholder="Tên khách"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <Input placeholder="Số điện thoại" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <div className="flex gap-2">
            <Button type="button" size="sm" onClick={create} disabled={creating}>
              {creating ? "Đang tạo..." : "Tạo & chọn"}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setShowNew(false)}>
              Hủy
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
