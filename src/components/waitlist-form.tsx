"use client";

import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

export function WaitlistForm() {
  const join = useMutation(api.waitlist.join);
  const [status, setStatus] = useState<
    "idle" | "submitting" | "joined" | "already" | "error"
  >("idle");

  if (status === "joined") {
    return (
      <div role="status">
        <p className="text-sm text-muted-foreground">
          You're in. I'll keep you posted.
        </p>
      </div>
    );
  }

  if (status === "already") {
    return (
      <div role="status">
        <p className="text-sm text-muted-foreground">
          You're already on the list.
        </p>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-3 sm:flex-row"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const email = new FormData(form).get("email") as string;
        setStatus("submitting");
        try {
          const result = await join({ email });
          setStatus(result.alreadyJoined ? "already" : "joined");
        } catch {
          setStatus("error");
        }
      }}
    >
      <Input
        type="email"
        name="email"
        placeholder="you@example.com"
        required
        aria-label="Email address"
        className="sm:w-64"
      />
      <Button type="submit" disabled={status === "submitting"} className="h-10">
        {status === "submitting" ? "Joining\u2026" : "Join"}
      </Button>
      {status === "error" && (
        <div role="status">
          <p className="text-sm text-destructive">
            Something went wrong. Please try again.
          </p>
        </div>
      )}
    </form>
  );
}
