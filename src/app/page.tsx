import Link from "next/link";
import { InteractiveDemo } from "@/components/interactive-demo";
import { WaitlistForm } from "@/components/waitlist-form";

export default function Home() {
  return (
    <div className="mx-auto max-w-2xl px-6">
      {/* Hero */}
      <section className="py-24 pb-16">
        <p className="text-lg font-bold text-primary mb-8">platto</p>
        <h1 className="text-4xl sm:text-5xl font-bold leading-tight tracking-tight mb-6">
          I stopped seeing my nutritionist. I didn't stop eating well.
        </h1>
        <p className="text-lg text-muted-foreground leading-relaxed mb-10">
          Platto turns your old diet plans into fresh weekly meals + grocery
          lists.
        </p>
        <Link
          href="#waitlist"
          className="inline-flex h-10 items-center px-6 bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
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
          drawer somewhere, and now you're winging your meals every week... this
          is for you. Platto reads those diets, understands what you can eat,
          and builds your weekly plan with a grocery list. No new apps to fill
          out. No starting from scratch.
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
        <p className="text-sm text-muted-foreground">platto</p>
      </footer>
    </div>
  );
}
