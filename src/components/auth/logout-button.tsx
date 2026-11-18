"use client";

import { signOut } from "next-auth/react";

import { Icon } from "@/components/ui/icon";

export function LogoutButton() {
  return (
    <button
      aria-label="Keluar dari JUSTCTIS HUB"
      className="icon-button logout-icon-button"
      onClick={() => void signOut({ callbackUrl: "/login" })}
      title="Keluar"
      type="button"
    >
      <Icon name="log-out" />
    </button>
  );
}
