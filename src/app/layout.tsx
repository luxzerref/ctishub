import type { Metadata } from "next";
import type { ReactNode } from "react";

import { SessionProvider } from "@/components/auth/session-provider";
import { AppShell } from "@/components/layout/app-shell";

import "./globals.css";

export const metadata: Metadata = {
  title: "CTIS Hub — Visual Preview",
  description: "CTIS Cosmic Pixel visual migration preview with synthetic data.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="id">
      <body className="pixel-grid">
        <SessionProvider>
          <AppShell>{children}</AppShell>
        </SessionProvider>
      </body>
    </html>
  );
}
