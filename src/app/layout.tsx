import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { headers } from "next/headers";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "EO — Engineer OS",
  description: "Build yourself before you build products.",
};

// Required for the nonce-based CSP in proxy.ts: nonces are per-request, and
// Next only stamps them onto its own scripts during dynamic (per-request)
// rendering — a statically-optimized page would ship with no nonce and get
// silently blocked by the browser. Every route here is either session-gated
// or auth-form-driven anyway, so there's no static-optimization win being
// given up. See node_modules/next/dist/docs/.../content-security-policy.md.
export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // next-themes injects its own inline script (to set the theme class before
  // hydration and avoid a flash) — Next only auto-nonces scripts IT injects,
  // not a third-party library's, so this has to be threaded through by hand
  // or the CSP in proxy.ts blocks it. See docs/ARCHITECTURE.md ("Security").
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      {/* suppressHydrationWarning: some browser extensions (ad blockers,
          ColorZilla, etc.) inject attributes like cz-shortcut-listen onto
          <body> before React hydrates — a false-positive mismatch, not a
          real bug in this app. */}
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange nonce={nonce}>
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
