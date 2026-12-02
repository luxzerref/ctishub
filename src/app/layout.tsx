import type { Metadata } from "next";
import type { ReactNode } from "react";

import { SessionProvider } from "@/components/auth/session-provider";
import { SessionLock } from "@/components/auth/session-lock";
import { AppShell } from "@/components/layout/app-shell";

import "./globals.css";
import "../styles/tokens.css";
import "../styles/ctis-primitives.css";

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
            __html: `(function(){var d=document.documentElement;var t="light",a="sage",n="normal";try{var s=localStorage.getItem("justctis.theme"),c=localStorage.getItem("justctis.accent"),p=localStorage.getItem("justctis.density");if(["light","dark","system"].includes(s))t=s;if(["sage","sky","lavender","rose","peach","mint","teal","indigo"].includes(c))a=c;if(["compact","normal","comfortable"].includes(p))n=p;}catch(e){}var dark=false;try{dark=window.matchMedia("(prefers-color-scheme: dark)").matches;}catch(e){}d.dataset.theme=t==="system"?(dark?"dark":"light"):t;d.dataset.themePreference=t;d.dataset.accent=a;d.dataset.density=n;})();`,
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
