"use client";

import { SignInButton, UserButton } from "@clerk/nextjs";
import { Authenticated, Unauthenticated, useQuery } from "convex/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "../../../convex/_generated/api";

const TABS = [
  { href: "/app", label: "Hoy" },
  { href: "/app/plan", label: "Plan" },
  { href: "/app/shop", label: "Compra" },
  { href: "/app/generate", label: "Nuevo" },
] as const;

function getWeekLabel(startDateISO: string | undefined) {
  if (!startDateISO) return "";
  const d = new Date(`${startDateISO}T00:00:00`);
  const oneJan = new Date(d.getFullYear(), 0, 1);
  const weekNum = Math.ceil(
    ((d.getTime() - oneJan.getTime()) / 86400000 + oneJan.getDay() + 1) / 7,
  );
  const month = d.toLocaleDateString("es", { month: "2-digit" });
  return `W${String(weekNum).padStart(2, "0")} · ${d.getFullYear()}-${month}`;
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const activePlan = useQuery(api.dietPlans.getActive, {});
  const pathname = usePathname();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between border-b border-border px-4 py-3">
        <span className="text-sm font-bold uppercase tracking-wider">
          platto
        </span>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground">
            {getWeekLabel(activePlan?.startDateISO)}
          </span>
          <Authenticated>
            <UserButton />
          </Authenticated>
          <Unauthenticated>
            <SignInButton mode="modal">
              <button
                className="text-xs font-bold uppercase tracking-wider"
                type="button"
              >
                Sign in
              </button>
            </SignInButton>
          </Unauthenticated>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-4 py-4">{children}</main>

      <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-border bg-background">
        <div className="flex">
          {TABS.map((tab) => {
            const isActive =
              tab.href === "/app"
                ? pathname === "/app"
                : pathname.startsWith(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`flex-1 py-3 text-center text-xs font-bold uppercase tracking-wider transition-colors ${
                  isActive
                    ? "bg-foreground text-background"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Spacer for fixed bottom nav */}
      <div className="h-[46px]" />
    </div>
  );
}
