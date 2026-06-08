import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Ép quan hệ "to-one" của Supabase (client chưa gen type → suy ra dạng mảng,
 * nhưng runtime là object). Trả object đã ép kiểu hoặc null.
 */
export function one<T>(rel: unknown): T | null {
  return (rel as T | null) ?? null
}
