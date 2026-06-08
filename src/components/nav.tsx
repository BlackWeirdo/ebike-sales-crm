"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Package,
  PackagePlus,
  Users,
  ShoppingCart,
  Wallet,
  Receipt,
} from "lucide-react";
import type { Role } from "@/lib/types";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: React.ElementType };

const MASTER_LINKS: NavItem[] = [
  { href: "/", label: "Tổng quan", icon: LayoutDashboard },
  { href: "/sales", label: "Đơn hàng", icon: ShoppingCart },
  { href: "/products", label: "Sản phẩm", icon: Package },
  { href: "/goods-receipts", label: "Nhập hàng", icon: PackagePlus },
  { href: "/customers", label: "Khách hàng", icon: Users },
  { href: "/payments", label: "Thanh toán", icon: Receipt },
  { href: "/debt", label: "Công nợ", icon: Wallet },
];

const STAFF_LINKS: NavItem[] = [
  { href: "/sales", label: "Đơn của tôi", icon: ShoppingCart },
  { href: "/sales/new", label: "Tạo đơn", icon: PackagePlus },
];

export function Nav({ role }: { role: Role }) {
  const pathname = usePathname();
  const links = role === "master" ? MASTER_LINKS : STAFF_LINKS;

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <nav className="flex gap-1 overflow-x-auto">
      {links.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          className={cn(
            "flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors",
            isActive(href)
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          <Icon className="size-4" />
          {label}
        </Link>
      ))}
    </nav>
  );
}
