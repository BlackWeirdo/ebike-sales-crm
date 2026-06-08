import * as React from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

export type Column<T> = {
  key: string;
  header: string;
  /** Render giá trị ô. */
  cell: (row: T) => React.ReactNode;
  className?: string;
  /** Ẩn cột này trên mobile (cards) nếu cần — mặc định hiện. */
  hideOnCard?: boolean;
};

type Props<T> = {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  empty?: string;
  /** Bấm vào dòng (tùy chọn). */
  onRowHref?: (row: T) => string;
};

/**
 * Bảng responsive: >= md hiển thị dạng bảng; < md hiển thị dạng thẻ (card).
 * Server component thuần — không cần "use client".
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  empty = "Chưa có dữ liệu",
  onRowHref,
}: Props<T>) {
  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
        {empty}
      </div>
    );
  }

  return (
    <>
      {/* Desktop */}
      <div className="hidden overflow-x-auto rounded-lg border md:block">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((c) => (
                <TableHead key={c.key} className={c.className}>
                  {c.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const href = onRowHref?.(row);
              return (
                <TableRow
                  key={rowKey(row)}
                  className={cn(href && "cursor-pointer")}
                >
                  {columns.map((c) => (
                    <TableCell key={c.key} className={c.className}>
                      {href ? (
                        <a href={href} className="block">
                          {c.cell(row)}
                        </a>
                      ) : (
                        c.cell(row)
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Mobile cards */}
      <div className="space-y-3 md:hidden">
        {rows.map((row) => {
          const href = onRowHref?.(row);
          const inner = (
            <div className="space-y-1.5 rounded-lg border p-3">
              {columns
                .filter((c) => !c.hideOnCard)
                .map((c) => (
                  <div key={c.key} className="flex justify-between gap-3 text-sm">
                    <span className="text-muted-foreground">{c.header}</span>
                    <span className="text-right font-medium">{c.cell(row)}</span>
                  </div>
                ))}
            </div>
          );
          return href ? (
            <a key={rowKey(row)} href={href} className="block">
              {inner}
            </a>
          ) : (
            <div key={rowKey(row)}>{inner}</div>
          );
        })}
      </div>
    </>
  );
}
