"use client";

import { SignInButton, UserButton } from "@clerk/nextjs";
import {
  Calendar01Icon,
  Clock01Icon,
  MagicWand01Icon,
  ShoppingBag01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Authenticated, Unauthenticated, useQuery } from "convex/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "../../../convex/_generated/api";

const TABS = [
  { href: "/app", label: "Hoy", icon: Clock01Icon },
  { href: "/app/plan", label: "Plan", icon: Calendar01Icon },
  { href: "/app/shop", label: "Compra", icon: ShoppingBag01Icon },
  { href: "/app/generate", label: "Nuevo", icon: MagicWand01Icon },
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
      <header className="border-b border-border px-4 py-3">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider">
            platto
            {activePlan && (
              <span className="size-1.5 rounded-full bg-primary" />
            )}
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
                  className="text-xs font-bold uppercase tracking-wider hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  type="button"
                >
                  Sign in
                </button>
              </SignInButton>
            </Unauthenticated>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto max-w-4xl">{children}</div>
      </main>

      <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-border bg-background pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-4xl">
          {TABS.map((tab) => {
            const isActive =
              tab.href === "/app"
                ? pathname === "/app"
                : pathname.startsWith(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-bold uppercase tracking-wider transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                  isActive ? "text-foreground" : "text-muted-foreground"
                }`}
              >
                {isActive && (
                  <span className="absolute top-0 left-0 right-0 h-0.5 bg-primary" />
                )}
                <HugeiconsIcon
                  icon={tab.icon}
                  size={18}
                  strokeWidth={isActive ? 2 : 1.5}
                />
                {tab.label}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Spacer for fixed bottom nav */}
      <div className="h-14" />
    </div>
  );
}
