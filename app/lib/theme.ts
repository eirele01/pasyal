/**
 * Theme preference (owner-requested v2-14-8, 2026-12-06): the pure half of
 * the app-appearance setting. The choice ("system" / "light" / "dark") is
 * remembered in localStorage exactly like the demo-mode flag, and resolved
 * against the OS `prefers-color-scheme` media query by the color-mode
 * plugin (app/plugins/color-mode.client.ts) — this module holds no state,
 * so it stays unit-testable.
 */

/** The three appearance choices the Settings card offers. */
export type ThemePreference = 'system' | 'light' | 'dark'

export const THEME_PREFERENCES: readonly ThemePreference[] = [
  'system',
  'light',
  'dark',
]

/** localStorage key — same `pasyal:` namespace as demo-mode and the tour. */
export const THEME_STORAGE_KEY = 'pasyal:theme-preference'

/**
 * Browser-chrome surface colors, mirroring the two `theme-color` meta tags
 * nuxt.config.ts declares (style-guide.md → Color): the address bar / PWA
 * title bar follows the page surface, so a forced theme must repaint them
 * too — otherwise "Light" on a dark-OS device gets a dark browser chrome
 * over a light page.
 */
export const THEME_COLORS: Record<Exclude<ThemePreference, 'system'>, string> = {
  light: '#f5f5f5',
  dark: '#0e0e0e',
}

/**
 * Reads the stored preference. Anything but the three known words —
 * missing, corrupt, or a storage API that throws (locked-down WebView) —
 * falls back to "system", which is exactly the pre-v2-14-8 behavior.
 */
export function readStoredThemePreference(
  getItem: (key: string) => string | null,
): ThemePreference {
  try {
    const raw = getItem(THEME_STORAGE_KEY)
    return THEME_PREFERENCES.includes(raw as ThemePreference)
      ? (raw as ThemePreference)
      : 'system'
  } catch {
    return 'system'
  }
}

/**
 * Decides whether the `.dark` class is on, from the stored preference and
 * the live OS answer. "system" delegates to the OS (and keeps following it
 * live); "light" and "dark" pin the class regardless of the OS.
 */
export function resolveThemeDark(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): boolean {
  if (preference === 'dark') return true
  if (preference === 'light') return false
  return systemPrefersDark
}
