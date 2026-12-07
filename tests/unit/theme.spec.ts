/**
 * Unit tests for the theme-preference pure logic (v2-14-8,
 * app/lib/theme.ts).
 *
 * The appearance setting is the newest device preference, so its shape is
 * pinned here: only the three known words survive a localStorage round
 * trip, anything else (missing key, corrupt value, a locked-down storage
 * API) degrades to "system" — which is exactly the pre-v2-14-8 behavior
 * (follow the OS) — and the class decision table is exhaustive:
 * a forced choice ignores the OS, "system" delegates to it.
 */
import { describe, expect, it } from 'vitest'
import {
  readStoredThemePreference,
  resolveThemeDark,
  THEME_COLORS,
  THEME_PREFERENCES,
  THEME_STORAGE_KEY,
  type ThemePreference,
} from '../../app/lib/theme'

describe('readStoredThemePreference', () => {
  it('passes each of the three known preferences through', () => {
    for (const value of THEME_PREFERENCES) {
      expect(readStoredThemePreference(() => value)).toBe(value)
    }
  })

  it('reads from the storage key under the pasyal namespace', () => {
    const calls: string[] = []
    readStoredThemePreference((key) => {
      calls.push(key)
      return null
    })
    expect(calls).toEqual([THEME_STORAGE_KEY])
    expect(THEME_STORAGE_KEY).toBe('pasyal:theme-preference')
  })

  it('falls back to "system" when nothing is stored', () => {
    expect(readStoredThemePreference(() => null)).toBe<ThemePreference>('system')
  })

  it('falls back to "system" on corrupt or unknown values', () => {
    for (const corrupt of ['', 'blue', 'SYSTEM', 'dark ', 'null', 'true']) {
      expect(readStoredThemePreference(() => corrupt)).toBe<ThemePreference>('system')
    }
  })

  it('falls back to "system" when the storage API throws (locked-down WebView)', () => {
    expect(
      readStoredThemePreference(() => {
        throw new Error('SecurityError')
      }),
    ).toBe<ThemePreference>('system')
  })
})

describe('resolveThemeDark', () => {
  it('pins the class for each forced choice, regardless of the OS', () => {
    expect(resolveThemeDark('dark', true)).toBe(true)
    expect(resolveThemeDark('dark', false)).toBe(true)
    expect(resolveThemeDark('light', true)).toBe(false)
    expect(resolveThemeDark('light', false)).toBe(false)
  })

  it('delegates to the OS answer in "system" mode, both ways', () => {
    expect(resolveThemeDark('system', true)).toBe(true)
    expect(resolveThemeDark('system', false)).toBe(false)
  })
})

describe('THEME_COLORS', () => {
  it('mirrors the two theme-color meta tags nuxt.config.ts declares', () => {
    // The forced modes repaint the browser chrome with these surfaces —
    // they must stay in lockstep with the static declarations.
    expect(THEME_COLORS.light).toBe('#f5f5f5')
    expect(THEME_COLORS.dark).toBe('#0e0e0e')
  })
})
