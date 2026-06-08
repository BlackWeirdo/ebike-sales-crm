/** Định dạng tiền VND: 1.500.000 ₫ (không số lẻ). */
export function formatVND(value: number | string | null | undefined): string {
  const n = typeof value === "string" ? Number(value) : (value ?? 0);
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(n) ? n : 0);
}

/** Định dạng ngày dd/mm/yyyy. */
export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

/** Tính thành tiền 1 dòng — GIỐNG hệt cột generated trong DB: round(qty*price*(1-disc/100), 0). */
export function lineTotal(qty: number, unitPrice: number, discount: number): number {
  return Math.round(qty * unitPrice * (1 - discount / 100));
}

/** Ngày hôm nay dạng yyyy-mm-dd (cho input type="date"). */
export function todayISO(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
