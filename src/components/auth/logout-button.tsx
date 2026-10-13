"use client";

import { signOut } from "next-auth/react";

export function LogoutButton() {
  return (
    <button
      className="profile-button"
      onClick={() => void signOut({ callbackUrl: "/login" })}
      type="button"
    >
      <span>
        <strong>Keluar</strong>
        <small>Sesi CTIS</small>
      </span>
    </button>
  );
}
