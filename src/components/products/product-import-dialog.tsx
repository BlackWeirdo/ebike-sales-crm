"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileSpreadsheet, Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { importProducts } from "@/app/(dashboard)/products/actions";
import {
  mapRowsToProducts,
  TEMPLATE_HEADERS,
  type ImportResult,
} from "@/lib/product-import";
import { formatVND } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

// Tải exceljs động (chỉ khi mở dialog) → không phình bundle chính.
async function loadExcelJS() {
  const mod = await import("exceljs");
  return (mod as unknown as { default?: typeof import("exceljs") }).default ?? mod;
}

function cellValue(v: unknown): unknown {
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if ("result" in o) return o.result;
    if ("richText" in o) return (o.richText as { text: string }[]).map((t) => t.text).join("");
    if ("text" in o) return o.text;
  }
  return v;
}

export function ProductImportDialog({ existingCodes }: { existingCodes: string[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [fileName, setFileName] = useState("");
  const [parsing, setParsing] = useState(false);
  const [importing, startImport] = useTransition();

  function reset() {
    setResult(null);
    setFileName("");
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setParsing(true);
    try {
      const ExcelJS = await loadExcelJS();
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await file.arrayBuffer());
      const ws = wb.worksheets[0];
      if (!ws) throw new Error("File không có sheet nào");

      const headers = (ws.getRow(1).values as unknown[]) ?? [];
      const raws: Record<string, unknown>[] = [];
      ws.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return; // bỏ dòng header
        const obj: Record<string, unknown> = {};
        row.eachCell((cell, col) => {
          const h = headers[col];
          if (h != null) obj[String(h)] = cellValue(cell.value);
        });
        if (Object.keys(obj).length) raws.push(obj);
      });

      setResult(mapRowsToProducts(raws, existingCodes));
    } catch (err) {
      toast.error("Không đọc được file: " + (err as Error).message);
      reset();
    } finally {
      setParsing(false);
      e.target.value = ""; // cho phép chọn lại cùng 1 file
    }
  }

  async function downloadTemplate() {
    const ExcelJS = await loadExcelJS();
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("San pham");
    ws.columns = TEMPLATE_HEADERS.map((h) => ({ header: h, key: h, width: 24 }));
    ws.getRow(1).font = { bold: true };
    ws.addRow(["XE-009", "Xe đạp điện mẫu ABC", 15000000, 3, "có"]);
    ws.addRow(["PK-009", "Phụ kiện mẫu XYZ", 250000, 10, "có"]);
    const buf = await wb.xlsx.writeBuffer();
    const url = URL.createObjectURL(
      new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "mau-nhap-san-pham.xlsx";
    a.click();
    URL.revokeObjectURL(url);
  }

  function confirm() {
    if (!result || result.validCount === 0) return;
    const rows = result.rows.filter((r) => r.data).map((r) => r.data!);
    startImport(async () => {
      const res = await importProducts(rows);
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success(`Đã nhập: ${res.created} mới, ${res.updated} cập nhật`);
      setOpen(false);
      reset();
      router.refresh();
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <DialogTrigger
        render={
          <Button variant="outline">
            <FileSpreadsheet className="size-4" /> Nhập Excel
          </Button>
        }
      />
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Nhập sản phẩm từ Excel</DialogTitle>
          <DialogDescription>
            Cột: Mã, Tên sản phẩm, Giá bán, Tồn tối thiểu, Đang bán. Mã đã có sẽ được cập nhật
            (giữ nguyên tồn kho & giá vốn). Tồn kho nhập qua phiếu nhập.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={downloadTemplate}>
              <Download className="size-4" /> Tải file mẫu
            </Button>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm hover:bg-muted">
              <Upload className="size-4" />
              {fileName || "Chọn file .xlsx"}
              <input
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="hidden"
                onChange={onFile}
              />
            </label>
            {parsing && <span className="text-sm text-muted-foreground">Đang đọc...</span>}
          </div>

          {result && (
            <>
              <div className="flex flex-wrap gap-3 text-sm">
                <span className="rounded bg-emerald-100 px-2 py-1 text-emerald-700">
                  {result.newCount} mới
                </span>
                <span className="rounded bg-blue-100 px-2 py-1 text-blue-700">
                  {result.updateCount} cập nhật
                </span>
                {result.invalidCount > 0 && (
                  <span className="rounded bg-red-100 px-2 py-1 text-red-700">
                    {result.invalidCount} lỗi (sẽ bỏ qua)
                  </span>
                )}
              </div>

              <div className="max-h-72 overflow-auto rounded-lg border text-sm">
                <table className="w-full">
                  <thead className="sticky top-0 bg-muted">
                    <tr className="text-left">
                      <th className="p-2">Dòng</th>
                      <th className="p-2">Mã</th>
                      <th className="p-2">Tên</th>
                      <th className="p-2 text-right">Giá bán</th>
                      <th className="p-2">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((r) => (
                      <tr key={r.index} className="border-t">
                        <td className="p-2 text-muted-foreground">{r.index}</td>
                        {r.data ? (
                          <>
                            <td className="p-2 font-mono">{r.data.code}</td>
                            <td className="p-2">{r.data.name}</td>
                            <td className="p-2 text-right">{formatVND(r.data.list_price)}</td>
                            <td className="p-2">
                              <span
                                className={
                                  r.isUpdate ? "text-blue-600" : "text-emerald-600"
                                }
                              >
                                {r.isUpdate ? "Cập nhật" : "Mới"}
                              </span>
                            </td>
                          </>
                        ) : (
                          <td className="p-2 text-red-600" colSpan={4}>
                            ⚠️ {r.error}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={reset}>
                  Chọn file khác
                </Button>
                <Button onClick={confirm} disabled={importing || result.validCount === 0}>
                  {importing
                    ? "Đang nhập..."
                    : `Nhập ${result.validCount} sản phẩm`}
                </Button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
