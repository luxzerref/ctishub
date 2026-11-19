"use client";

import { signIn } from "next-auth/react";
import { useState } from "react";
import type { FormEvent } from "react";

export function LoginForm({ sessionChanged = false }: { sessionChanged?: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    const formData = new FormData(event.currentTarget);
    try {
      const result = await signIn("credentials", {
        email: formData.get("email"),
        password: formData.get("password"),
        callbackUrl: "/stakeholders",
        redirect: false,
      });

      if (!result || result.error) {
        setError("Email atau kata sandi tidak valid.");
        return;
      }

      window.location.assign(result.url ?? "/stakeholders");
    } catch {
      setError("Permintaan login gagal. Silakan coba kembali.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section aria-labelledby="login-title" className="login-card">
      <h1 id="login-title">
        Masuk ke JUST<span className="login-ctis-word">CTIS</span> HUB
      </h1>

      {sessionChanged ? (
        <p className="login-session-notice" role="status">
          Sesi sebelumnya telah berakhir karena perubahan hak akses atau status
          akun. Silakan login kembali untuk melanjutkan.
        </p>
      ) : null}

      <form className="login-form" method="post" onSubmit={handleSubmit}>
        <div className="login-form-field">
          <label htmlFor="ctis-login-email">Email</label>
          <div className="login-input-wrap">
            <svg aria-hidden="true" className="login-field-icon" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
              <rect height="14" rx="2" width="18" x="3" y="5" />
              <path d="m4 7 8 6 8-6" />
            </svg>
            <input
              autoCapitalize="none"
              autoComplete="username"
              autoCorrect="off"
              id="ctis-login-email"
              name="email"
              placeholder="nama@ctis.go.id"
              required
              spellCheck={false}
              type="email"
            />
          </div>
        </div>

        <div className="login-form-field">
          <label htmlFor="ctis-login-password">Kata Sandi</label>
          <div className="login-input-wrap">
            <svg aria-hidden="true" className="login-field-icon" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
              <rect height="11" rx="2" width="16" x="4" y="10" />
              <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3" />
            </svg>
            <input
              autoComplete="current-password"
              id="ctis-login-password"
              name="password"
              placeholder="Masukkan kata sandi"
              required
              type={showPassword ? "text" : "password"}
            />
            <button
              aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              aria-pressed={showPassword}
              className="login-password-toggle"
              onClick={() => setShowPassword((current) => !current)}
              type="button"
            >
              <svg aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
                <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z" />
                <circle cx="12" cy="12" r="2.8" />
                {showPassword ? <path d="M3 21 21 3" /> : null}
              </svg>
            </button>
          </div>
        </div>

        {error ? (
          <p aria-live="assertive" className="login-error" role="alert">
            {error}
          </p>
        ) : null}

        <button className="login-submit" disabled={submitting} type="submit">
          <svg aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
            <path d="M9 3h9a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H9" />
            <path d="M3 12h12m-5-5 5 5-5 5" />
          </svg>
          {submitting ? "Memeriksa..." : "Masuk"}
        </button>
      </form>

      <div className="login-access-notice" role="note">
        <svg aria-hidden="true" className="login-shield-icon" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
          <path d="M12 2 4 5v6c0 5.4 3.4 9.5 8 11 4.6-1.5 8-5.6 8-11V5Z" />
          <path d="m8.5 12 2.5 2.5 4.8-5" />
        </svg>
        <p>
          Akses terbatas khusus personil tim Cyber Threat Intelligence (CTI)
          Direktorat Deteksi Ancaman Siber
        </p>
      </div>
    </section>
  );
}
