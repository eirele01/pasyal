/**
 * v2-13 liquid glass: wired the app's (already built and
 * contrast-verified — style-guide.md §9) dark scheme to the system
 * preference. Until then nothing ever set the `.dark` class, so the dark
 * tokens, `dark:` variants and `html.dark` landing rules were dormant
 * code and every user got the light theme regardless of their OS setting.
 * Presentation-only: toggle one class on <html>, keep it in sync when the
 * OS switches, nothing else.
 *
 * v2-14-8 (owner request, 2026-12-06): the OS is no longer the only
 * input. Settings now offers System / Light / Dark (useThemePreference,
 * remembered in localStorage), and this plugin resolves the two sources —
 * a forced choice pins the class and ignores the OS, "system" keeps the
 * original live-follow behavior. The same apply() also repaints the
 * `theme-color` meta tags (browser chrome / PWA title bar follows the page
 * surface), so a forced Light on a dark-OS device doesn't get a dark
 * chrome over a light page.
 *
 * Client-only on purpose: the class is absent in the SSR HTML (no
 * hydration diff on <html> attributes Vue does not own) and appears
 * before first paint of the hydrated app.
 */
import {
  resolveThemeDark,
  THEME_COLORS,
  type ThemePreference,
} from '~/lib/theme'

export default defineNuxtPlugin(() => {
  if (typeof window === 'undefined' || !window.matchMedia) return

  const media = window.matchMedia('(prefers-color-scheme: dark)')

  // The shared preference state — same useState the Settings "Appearance"
  // card writes through useThemePreference(). Being the first client
  // consumer, its factory reads localStorage here, before first paint.
  const { preference } = useThemePreference()

  /**
   * Repaints the app surface (.dark on <html>) and the browser-chrome
   * meta tags from the current preference + live OS answer.
   */
  const apply = () => {
    document.documentElement.classList.toggle(
      'dark',
      resolveThemeDark(preference.value, media.matches),
    )
    syncThemeColorMeta(preference.value)
  }

  apply()

  // Follow the OS live (iOS/Android control-center switches, OS-level
  // scheduling) — in "system" mode. A forced choice simply re-resolves to
  // itself, so the listener stays harmless. The legacy addListener path
  // covers old WebViews; the reduced-motion block in tailwind.css
  // collapses nothing here (no animation involved).
  if (media.addEventListener) {
    media.addEventListener('change', apply)
  } else if (media.addListener) {
    media.addListener(apply)
  }

  // A Settings change applies instantly, app-wide — no reload needed.
  watch(preference, apply)
})

/**
 * The two `theme-color` metas nuxt.config.ts declares carry
 * `prefers-color-scheme` media queries, so "system" needs no help — the
 * browser picks the matching one. A forced theme rewrites BOTH contents
 * to the forced surface color (whichever the browser evaluates, it is
 * right), and returning to "system" restores the media-scoped originals.
 */
function syncThemeColorMeta(preference: ThemePreference) {
  const metas = document.querySelectorAll('meta[name="theme-color"]')
  for (const meta of metas) {
    if (preference === 'system') {
      const media = meta.getAttribute('media') ?? ''
      if (media.includes('dark')) meta.setAttribute('content', THEME_COLORS.dark)
      else if (media.includes('light')) meta.setAttribute('content', THEME_COLORS.light)
    } else {
      meta.setAttribute('content', THEME_COLORS[preference])
    }
  }
}
