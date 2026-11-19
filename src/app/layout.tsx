import type { Metadata } from "next";
import type { ReactNode } from "react";

import { SessionProvider } from "@/components/auth/session-provider";
import { SessionLock } from "@/components/auth/session-lock";
import { AppShell } from "@/components/layout/app-shell";

import "./globals.css";

export const metadata: Metadata = {
  title: "JUSTCTIS HUB",
  description: "JUSTCTIS HUB — integrated CTIS management workspace.",
  icons: {
    icon: "/assets/justctis-shield.png",
    shortcut: "/assets/justctis-shield.png",
    apple: "/assets/justctis-shield.png",
  },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("justctis.theme");var a=localStorage.getItem("justctis.accent");document.documentElement.dataset.theme=t==="dark"?"dark":"light";if(["sage","sky","lavender","rose","peach","mint"].includes(a))document.documentElement.dataset.accent=a;}catch(e){}})();`,
          }}
        />
      </head>
      <body className="pixel-grid">
        <SessionProvider>
          <AppShell>{children}</AppShell>
          <SessionLock />
        </SessionProvider>
      </body>
    </html>
  );
}
