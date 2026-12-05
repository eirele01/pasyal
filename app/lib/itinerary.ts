/**
 * Itinerary pure helpers (Milestone M3, SPEC §5.7 / §14.2).
 *
 * Framework-independent TypeScript — no Nuxt, Vue or Supabase imports
 * (NFR-MNT-01), fully unit-testable in plain Node. Coordinates are plain
 * numbers here (map geometry, not money): the integer-minor-unit rule
 * (FR-EXP-02) applies to amounts only.
 */

// ── Categories (FR-ITN-11: optional category icon) ─────────────────────

// v2-14-5 (owner request): the category icons moved from emoji to the SAME
// line-icon family the expenses page uses for its category tiles (24×24
// viewBox, stroked, lucide-style). The five categories both pages share
// (transport, lodging, food, shopping, other) reuse the expenses paths
// EXACTLY, so the two screens read as one system; the itinerary-only ones
// (activity, beach, sightseeing, none) follow the same drawing rules.
// The form's <select> shows labels only — a native option list cannot
// render SVG, and the expenses form already shows labels only there.

export interface ItemCategory {
  value: string
  label: string
}

/** Ordered list shown in the item form; '' means "no category". */
export const ITEM_CATEGORIES: ItemCategory[] = [
  { value: '', label: 'None' },
  { value: 'transport', label: 'Transport' },
  { value: 'lodging', label: 'Lodging' },
  { value: 'food', label: 'Food' },
  { value: 'activity', label: 'Activity' },
  { value: 'beach', label: 'Beach' },
  { value: 'shopping', label: 'Shopping' },
  { value: 'sightseeing', label: 'Sightseeing' },
  { value: 'other', label: 'Other' },
]

/** The package/box set — the expenses page's "other" icon, reused as
 *  this module's fallback for unknown category values. */
const OTHER_PATHS: readonly string[] = [
  'M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z',
  'm3.3 7 8.7 5 8.7-5',
  'M12 22V12',
]

/** Line-icon paths per category (24×24 viewBox, stroked, lucide-style). */
export const ITEM_CATEGORY_ICON_PATHS: Record<string, readonly string[]> = {
  transport: [
    'M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2',
    'M9 17h6',
    'M5 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
    'M15 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
  ],
  lodging: [
    'M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8',
    'M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4',
    'M2 17h20',
    'M6 8v2',
    'M10 8v2',
    'M14 8v2',
    'M18 8v2',
  ],
  food: [
    'M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2',
    'M7 2v20',
    'M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7',
  ],
  activity: [
    'M8 3 4 11l4 8 4-8 4 8 4-8-4-8-4 8-4-8Z',
    'M8 3l4 8',
    'M16 3l-4 8',
  ],
  beach: [
    'M22 12a10 10 0 1 0-20 0Z',
    'M12 12v8a2 2 0 0 0 4 0',
  ],
  shopping: ['M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z', 'M3 6h18', 'M16 10a4 4 0 0 1-8 0'],
  sightseeing: [
    'M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z',
    'M16 13a4 4 0 1 0-8 0a4 4 0 1 0 8 0',
  ],
  other: OTHER_PATHS,
  /** Neutral pin — an uncategorized stop; the day view renders no icon. */
  '': ['M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z', 'M12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z'],
}

/** Line-icon paths for a stored category value; unknown values fall back
 *  to the other/package set, the same fallback the expenses page uses. */
export function categoryIconPaths(category: string | null | undefined): readonly string[] {
  const value = category ?? ''
  return ITEM_CATEGORY_ICON_PATHS[value] ?? OTHER_PATHS
}

/** Label for a stored category value; unknown values fall back to "Other". */
export function categoryLabel(category: string | null | undefined): string {
  const value = category ?? ''
  return ITEM_CATEGORIES.find((c) => c.value === value)?.label ?? 'Other'
}

// ── Dates and days (FR-ITN-01) ──────────────────────────────────────────

/** Whole days between two ISO dates (inclusive range length). */
export function dayCount(start: string, end: string): number {
  const a = Date.parse(`${start}T00:00:00Z`)
  const b = Date.parse(`${end}T00:00:00Z`)
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return 0
  return Math.round((b - a) / 86_400_000) + 1
}

/** ISO date (yyyy-mm-dd) offset by whole days; negative offsets allowed. */
export function addDays(isoDate: string, days: number): string {
  const t = Date.parse(`${isoDate}T00:00:00Z`)
  if (Number.isNaN(t)) return isoDate
  return new Date(t + days * 86_400_000).toISOString().slice(0, 10)
}

/** "Day 3" for a 0-based day index (FR-ITN-01 ordered days). */
export function dayLabel(dayIndex: number): string {
  return `Day ${dayIndex + 1}`
}

/** "Fri, Mar 5" style short label for an ISO date (UTC-stable). */
export function formatDateShort(isoDate: string, locale = 'en-PH'): string {
  const t = Date.parse(`${isoDate}T00:00:00Z`)
  if (Number.isNaN(t)) return isoDate
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(t))
}

// ── Times (FR-ITN-02) ───────────────────────────────────────────────────

/** Normalizes a time input to hh:mm, or null when empty. */
export function normalizeTime(input: string): string | null {
  const v = input.trim()
  if (!v) return null
  const m = v.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/)
  if (!m) return v
  const [, hh = '', mm = ''] = m
  return `${hh.padStart(2, '0')}:${mm}`
}

/** Validates that end time is not before start time (both optional). */
export function validateTimes(start: string | null, end: string | null): string | null {
  if (!start || !end) return null
  return end < start ? 'The end time cannot be before the start time.' : null
}

/** "09:00 – 14:00" for the item rows; empty when neither time is set. */
export function formatTimeRange(start: string | null, end: string | null): string {
  if (!start && !end) return ''
  if (!end) return `${start}`
  if (!start) return `until ${end}`
  return `${start} – ${end}`
}

// ── Deep links (FR-ITN-09: open in the device's map app) ────────────────

export interface GeoLinks {
  /** geo: URI — opens the default map app on Android and many desktops. */
  geoUri: string
  /** Universal https link — opens Google Maps in the browser where geo: fails. */
  webUrl: string
}

export function buildGeoLinks(lat: number, lng: number): GeoLinks {
  return {
    geoUri: `geo:${lat},${lng}`,
    webUrl: `https://maps.google.com/?q=${lat},${lng}`,
  }
}

// ── Place search normalization (FR-MAP-03) ──────────────────────────────

/**
 * Cache/rate-limit key for a place query: trimmed, lower-cased, collapsed
 * whitespace, with a coarse lat/lng bias. Identical user input maps to one
 * key so the proxy cache (and the client cache) can serve repeats.
 */
export function placeQueryKey(query: string, lat?: number, lng?: number): string {
  const q = query.trim().toLowerCase().replace(/\s+/g, ' ')
  const bias =
    typeof lat === 'number' && typeof lng === 'number'
      ? `@${lat.toFixed(2)},${lng.toFixed(2)}`
      : ''
  return q + bias
}

/** A Photon/Geoapify feature mapped to the provider-agnostic shape. */
export function normalizePhotonFeature(feature: {
  geometry?: { coordinates?: [number, number] }
  properties?: Record<string, unknown>
}): { id: string; name: string; address: string; lat: number; lng: number } | null {
  const coords = feature.geometry?.coordinates
  if (!Array.isArray(coords) || coords.length < 2) return null
  const [lng, lat] = coords
  if (typeof lat !== 'number' || typeof lng !== 'number') return null
  const p = feature.properties ?? {}
  const name = [p.name, p.street, p.city].find((v): v is string => typeof v === 'string' && v.length > 0)
  const address = [p.street, p.city, p.state, p.country]
    .filter((v): v is string => typeof v === 'string' && v.length > 0)
    .join(', ')
  if (!name && !address) return null
  return {
    id: typeof p.osm_id === 'number' || typeof p.osm_id === 'string'
      ? `osm-${p.osm_id}`
      : `${lat},${lng}`,
    name: name ?? address,
    address: address || (name ?? ''),
    lat,
    lng,
  }
}

// ── Item validation (FR-ITN-02) ─────────────────────────────────────────

/** Client-side validation before an item save; null = valid. */
export function validateItemInput(input: {
  title: string
  start_time: string | null
  end_time: string | null
  lat: number | null
  lng: number | null
  external_url: string | null
}): string | null {
  const title = input.title.trim()
  if (title.length < 1 || title.length > 200) {
    return 'The title must be between 1 and 200 characters.'
  }
  const timeError = validateTimes(input.start_time, input.end_time)
  if (timeError) return timeError
  if ((input.lat === null) !== (input.lng === null)) {
    return 'The location needs both a latitude and a longitude, or neither.'
  }
  if (input.lat !== null && (input.lat < -90 || input.lat > 90)) {
    return 'The latitude must be between -90 and 90.'
  }
  if (input.lng !== null && (input.lng < -180 || input.lng > 180)) {
    return 'The longitude must be between -180 and 180.'
  }
  if (input.external_url && !/^https?:\/\/\S+$/.test(input.external_url.trim())) {
    return 'The booking link must be a http(s) URL.'
  }
  return null
}
