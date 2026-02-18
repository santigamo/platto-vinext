import { ClerkProvider } from "@clerk/nextjs";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata } from "next";
import { Geist_Mono, JetBrains_Mono } from "next/font/google";
import { ConvexClientProvider } from "@/components/convex-client-provider";
import "./globals.css";

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.platto.food"),
  title: "Platto — Turn old diet plans into fresh weekly meals",
  description:
    "Platto reads your nutritionist's diet plans and builds weekly meals with a grocery list. No new apps. No starting from scratch.",
  openGraph: {
    title: "Platto — Turn old diet plans into fresh weekly meals",
    description:
      "Platto reads your nutritionist's diet plans and builds weekly meals with a grocery list.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Platto — Turn old diet plans into fresh weekly meals",
    description:
      "Platto reads your nutritionist's diet plans and builds weekly meals with a grocery list.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={jetbrainsMono.variable}>
      <body className={`${geistMono.variable} antialiased`}>
        <ClerkProvider signInFallbackRedirectUrl="/app">
          <ConvexClientProvider>{children}</ConvexClientProvider>
        </ClerkProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
