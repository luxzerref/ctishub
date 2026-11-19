"use client";

import { signOut, useSession } from "next-auth/react";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { Icon } from "@/components/ui/icon";

export const SESSION_CHECK_INTERVAL_MS = 10_000;
export const SESSION_INVALIDATED_EVENT = "ctis:session-invalidated";
const LOGIN_REDIRECT = "/login?reason=access-changed";

export function isSessionRevokedResponse(status: number): boolean {
  // 403 means that a valid session lacks one particular permission.
  // Transient server failures (5xx) are not session revocations.
  return status === 401;
}

export function SessionExpiredDialog({ onLogin }: { onLogin: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const loginRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!dialog.open) dialog.showModal();
    loginRef.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      aria-describedby="session-lock-description"
      aria-labelledby="session-lock-title"
      aria-modal="true"
      className="session-lock-dialog"
      onCancel={(event) => event.preventDefault()}
      ref={dialogRef}
      role="alertdialog"
    >
      <div aria-hidden="true" className="session-lock-symbol">
        <Icon name="lock" />
      </div>
      <div className="session-lock-eyebrow">KEAMANAN AKUN CTIS</div>
      <h2 id="session-lock-title">Sesi Anda telah berakhir</h2>
      <p id="session-lock-description">
        Hak akses akun Anda mungkin telah berubah. Demi keamanan, halaman ini
        dikunci. Silakan masuk kembali untuk menggunakan hak akses terbaru.
      </p>
      <button className="action-button session-lock-action" onClick={onLogin} ref={loginRef} type="button">
        Masuk kembali
      </button>
      <p className="session-lock-note">Anda akan diarahkan ke halaman masuk secara otomatis.</p>
    </dialog>
  );
}

/**
 * Polling provides bounded detection without a persistent connection:
 * - checks immediately, every 10s while the tab is visible, and on focus
 * - listens for a 401 from shared administration API requests
 * - ignores 403 and transient errors
 * - locks the entire document using a native modal dialog before logout.
 */
export function SessionLock() {
  const pathname = usePathname();
  const { status } = useSession();
  const [locked, setLocked] = useState(false);
  const lockedRef = useRef(false);
  const leavingRef = useRef(false);

  const lock = useCallback(() => {
    if (lockedRef.current) return;
    lockedRef.current = true;
    setLocked(true);
  }, []);

  const returnToLogin = useCallback(async () => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    try {
      // Clear the stale JWT and client-side NextAuth session before navigating.
      await signOut({ redirect: false, callbackUrl: LOGIN_REDIRECT });
    } catch {
      // The server-side session guard still prevents access if logout fails.
    }
    window.location.replace(LOGIN_REDIRECT);
  }, []);

  useEffect(() => {
    if (!locked) return;
    const redirectTimer = window.setTimeout(() => void returnToLogin(), 4_000);
    return () => window.clearTimeout(redirectTimer);
  }, [locked, returnToLogin]);

  useEffect(() => {
    if (pathname === "/login" || status !== "authenticated" || locked) return;

    let cancelled = false;
    let checking = false;
    const checkSession = async () => {
      if (checking || document.visibilityState === "hidden") return;
      checking = true;
      try {
        const response = await fetch("/api/v1/auth/session-status", {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!cancelled && isSessionRevokedResponse(response.status)) lock();
      } catch {
        // Offline / connectivity problems are not authorization decisions.
      } finally {
        checking = false;
      }
    };

    const onFocus = () => void checkSession();
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void checkSession();
    };
    const interval = window.setInterval(() => void checkSession(), SESSION_CHECK_INTERVAL_MS);
    window.addEventListener("focus", onFocus);
    window.addEventListener(SESSION_INVALIDATED_EVENT, lock);
    document.addEventListener("visibilitychange", onVisibilityChange);
    void checkSession();

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener(SESSION_INVALIDATED_EVENT, lock);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [lock, locked, pathname, status]);

  return locked ? <SessionExpiredDialog onLogin={() => void returnToLogin()} /> : null;
}
