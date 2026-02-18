"use client";

import { SignInButton, UserButton, useUser } from "@clerk/nextjs";
import { Authenticated, Unauthenticated } from "convex/react";
import Link from "next/link";

const ALLOWED_EMAIL = "santi.gamo@gmail.com";

function AppLink() {
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress;
  if (email !== ALLOWED_EMAIL) return null;

  return (
    <Link
      href="/app"
      className="text-xs font-bold uppercase tracking-wider hover:text-primary transition-colors"
    >
      Open app
    </Link>
  );
}

export function LandingHeader() {
  return (
    <div className="flex items-center justify-between py-4">
      <span className="text-lg font-bold uppercase tracking-widest text-primary">
        platto
      </span>
      <div className="flex items-center gap-4">
        <Authenticated>
          <AppLink />
          <UserButton />
        </Authenticated>
        <Unauthenticated>
          <SignInButton mode="modal">
            <button
              type="button"
              className="text-xs font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
            >
              Sign in
            </button>
          </SignInButton>
        </Unauthenticated>
      </div>
    </div>
  );
}
