// Kiểu dữ liệu dùng chung. Có thể sinh tự động sau bằng `supabase gen types typescript`.
// Chỉ giữ type ĐANG dùng trong app; phần còn lại đã có trong schema SQL.

export type Role = "master" | "staff";
export type CustomerType = "retail" | "wholesale";

/** Kết quả trả về của Server Action dạng form (lưu/sửa). */
export type ActionResult = { error?: string; ok?: boolean };

export interface Profile {
  id: string;
  full_name: string;
  role: Role;
  active: boolean;
  created_at: string;
}

export interface Customer {
  id: string;
  name: string;
  type: CustomerType;
  phone: string | null;
  address: string | null;
  created_at: string;
}

export interface Product {
  id: string;
  code: string;
  name: string;
  list_price: number;
  avg_cost: number; // chỉ master thấy
  stock_qty: number;
  min_stock: number;
  active: boolean;
  created_at: string;
}

/** v_sellable_products — KHÔNG có avg_cost. Dùng cho màn hình bán hàng (staff + master). */
export interface SellableProduct {
  id: string;
  code: string;
  name: string;
  list_price: number;
  stock_qty: number;
  min_stock: number;
  is_low_stock: boolean;
}

/** v_customer_balance */
export interface CustomerBalance {
  customer_id: string;
  name: string;
  type: CustomerType;
  balance: number;
}
