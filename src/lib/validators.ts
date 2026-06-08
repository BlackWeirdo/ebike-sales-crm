import { z } from "zod";

export const productSchema = z.object({
  code: z.string().trim().min(1, "Bắt buộc nhập mã"),
  name: z.string().trim().min(1, "Bắt buộc nhập tên"),
  list_price: z.coerce.number().min(0, "Giá bán >= 0"),
  min_stock: z.coerce.number().int().min(0, "Tồn tối thiểu >= 0"),
  active: z.coerce.boolean().default(true),
});
export type ProductInput = z.infer<typeof productSchema>;

export const customerSchema = z.object({
  name: z.string().trim().min(1, "Bắt buộc nhập tên"),
  type: z.enum(["retail", "wholesale"]),
  phone: z.string().trim().optional().or(z.literal("")),
  address: z.string().trim().optional().or(z.literal("")),
});
export type CustomerInput = z.infer<typeof customerSchema>;

export const quickCustomerSchema = z.object({
  name: z.string().trim().min(1, "Nhập tên khách"),
  phone: z.string().trim().min(1, "Nhập số điện thoại"),
});

const receiptItemSchema = z.object({
  product_id: z.string().uuid("Chọn sản phẩm"),
  qty: z.coerce.number().int().positive("SL > 0"),
  cost_price: z.coerce.number().min(0, "Giá nhập >= 0"),
});
export const receiptSchema = z.object({
  receipt_date: z.string().min(1, "Chọn ngày"),
  note: z.string().trim().optional().or(z.literal("")),
  items: z.array(receiptItemSchema).min(1, "Cần ít nhất 1 dòng hàng"),
});
export type ReceiptInput = z.infer<typeof receiptSchema>;

const orderItemSchema = z.object({
  product_id: z.string().uuid("Chọn sản phẩm"),
  qty: z.coerce.number().int().positive("SL > 0"),
  unit_price: z.coerce.number().min(0, "Đơn giá >= 0"),
  discount: z.coerce.number().min(0).max(100).default(0),
});
export const orderSchema = z.object({
  customer_id: z.string().uuid("Chọn khách hàng"),
  order_date: z.string().min(1, "Chọn ngày"),
  note: z.string().trim().optional().or(z.literal("")),
  items: z.array(orderItemSchema).min(1, "Cần ít nhất 1 dòng hàng"),
});
export type OrderInput = z.infer<typeof orderSchema>;

export const paymentSchema = z.object({
  customer_id: z.string().uuid("Chọn khách hàng"),
  order_id: z.string().uuid().optional().or(z.literal("")),
  payment_date: z.string().min(1, "Chọn ngày"),
  amount: z.coerce.number().positive("Số tiền > 0"),
  method: z.string().trim().optional().or(z.literal("")),
  note: z.string().trim().optional().or(z.literal("")),
});
export type PaymentInput = z.infer<typeof paymentSchema>;
