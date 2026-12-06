/**
 * Theme preference state (owner-requested v2-14-8, 2026-12-06).
 *
 * The Settings "Appearance" card reads and writes the shared state
 * through this composable; the color-mode plugin (client) owns the side
 * effect — it watches the same state and toggles `.dark` on <html>, so a
 * change applies instantly, app-wide, without a reload.
 *
 * The preference is remembered in localStorage like the demo-mode flag
 * (same `pasyal:` namespace). Private-browsing storage failures degrade
 * to a per-visit choice, again like demo mode.
 */
import {
  readStoredThemePreference,
  THEME_STORAGE_KEY,
  type ThemePreference,
} from '~/lib/theme'

const STATE_KEY = 'pasyal:theme-preference'

export function useThemePreference() {
  // The color-mode plugin is the first consumer on the client, so its
  // factory (which reads localStorage) runs once, before first paint of
  // the hydrated app — no flash of the wrong theme. The factory only
  // touches window on the client.
  const preference = useState<ThemePreference>(STATE_KEY, () =>
    import.meta.client
      ? readStoredThemePreference((key) => window.localStorage.getItem(key))
      : 'system',
  )

  function setTheme(next: ThemePreference) {
    preference.value = next
    if (import.meta.client) {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next)
      } catch {
        // Private-browsing storage: the choice still applies for this visit.
      }
    }
  }

  return { preference, setTheme }
}
