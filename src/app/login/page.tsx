import Image from "next/image";

import { LoginForm } from "@/components/auth/login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams?: Promise<{ reason?: string }>;
}) {
  const params = await searchParams;
  const sessionChanged = params?.reason === "access-changed";

  return (
    <div className="login-page">
      <section aria-labelledby="login-hero-title" className="login-hero">
        <div className="login-hero-inner">
          <header className="login-brand">
            <Image
              alt="Lambang CTIS"
              className="login-brand-emblem"
              height={80}
              priority
              src="/assets/justctis-shield.png"
              width={66}
            />
            <div className="login-brand-identity">
              <div className="login-brand-name">
                JUST<span>CTIS</span> HUB
              </div>
              <div className="login-brand-tagline">CTIS INTEGRATED WORKSPACE</div>
            </div>
            <span className="login-brand-version">v1.0</span>
          </header>

          <div className="login-hero-copy">
            <h2 id="login-hero-title">
              Justified &amp; Targeted
              <br />
              Cyber Threat Information
              <br />
              Sharing
            </h2>
            <p>
              Platform terintegrasi untuk pengelolaan stakeholder, aktivitas,
              aset, dan pelaporan di lingkungan CTIS.
            </p>
          </div>
        </div>

        <div aria-hidden="true" className="login-hero-cityscape" />
      </section>

      <section aria-label="Autentikasi JUSTCTIS HUB" className="login-auth-side">
        <div className="login-auth-stack">
          <LoginForm sessionChanged={sessionChanged} />

          <footer className="login-footer">
            <p>
              <strong>JUSTCTIS HUB</strong>
              <span>v1.0</span>
              <span aria-hidden="true">|</span>
              CTIS Integrated Workspace
            </p>
            <p>© 2026 CTIS. Seluruh hak cipta dilindungi.</p>
          </footer>
        </div>
      </section>
    </div>
  );
}
