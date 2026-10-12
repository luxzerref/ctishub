import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";

export const metadata: Metadata = {
  title: "CTIS Hub — Visual Preview",
  description: "CTIS Cosmic Pixel visual migration preview with synthetic data.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="id">
      <body className="pixel-grid">{children}</body>
    </html>
  );
}
