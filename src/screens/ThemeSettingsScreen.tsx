import React from 'react';
import { THEME_MODE_OPTIONS, ThemeMode } from '../core/themeMode';

interface ThemeSettingsScreenProps {
  themeMode: ThemeMode;
  onThemeModeSelected: (mode: ThemeMode) => void;
  onBack: () => void;
  onOpenUpdateCenter: () => void;
}

export function ThemeSettingsScreen({
  themeMode,
  onThemeModeSelected,
  onBack,
  onOpenUpdateCenter,
}: ThemeSettingsScreenProps) {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5 p-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-md px-2.5 py-1.5 text-xs font-medium text-[var(--studio-primary)] hover:bg-[var(--studio-surface-variant)]"
        >
          Back
        </button>
        <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
      </div>

      <button
        type="button"
        onClick={onOpenUpdateCenter}
        className="flex items-center justify-between rounded-xl border border-[var(--studio-outline)] bg-[var(--studio-surface)] px-4 py-3 text-left text-sm font-medium text-[var(--studio-primary)] transition-colors hover:bg-[var(--studio-surface-variant)]/50"
      >
        <span>Update Center</span>
        <span className="text-xs text-[var(--studio-text-muted)]">
          Releases, catalogs &amp; extensions ›
        </span>
      </button>

      <div className="flex flex-col gap-3 rounded-xl border border-[var(--studio-outline)] bg-[var(--studio-surface)] p-4">
        <h2 className="text-sm font-semibold">Appearance</h2>
        <div className="flex flex-col gap-2">
          {THEME_MODE_OPTIONS.map((option) => {
            const selected = themeMode === option.mode;
            return (
              <label
                key={option.mode}
                className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm transition-colors hover:bg-[var(--studio-surface-variant)]/50"
              >
                <input
                  type="radio"
                  name="theme-mode"
                  checked={selected}
                  onChange={() => onThemeModeSelected(option.mode)}
                  className="accent-[var(--studio-primary)]"
                />
                <span>{option.label}</span>
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}
