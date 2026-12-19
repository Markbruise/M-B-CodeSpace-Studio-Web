export enum ThemeMode {
  SYSTEM = 'system',
  LIGHT = 'light',
  DARK = 'dark',
}

export const THEME_MODE_OPTIONS: ReadonlyArray<{ mode: ThemeMode; label: string }> = [
  { mode: ThemeMode.SYSTEM, label: 'System' },
  { mode: ThemeMode.LIGHT, label: 'Light' },
  { mode: ThemeMode.DARK, label: 'Dark' },
];

export function themeModeFromPreferenceValue(value: string | null): ThemeMode {
  if (value === null) return ThemeMode.SYSTEM;
  if (value === ThemeMode.SYSTEM || value === ThemeMode.LIGHT || value === ThemeMode.DARK) {
    return value;
  }
  throw new Error(`Unsupported saved theme preference: ${value}`);
}

const STORAGE_KEY = 'mb_codespace_theme_mode';

export class SettingsRepository {
  getThemeMode(): ThemeMode {
    const raw = localStorage.getItem(STORAGE_KEY);
    return themeModeFromPreferenceValue(raw);
  }

  setThemeMode(mode: ThemeMode): void {
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      throw new Error('Could not save appearance preference.');
    }
  }
}

export function applyThemeToDocument(mode: ThemeMode): boolean {
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = mode === ThemeMode.DARK || (mode === ThemeMode.SYSTEM && prefersDark);
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', isDark);
  }
  return isDark;
}
