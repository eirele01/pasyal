import { createClient, type User } from '@supabase/supabase-js'
import { isPlaceholderSupabaseKey } from '~/lib/authErrors'
import { browserOffline, isNetworkError, readStoredAuthUser } from '~/lib/offline'
import type { Database } from '~/types/database.types'

/**
 * Creates the shared Supabase client and keeps `useSupabaseUser()` in sync.
 *
 * - Runs on the server and the client so `useSupabase()` is safe everywhere;
 *   session handling only happens in the browser, where the session is
 *   persisted in localStorage (FR-AUTH-04).
 * - Uses the publishable key only (SPEC §1.5 rule 8): the secret key never
 *   reaches the browser bundle.
 * - `detectSessionInUrl` lets the client complete the OAuth/PKCE code
 *   exchange on the /auth/callback page (FR-AUTH-02).
 * - If the publishable key is missing or left at the .env.example
 *   placeholder (a dev environment without a filled-in `.env`), a
 *   NON-SECRET placeholder keeps the client constructible so pages render
 *   and the credential-free Playwright suites can mock the REST endpoints.
 *   Real requests fail at the Supabase gateway with "No API key found in
 *   request" — the auth pages translate that into the setup instructions
 *   (app/lib/authErrors.ts, 2026-11-11 hotfix) instead of a cryptic
 *   one-liner, and every real deployment sets the key anyway.
 *
 * v2-14-16 (the owner's offline report): supabase-js keeps the session in
 * localStorage but refuses to *surface* it once the (1-hour) access token
 * has expired and the refresh call fails — offline it always fails — so
 * `getSession()` (and the `INITIAL_SESSION` auth event) reported "no
 * session" and the app rendered signed-out: "Sign in" only, no trips, no
 * way forward, until data returned and the still-stored session refreshed
 * itself back in. Two changes close that:
 *   1. While offline the plugin never asks the auth client for the
 *      session at all (that call would also block the boot in a ~30 s
 *      refresh-retry marathon); the user is restored straight from the
 *      persisted session JSON (app/lib/offline.ts → readStoredAuthUser).
 *   2. Auth events carrying a null session (the offline INITIAL_SESSION,
 *      SIGNED_OUT) no longer drop the user while the session slot still
 *      holds a structurally valid session — a genuine sign-out empties the
 *      slot first, so it always lands as user = null.
 * Offline the user state only ever needs to be *present* (snapshots and
 * the write queue carry the offline mode); a live access token matters
 * again the moment the connection returns, and the auth client's own
 * auto-refresh then delivers the real session (TOKEN_REFRESHED).
 */
export default defineNuxtPlugin(async () => {
  const config = useRuntimeConfig().public
  const user = useSupabaseUser()

  let key = config.supabaseKey
  if (isPlaceholderSupabaseKey(key)) {
    console.warn(
      '[pasyal] SUPABASE_KEY is not set (or still the .env.example placeholder) — using a placeholder key. Sign-in and data access will not work. Copy .env.example to .env and fill it in.',
    )
    key = 'publishable-key-not-configured'
  }

  const supabase = createClient<Database>(config.supabaseUrl, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
    },
  })

  if (import.meta.server) {
    // No session to restore on the server; provide the stateless client.
    return { provide: { supabase } }
  }

  /** Optimistic offline sign-in: true when a stored session user was set. */
  const restoreStoredUser = (): boolean => {
    const stored = readStoredAuthUser(window.localStorage, config.supabaseUrl)
    if (!stored) return false
    user.value = stored as unknown as User
    return true
  }

  // Restore the persisted session before the app renders, so route
  // middleware sees the signed-in user. Offline (v2-14-16) that means the
  // storage slot directly — no network, no refresh attempt, instant boot.
  if (browserOffline()) {
    restoreStoredUser()
  } else {
    const { data, error } = await supabase.auth.getSession()
    if (data.session?.user) {
      user.value = data.session.user
    } else if (error && isNetworkError(error.message) && restoreStoredUser()) {
      // Lie-fi: the browser claims to be online but the network is dead —
      // the refresh failed for transport reasons exactly like the offline
      // case, and the session is still in storage. Same recovery.
    } else {
      user.value = null
    }
  }

  supabase.auth.onAuthStateChange((_event, session) => {
    if (session?.user) {
      // A live session (SIGNED_IN, TOKEN_REFRESHED, USER_UPDATED, the
      // online INITIAL_SESSION) always wins over the optimistic restore.
      user.value = session.user
      return
    }
    // Null-session event (the offline INITIAL_SESSION after a failed
    // refresh, or SIGNED_OUT). Keep the user only while the session slot
    // still holds a structurally valid session — the sign-out path (any
    // scope) empties the slot *before* notifying, so genuine sign-outs and
    // dead refresh tokens still land here as user = null; a server/network
    // failure leaves the slot intact, and the app stays usable offline.
    if (restoreStoredUser()) return
    user.value = null
  })

  return { provide: { supabase } }
})
