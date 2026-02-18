import Link from "next/link";
import { InteractiveDemo } from "@/components/interactive-demo";
import { LandingHeader } from "@/components/landing-auth";
import { WaitlistForm } from "@/components/waitlist-form";

export default function Home() {
  return (
    <main className="mx-auto max-w-2xl px-6">
      <LandingHeader />

      {/* Hero */}
      <section className="py-16 sm:py-24 pb-16">
        <h1 className="text-4xl sm:text-5xl font-bold leading-tight tracking-tight mb-6 text-balance">
          I stopped seeing my nutritionist. I didn't stop eating well.
        </h1>
        <p className="text-lg text-muted-foreground leading-relaxed mb-10">
          Platto turns your old diet plans into fresh weekly meals + grocery
          lists.
        </p>
        <Link
          href="#waitlist"
          className="inline-flex h-10 items-center px-6 bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          Join the waitlist
        </Link>
      </section>

      {/* Interactive Demo */}
      <section className="pb-24">
        <InteractiveDemo />
      </section>

      {/* Who this is for */}
      <section className="pb-24">
        <p className="text-base leading-relaxed text-muted-foreground">
          If you've been to a nutritionist, have the diet plans buried in a
          drawer somewhere, and now you're winging your meals every week… this
          is for you.
        </p>
        <p className="text-base leading-relaxed text-muted-foreground mt-4">
          Platto reads those diets, understands what you can eat, and builds
          your weekly plan with a grocery list. No new apps to fill out. No
          starting from scratch.
        </p>
        <p className="text-sm text-muted-foreground mt-4">
          Built by someone who actually followed a diet for a year.
        </p>
      </section>

      {/* Waitlist */}
      <section id="waitlist" className="pb-24">
        <p className="text-base leading-relaxed mb-6">
          Be the first to try Platto. Drop your email and I'll let you know when
          it's ready.
        </p>
        <WaitlistForm />
      </section>

      {/* Footer */}
      <footer className="pb-12 text-center">
        <p className="text-sm text-muted-foreground">
          platto · built by{" "}
          <a
            href="https://x.com/imsantigamo"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-4 hover:text-foreground transition-colors"
          >
            @imsantigamo
          </a>
        </p>
      </footer>
    </main>
  );
}
