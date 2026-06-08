import { requireUser } from "@/lib/auth";
import { Nav } from "@/components/nav";
import { LogoutButton } from "@/components/logout-button";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await requireUser();

  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-3">
          <div className="flex items-center justify-between gap-4">
            <span className="text-base font-semibold">🛵 Bán hàng xe đạp điện</span>
            <div className="flex items-center gap-3">
              <span className="hidden text-sm text-muted-foreground sm:inline">
                {profile.full_name}
                <span className="ml-1 rounded bg-muted px-1.5 py-0.5 text-xs">
                  {profile.role === "master" ? "Chủ" : "Nhân viên"}
                </span>
              </span>
              <LogoutButton />
            </div>
          </div>
          <Nav role={profile.role} />
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
    </div>
  );
}
