"use client";

import { useEffect, useId, useRef, useState } from "react";

import { Icon } from "@/components/ui/icon";
import {
  ACCENT_KEY, DENSITY_KEY, THEME_KEY, accentOptions, defaultAppearance,
  densityOptions, isAccent, parseAppearance, resolveTheme,
  type AccentName, type AppearanceDensity, type AppearancePreferences,
  type ThemeMode,
} from "@/components/theme/appearance-preferences";

// Keep the existing public types/option exports for other appearance consumers.
export { accentOptions } from "@/components/theme/appearance-preferences";
export type {
  AccentName, AppearanceDensity, ThemeMode,
} from "@/components/theme/appearance-preferences";

function readSavedAppearance(): AppearancePreferences {
  try {
    return parseAppearance({
      mode: window.localStorage.getItem(THEME_KEY),
      accent: window.localStorage.getItem(ACCENT_KEY),
      density: window.localStorage.getItem(DENSITY_KEY),
    });
  } catch {
    return defaultAppearance;
  }
}

function applyAppearance(settings: AppearancePreferences, prefersDark: boolean) {
  const root = document.documentElement;
  root.dataset.theme = resolveTheme(settings.mode, prefersDark);
  root.dataset.themePreference = settings.mode;
  root.dataset.accent = settings.accent;
  root.dataset.density = settings.density;
}

type ThemeSettingsPanelProps = {
  accent: AccentName;
  density?: AppearanceDensity;
  id: string;
  mode: ThemeMode;
  prefersDark?: boolean;
  onAccentChange: (accent: AccentName) => void;
  onDensityChange?: (density: AppearanceDensity) => void;
  onModeChange: (mode: ThemeMode) => void;
  onReset?: () => void;
};

export function ThemeSettingsPanel({
  accent,
  density = defaultAppearance.density,
  id,
  mode,
  prefersDark = false,
  onAccentChange,
  onDensityChange,
  onModeChange,
  onReset,
}: ThemeSettingsPanelProps) {
  const accentSelectId = useId();
  const resolved = resolveTheme(mode, prefersDark);
  return (
    <section aria-label="Pengaturan tampilan" className="theme-settings-panel" id={id}>
      <h2>Pengaturan tampilan</h2>
      <p>Sesuaikan tema, warna menu, dan jarak antarelemen JUSTCTIS HUB.</p>

      <div className="theme-settings-section">
        <span className="theme-settings-label">Mode tampilan</span>
        <div className="theme-mode-group" role="group" aria-label="Mode tampilan">
          {([
            { value: "light", label: "Light", icon: "sun" },
            { value: "dark", label: "Dark", icon: "moon" },
            { value: "system", label: "Sistem", icon: "monitor" },
          ] as const).map((choice) => (
            <button key={choice.value}
              aria-pressed={mode === choice.value}
              className="theme-mode-button"
              onClick={() => onModeChange(choice.value)}
              type="button"
            >
              <Icon name={choice.icon} />
              <span>{choice.label}</span>
            </button>
          ))}
        </div>
        {mode === "system" ? (
          <small className="theme-settings-help">
            Mengikuti perangkat: saat ini {resolved === "dark" ? "gelap" : "terang"}.
          </small>
        ) : null}
      </div>

      <div className="theme-settings-section">
        <label className="theme-accent-label" htmlFor={accentSelectId}>
          <span className="theme-accent-swatch" aria-hidden="true" />
          <span className="theme-accent-text">Warna menu</span>
          <select aria-label="Pilih warna aksen menu" id={accentSelectId}
            onChange={(event) => {
              const next = event.target.value;
              if (isAccent(next)) onAccentChange(next);
            }}
            value={accent}
          >
            {accentOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        <div className="theme-accent-options" role="group" aria-label="Palet warna menu">
          {accentOptions.map((option) => (
            <button key={option.value}
              aria-label={`Pilih warna ${option.label}`}
              aria-pressed={accent === option.value}
              className="theme-accent-choice"
              onClick={() => onAccentChange(option.value)}
              title={option.label}
              type="button"
            >
              <span aria-hidden="true"
                className={`theme-accent-dot theme-accent-dot--${option.value}`} />
              <span className="theme-accent-choice-label">{option.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="theme-settings-section">
        <span className="theme-settings-label">Kepadatan tampilan</span>
        <div className="theme-density-group" role="group" aria-label="Kepadatan tampilan">
          {densityOptions.map((option) => (
            <button key={option.value}
              aria-label={`${option.label}: ${option.description}`}
              aria-pressed={density === option.value}
              className="theme-density-button"
              onClick={() => onDensityChange?.(option.value)}
              type="button"
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="theme-settings-preview" role="group" aria-label="Pratinjau tema dan warna aksen">
        <span aria-hidden="true"><Icon name="check-circle" /></span>
        <div>
          <strong>{mode === "system"
            ? `Ikuti Sistem (${resolved === "dark" ? "Gelap" : "Terang"})`
            : mode === "light" ? "Mode Terang" : "Mode Gelap"} · {
            accentOptions.find((option) => option.value === accent)?.label ?? "Sage"
          }</strong>
          <small>
            {densityOptions.find((option) => option.value === density)?.label ?? "Normal"} ·
            Warna Simpan, Edit, dan Hapus tetap sesuai fungsinya.
          </small>
        </div>
      </div>
      {onReset ? (
        <button className="theme-settings-reset" onClick={onReset} type="button">
          <Icon name="refresh-cw" /> Reset tampilan
        </button>
      ) : null}
      <p className="theme-settings-note">
        Preferensi tersimpan di browser ini, belum tersinkron antarperangkat.
      </p>
    </section>
  );
}

export function ThemeControls() {
  const [preferences, setPreferences] = useState<AppearancePreferences>(defaultAppearance);
  const [prefersDark, setPrefersDark] = useState(false);
  const [open, setOpen] = useState(false);
  const preferencesRef = useRef<AppearancePreferences>(defaultAppearance);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const synchronize = () => {
      const next = readSavedAppearance();
      preferencesRef.current = next;
      setPreferences(next);
      applyAppearance(next, media.matches);
    };
    const onMediaChange = (event: MediaQueryListEvent) => {
      setPrefersDark(event.matches);
      if (preferencesRef.current.mode === "system") {
        applyAppearance(preferencesRef.current, event.matches);
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (!event.key || [THEME_KEY, ACCENT_KEY, DENSITY_KEY].includes(event.key)) {
        synchronize();
      }
    };

    setPrefersDark(media.matches);
    synchronize();
    media.addEventListener("change", onMediaChange);
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", onMediaChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  function chooseAppearance(next: AppearancePreferences, reset = false) {
    preferencesRef.current = next;
    setPreferences(next);
    applyAppearance(next, window.matchMedia("(prefers-color-scheme: dark)").matches);
    try {
      if (reset) {
        window.localStorage.removeItem(THEME_KEY);
        window.localStorage.removeItem(ACCENT_KEY);
        window.localStorage.removeItem(DENSITY_KEY);
      } else {
        window.localStorage.setItem(THEME_KEY, next.mode);
        window.localStorage.setItem(ACCENT_KEY, next.accent);
        window.localStorage.setItem(DENSITY_KEY, next.density);
      }
    } catch {
      // Appearance controls remain usable when browser storage is unavailable.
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
          accent={preferences.accent}
          density={preferences.density}
          id={panelId}
          mode={preferences.mode}
          prefersDark={prefersDark}
          onAccentChange={(accent) => chooseAppearance({ ...preferencesRef.current, accent })}
          onDensityChange={(density) => chooseAppearance({ ...preferencesRef.current, density })}
          onModeChange={(mode) => chooseAppearance({ ...preferencesRef.current, mode })}
          onReset={() => chooseAppearance(defaultAppearance, true)}
        />
      ) : null}
    </div>
  );
}
