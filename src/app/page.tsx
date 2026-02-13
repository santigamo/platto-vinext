import Link from "next/link";
import { DemoVideo } from "@/components/demo-video";
import { WaitlistForm } from "@/components/waitlist-form";

const steps = [
  {
    cmd: "$ platto ingest",
    output: "Extracting text...\nParsing meals...\n12 dishes found.",
  },
  {
    cmd: "$ platto generate",
    output: "Mon–Sat planned.\n36 meals, 0 conflicts.",
  },
  {
    cmd: "$ platto shopping",
    output: "Chicken 1.2kg\nRice 500g\nBroccoli 3u\n...",
  },
];

export default function Home() {
  return (
    <div className="mx-auto max-w-2xl px-6">
      {/* Hero */}
      <section className="py-24 pb-16">
        <p className="text-sm text-muted-foreground mb-8">platto</p>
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

      {/* Visual Flow */}
      <section className="pb-16">
        <div className="flex flex-col sm:flex-row items-stretch gap-3">
          {steps.map((step, i) => (
            <div key={step.cmd} className="contents">
              <div className="border border-border p-4 flex-1 min-w-0">
                <p className="text-xs font-medium mb-2">{step.cmd}</p>
                <pre className="text-xs text-muted-foreground whitespace-pre leading-relaxed">
                  {step.output}
                </pre>
              </div>
              {i < steps.length - 1 && (
                <>
                  <span className="hidden sm:flex items-center text-muted-foreground text-sm">
                    →
                  </span>
                  <span className="flex sm:hidden justify-center text-muted-foreground text-sm py-1">
                    ↓
                  </span>
                </>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Demo video — drop demo.mp4 in public/ to enable */}
      <section className="pb-24">
        <DemoVideo />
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
