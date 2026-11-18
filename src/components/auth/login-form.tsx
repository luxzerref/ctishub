"use client";

import { signIn } from "next-auth/react";
import { useState } from "react";
import type { FormEvent } from "react";

export function LoginForm() {
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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
    <section aria-labelledby="login-title" className="panel" style={{ maxWidth: 480, margin: "48px auto" }}>
      <div className="panel-head">
        <div className="panel-head-left">
          <div>
            <h1 id="login-title">Masuk ke CTIS</h1>
            <p>Akses internal. Akun dibuat melalui proses provisioning yang disetujui.</p>
          </div>
        </div>
      </div>
      <form method="post" className="form-grid" onSubmit={handleSubmit} style={{ padding: 20 }}>
        <label className="field">
          Email
          <input autoComplete="username" name="email" required type="email" />
        </label>
        <label className="field">
          Kata sandi
          <input autoComplete="current-password" name="password" required type="password" />
        </label>
        {error ? (
          <p aria-live="assertive" className="error-text" role="alert">
            {error}
          </p>
        ) : null}
        <div className="form-actions">
          <button className="action-button" disabled={submitting} type="submit">
            {submitting ? "Memeriksa..." : "Masuk"}
          </button>
        </div>
      </form>
    </section>
  );
}
