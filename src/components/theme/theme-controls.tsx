"use client";

import { useEffect, useState } from "react";

export type ThemeMode = "light" | "dark";
export type AccentName = "sage" | "sky" | "lavender" | "rose" | "peach" | "mint";

const THEME_KEY = "justctis.theme";
const ACCENT_KEY = "justctis.accent";

const accentOptions: ReadonlyArray<{ value: AccentName; label: string }> = [
  { value: "sage", label: "Sage" },
  { value: "sky", label: "Biru pastel" },
  { value: "lavender", label: "Lavender" },
  { value: "rose", label: "Rose" },
  { value: "peach", label: "Peach" },
  { value: "mint", label: "Mint" },
];

function isAccent(value: string | null): value is AccentName {
  return accentOptions.some((option) => option.value === value);
}

function applyTheme(mode: ThemeMode, accent: AccentName) {
  document.documentElement.dataset.theme = mode;
  document.documentElement.dataset.accent = accent;
}

export function ThemeControls() {
  const [mode, setMode] = useState<ThemeMode>("light");
  const [accent, setAccent] = useState<AccentName>("sage");

  useEffect(() => {
    function synchronize() {
      let nextMode: ThemeMode = "light";
      let nextAccent: AccentName = "sage";

      try {
        nextMode = localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
        const savedAccent = localStorage.getItem(ACCENT_KEY);
        if (isAccent(savedAccent)) nextAccent = savedAccent;
      } catch {
        // Storage is optional; the theme still works without it.
      }

      setMode(nextMode);
      setAccent(nextAccent);
      applyTheme(nextMode, nextAccent);
    }

    synchronize();
    window.addEventListener("storage", synchronize);
    return () => window.removeEventListener("storage", synchronize);
  }, []);

  function chooseMode(next: ThemeMode) {
    setMode(next);
    applyTheme(next, accent);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Preferences remain active for this page even if storage is blocked.
    }
  }

  function chooseAccent(next: AccentName) {
    setAccent(next);
    applyTheme(mode, next);
    try {
      localStorage.setItem(ACCENT_KEY, next);
    } catch {
      // Preferences remain active for this page even if storage is blocked.
    }
  }

  return (
    <div className="theme-controls" aria-label="Preferensi tampilan">
      <div className="theme-mode-group" role="group" aria-label="Mode tampilan">
        <button
          aria-pressed={mode === "light"}
          className="theme-mode-button"
          onClick={() => chooseMode("light")}
          type="button"
        >
          <span aria-hidden="true">☼</span> Light
        </button>
        <button
          aria-pressed={mode === "dark"}
          className="theme-mode-button"
          onClick={() => chooseMode("dark")}
          type="button"
        >
          <span aria-hidden="true">☾</span> Dark
        </button>
      </div>
      <label className="theme-accent-label" htmlFor="ctis-menu-accent">
        <span className="theme-accent-swatch" aria-hidden="true" />
        <span className="theme-accent-text">Warna menu</span>
        <select
          aria-label="Pilih warna aksen menu"
          id="ctis-menu-accent"
          onChange={(event) => {
            const next = event.target.value;
            if (isAccent(next)) chooseAccent(next);
          }}
          value={accent}
        >
          {accentOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
