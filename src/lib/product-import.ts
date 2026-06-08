import { productSchema, type ProductInput } from "@/lib/validators";

/** Cột template Excel (header tiếng Việt) + alias chấp nhận. */
export const TEMPLATE_HEADERS = ["Mã", "Tên sản phẩm", "Giá bán", "Tồn tối thiểu", "Đang bán"] as const;

const FIELD_ALIASES: Record<keyof ProductInput, string[]> = {
  code: ["ma", "code", "ma san pham", "masp", "ma sp"],
  name: ["ten", "name", "ten san pham", "tensp", "ten sp", "san pham"],
  list_price: ["gia ban", "gia", "list_price", "price", "don gia"],
  min_stock: ["ton toi thieu", "min_stock", "ton min", "dinh muc ton", "min"],
  active: ["dang ban", "trang thai", "active", "kinh doanh"],
};

/** Bỏ dấu tiếng Việt + chuẩn hoá để so khớp header. */
export function normalizeHeader(h: string): string {
  return String(h)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

const HEADER_TO_FIELD = new Map<string, keyof ProductInput>();
for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
  for (const a of aliases) HEADER_TO_FIELD.set(a, field as keyof ProductInput);
}

const FALSY = new Set(["0", "false", "khong", "ngung", "no", "off", "tat", "n"]);

function interpretActive(v: unknown): boolean {
  if (v === undefined || v === null || v === "") return true; // mặc định đang bán
  return !FALSY.has(normalizeHeader(String(v)));
}

export type ImportRow = {
  index: number; // số dòng trong file (bắt đầu từ 1, không tính header)
  data?: ProductInput;
  error?: string;
  isUpdate: boolean;
};

export type ImportResult = {
  rows: ImportRow[];
  validCount: number;
  invalidCount: number;
  newCount: number;
  updateCount: number;
};

/**
 * Map các dòng thô (object theo header gốc) → sản phẩm đã validate.
 * Thuần (không phụ thuộc DOM/exceljs) → test được.
 */
export function mapRowsToProducts(
  rawRows: Record<string, unknown>[],
  existingCodes: Iterable<string> = [],
): ImportResult {
  const existing = new Set(Array.from(existingCodes, (c) => c.trim().toLowerCase()));
  const seen = new Set<string>();
  const rows: ImportRow[] = [];

  rawRows.forEach((raw, i) => {
    const index = i + 1;

    // map header → field
    const picked: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(raw)) {
      const field = HEADER_TO_FIELD.get(normalizeHeader(key));
      if (field) picked[field] = val;
    }

    const candidate = {
      code: String(picked.code ?? "").trim(),
      name: String(picked.name ?? "").trim(),
      list_price: picked.list_price === undefined || picked.list_price === "" ? 0 : picked.list_price,
      min_stock: picked.min_stock === undefined || picked.min_stock === "" ? 0 : picked.min_stock,
      active: interpretActive(picked.active),
    };

    // bỏ qua dòng trống hoàn toàn
    if (!candidate.code && !candidate.name) return;

    const parsed = productSchema.safeParse(candidate);
    if (!parsed.success) {
      rows.push({ index, error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ", isUpdate: false });
      return;
    }

    const codeKey = parsed.data.code.toLowerCase();
    if (seen.has(codeKey)) {
      rows.push({ index, error: "Trùng mã trong file", isUpdate: false });
      return;
    }
    seen.add(codeKey);

    rows.push({ index, data: parsed.data, isUpdate: existing.has(codeKey) });
  });

  const valid = rows.filter((r) => r.data);
  return {
    rows,
    validCount: valid.length,
    invalidCount: rows.length - valid.length,
    newCount: valid.filter((r) => !r.isUpdate).length,
    updateCount: valid.filter((r) => r.isUpdate).length,
  };
}
