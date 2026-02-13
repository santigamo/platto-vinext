"use client";

import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

export function WaitlistForm() {
  const join = useMutation(api.waitlist.join);
  const [status, setStatus] = useState<
    "idle" | "submitting" | "joined" | "already"
  >("idle");

  if (status === "joined") {
    return (
      <p className="text-sm text-muted-foreground">
        You're in. I'll keep you posted.
      </p>
    );
  }

  if (status === "already") {
    return (
      <p className="text-sm text-muted-foreground">
        You're already on the list.
      </p>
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
        const result = await join({ email });
        setStatus(result.alreadyJoined ? "already" : "joined");
      }}
    >
      <Input
        type="email"
        name="email"
        placeholder="you@example.com"
        required
        className="sm:w-64"
      />
      <Button type="submit" disabled={status === "submitting"}>
        {status === "submitting" ? "Joining..." : "Notify me"}
      </Button>
    </form>
  );
}
