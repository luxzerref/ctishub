"use client";

import { useEffect, useId, useRef, useState } from "react";

import { Icon } from "@/components/ui/icon";

export type ThemeMode = "light" | "dark";
export type AccentName = "sage" | "sky" | "lavender" | "rose" | "peach" | "mint";

const THEME_KEY = "justctis.theme";
const ACCENT_KEY = "justctis.accent";

export const accentOptions: ReadonlyArray<{ value: AccentName; label: string }> = [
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

type ThemeSettingsPanelProps = {
  accent: AccentName;
  id: string;
  mode: ThemeMode;
  onAccentChange: (accent: AccentName) => void;
  onModeChange: (mode: ThemeMode) => void;
};

export function ThemeSettingsPanel({
  accent,
  id,
  mode,
  onAccentChange,
  onModeChange,
}: ThemeSettingsPanelProps) {
  return (
    <section aria-label="Pengaturan tampilan" className="theme-settings-panel" id={id}>
      <h2>Pengaturan tampilan</h2>
      <p>Sesuaikan tampilan JUSTCTIS HUB.</p>
      <div className="theme-settings-section">
        <span className="theme-settings-label">Mode tampilan</span>
        <div className="theme-mode-group" role="group" aria-label="Mode tampilan">
          <button
            aria-pressed={mode === "light"}
            className="theme-mode-button"
            onClick={() => onModeChange("light")}
            type="button"
          >
            <span aria-hidden="true">☼</span> Light
          </button>
          <button
            aria-pressed={mode === "dark"}
            className="theme-mode-button"
            onClick={() => onModeChange("dark")}
            type="button"
          >
            <span aria-hidden="true">☾</span> Dark
          </button>
        </div>
      </div>
      <div className="theme-settings-section">
        <label className="theme-accent-label" htmlFor="ctis-menu-accent">
          <span className="theme-accent-swatch" aria-hidden="true" />
          <span className="theme-accent-text">Warna menu</span>
          <select
            aria-label="Pilih warna aksen menu"
            id="ctis-menu-accent"
            onChange={(event) => {
              const next = event.target.value;
              if (isAccent(next)) onAccentChange(next);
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
      <div className="theme-settings-preview" role="group" aria-label="Pratinjau tema dan warna aksen">
        <span aria-hidden="true"><Icon name="check-circle" /></span>
        <div>
          <strong>{mode === "light" ? "Mode Terang" : "Mode Gelap"} · {
            accentOptions.find((option) => option.value === accent)?.label ?? "Sage"
          }</strong>
          <small>Warna aksen berlaku pada menu dan fokus form. Warna Simpan, Edit, dan Hapus tetap sesuai fungsinya.</small>
        </div>
      </div>
      <p className="theme-settings-note">Pilihan disimpan pada browser ini.</p>
    </section>
  );
}

export function ThemeControls() {
  const [mode, setMode] = useState<ThemeMode>("light");
  const [accent, setAccent] = useState<AccentName>("sage");
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    function synchronize() {
      let nextMode: ThemeMode = "light";
      let nextAccent: AccentName = "sage";

      try {
        nextMode = localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
        const savedAccent = localStorage.getItem(ACCENT_KEY);
        if (isAccent(savedAccent)) nextAccent = savedAccent;
      } catch {
        // The controls remain usable even when local storage is unavailable.
      }

      setMode(nextMode);
      setAccent(nextAccent);
      applyTheme(nextMode, nextAccent);
    }

    synchronize();
    window.addEventListener("storage", synchronize);
    return () => window.removeEventListener("storage", synchronize);
  }, []);

  useEffect(() => {
    if (!open) return;

    function closeOnOutsideClick(event: PointerEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    }

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  function chooseMode(next: ThemeMode) {
    setMode(next);
    applyTheme(next, accent);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // A storage failure should not prevent the visual change.
    }
  }

  function chooseAccent(next: AccentName) {
    setAccent(next);
    applyTheme(mode, next);
    try {
      localStorage.setItem(ACCENT_KEY, next);
    } catch {
      // A storage failure should not prevent the visual change.
    }
  }

  return (
    <div className="theme-controls" ref={rootRef}>
      <button
        aria-controls={panelId}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label="Pengaturan tampilan"
        className="icon-button theme-settings-trigger"
        onClick={() => setOpen((current) => !current)}
        ref={triggerRef}
        title="Pengaturan tampilan"
        type="button"
      >
        <Icon name="settings" />
      </button>
      {open ? (
        <ThemeSettingsPanel
          accent={accent}
          id={panelId}
          mode={mode}
          onAccentChange={chooseAccent}
          onModeChange={chooseMode}
        />
      ) : null}
    </div>
  );
}
