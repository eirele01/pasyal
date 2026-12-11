# Pasyal — Project State

Living status document for the Pasyal app (group travel expenses,
itinerary and live location). Source of truth for requirements:
[`docs/SPEC.md`](docs/SPEC.md). The stack is locked by SPEC §1.5 — do not
substitute. This file is updated at the end of every milestone and read
before starting the next one.

Last updated: **2026-12-09 — v2-14-17 delivered (`pasyal-v2-14-17.zip`): Public Trips implemented per the owner-approved Revision-3 plan — trips can be published (join mode open/approval, joiner rights follower/full-edit, capacity, four section toggles all OFF by default), discovered on the new Explore page + a /trips strip, joined as followers (view-only, the per-section privacy wall in RLS) or as full members (via_public), with the owner's approval queue, promote/demote and a realtime pending badge. The invite_code column is revoked from authenticated and fetched owner-only through the new RPC (the follower self-upgrade bypass closed; star-selects on trips fail by design — the app reads the explicit TRIP_COLUMNS list everywhere). One migration (stacks on the pending v2-14-14 push — push both together), 12 SECURITY DEFINER RPCs, the trip_followers 15th public table, the wall helper (a plain in-policy trips read is itself RLS-filtered — the Rev-3 review's fix), member_balances widened for followers. Gates: lint 0 · typecheck 0 · vitest 292 passed/60 skipped (270 + 22 new units, +8 hosted-RLS env-gated) · build green · budget 173.7/300 KB (+0.1) · mocked Playwright 77 passed + 10 env-gated (71 + 6 new explore suites) · pgTAP sandbox harness (re-created from scratch this session) 284/284 — it caught the wall's silent-filter bug and a plpgsql variable collision before they could ship. Diff vs the v2-14-16 zip = the migration + rls.sql + types + trips.ts/publicTrips.ts (new lib) + useTripData/useExplore/useFollowers (new composables) + explore.vue (new) + app.vue + trips/index.vue + [id].vue + [id]/index.vue + the five tab pages' read-only gating + tests (public-trips.spec, explore.spec new; rls.spec hosted additions; m2/m3 invite-code RPC reads).**
---

## Milestones (SPEC §14.2)

| Milestone | Scope | Status | Verification |
|---|---|---|---|
| M0 Foundations | Repo, Nuxt + Supabase setup, schema + migrations, RLS skeleton, design tokens | ✅ Done | Build green; pgTAP M0 assertions |
| M1 Trips and members | Trips, invites, guests, members screens, RLS tests | ✅ Done | E2E-01 spec written (env-gated); pgTAP green |
| M2 Expenses and settlement core | Split engine, expense CRUD, balances, settle-up, settlements, tests | ✅ Done + hotfixed in M3 | pgTAP green; hosted/E2E specs written, env-gated |
| M3 Itinerary and map | Leaflet client-only map, place search proxy, itinerary CRUD, markers, day filter | ✅ Done | 185→208 pgTAP; unit/property; mocked Playwright; build green |
| M4 Live location | Consent flow, sharing toggle, private realtime channels, throttling, last-seen, wake lock, demo simulator | ✅ Done | 208/208 pgTAP; unit/property; mocked Playwright; build green. Migration hotfixed 2026-11-10 for hosted realtime ownership (D16) — hosted re-apply pending |
| M5 PWA and offline | Manifest, service worker, caching, offline queue, install flow, iOS checks | ✅ Done | 160 unit/property + guardrail; 208/208 pgTAP; 25 mocked Playwright; build green; offline app shell verified with the origin server stopped |
| **M6 Summary, export, polish** | **Summary, CSV, activity log, empty states, accessibility pass, performance pass, CSP** | ✅ **Delivered + hardened + hotfixed + iOS UI pass — awaiting owner review** | **194 unit/property/guardrail + perf; 215/215 pgTAP; 31 mocked Playwright; build green; bundle 162.2/300 KB; Lighthouse Perf 95–98 / A11y 100 / LCP ~1.1 s; lint 0, vue-tsc 0, CI workflow added** |
| **iOS UI/UX pass (2026-11-12, owner-requested)** | **Mobile-first iOS design language: grouped surfaces, frosted chrome, bottom-sheet dialogs, tab-bar icons, safe areas, motion tokens; `style-guide.md`; two real bugs fixed (SW deep links, dialog scrim)** | ✅ **Delivered — awaiting owner review** | **All gates green (lint 0 · typecheck 0 · vitest 194 · Playwright 31 · budget 162.2/300 KB · Lighthouse Perf 95–98 / A11y 100 / BP 100 / LCP ~1.1 s); 390 × 844 screenshot design review loop; SW navigation verified online + offline in a real browser** |
| **v2.2 — onboarding tour + production text pass (2026-11-13, owner-requested)** | **Guided tour for new accounts (welcome → Trips → Create → Members → Expenses → expense form → Itinerary → real add-item dialog → Map → Balances; creates a real practice trip via `create_trip`); replayable from Settings. Plus: all "prototype"-era text removed from the product surface (UI, meta, manifest, package.json, DB error message)** | ✅ **Delivered — owner deploying** | **lint 0 · typecheck 0 · vitest 206 (12 new tour tests) · mocked Playwright 33 (2 new tour walkthroughs) · build green · budget 166.1/300 KB; real bug found and fixed by the tour E2E (D28 pointer-events)** |
| **v2.3 — owner-review fixes (2026-11-14)** | **Exactly three changes: Account page drops the "User ID" row and the "Avatar photos arrive with a later milestone…" footer note; the Map tab's location-consent sheet renders above the map (D30). Nothing else differs from v2.2** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 206 · mocked Playwright 33 (tour walkthroughs included) · build green · budget 166.1/300 KB · consent-sheet paint order proven with an elementFromPoint hit-test in a real browser over a mounted Leaflet map** |
| **v2.6 — install-card direct actions (2026-11-14, owner-requested)** | **Settings → "Install Pasyal" acts instead of instructing (D31): "Install app" fires the browser's native install prompt where one exists (Android/desktop Chrome) and opens the guided sheet elsewhere; "Add to Home" opens a platform-aware guided sheet (iOS Safari Share steps / Android ⋮ menu / desktop address bar) with a one-tap "Add automatically" row when the prompt is live. Only `app/pages/settings.vue` + its tests changed** | ✅ **Delivered — superseded by v2.6.1** | **lint 0 · typecheck 0 · vitest 206 · mocked Playwright 35 (2 new install-card specs) · build green · budget 165.9/300 KB · desktop + mobile screenshots reviewed in a real browser (card, sheet, installed state geometry-checked)** |
| **v2.6.1 — owner-review actions (2026-11-14)** | **Two changes: (1) the four files the owner flagged as out-of-scope are restored to the v2.5 lineage — ItineraryItemForm.vue, itinerary/index.vue and map.vue carry the v2.4 fixes again (place-search watcher + universal web map links), and pages.spec.ts is back to the owner lineage (v2.6's install-card specs removed, the v2-4 fix tests restored); (2) the Install card shows ONE button per platform (D32): "Add to Home" on iOS, "Install app" on Android/desktop** | ✅ **Delivered — superseded by v2.6.2** | **lint 0 · typecheck 0 · vitest 206 · mocked Playwright 34 (the restored v2-4 place-search spec included) · build green · budget 165.9/300 KB · one-button-per-platform proven in a real browser on iPhone/Android/desktop UAs (DOM counts + screenshots); restored fix content byte-identical to the git-preserved v2.4 versions where applicable** |
| **v2.6.2 — installability fix (2026-11-14, owner-reported)** | **The manifest is now linked in the page head (D33): `{ rel: 'manifest', href: '/manifest.webmanifest' }` in `app.head.link`, SSR-rendered into every route. Without it Chrome/Edge never discovered the manifest, so the app was never installable — no address-bar install icon, `beforeinstallprompt` never fired, and the guided instruction sheet was the only install path on every platform. One code file changed (`nuxt.config.ts`)** | ✅ **Delivered — refined by v2.6.3 (dev console only; production identical)** | **lint 0 · typecheck 0 · vitest 206 · mocked Playwright 34 · build green · budget 165.9/300 KB (server-side config only) · installability audit in a real Chromium: manifest link + valid manifest + 192/512/maskable icons + SW with fetch handler all PASS (was: link missing, everything else green) · diff vs the v2.6.1 zip = `nuxt.config.ts` + this file** |
| **v2.6.3 — dev 404 on the manifest link silenced (2026-11-14, owner-reported)** | **The v2.6.2 `<link rel="manifest">` is emitted in production builds only (D34): `...(isDev ? [] : [entry])` in `app.head.link`, reusing the CSP's `isDev` signal. Verified: dev serves no link on `/` or `/settings` (nothing fetches the route → no console 404; icon/apple links intact), prod unchanged (link in the served HTML of `/`, `/settings`, `/auth/signin`; `.output/public/manifest.webmanifest` served 200 `application/manifest+json`). One code file changed (`nuxt.config.ts`)** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 206 · mocked Playwright 34 (re-run, 3.2 m) · build green · budget 165.9/300 KB · dev manifest-link count 0 on `/` and `/settings`; prod link + manifest 200 on the fresh build's server · diff vs the v2.6.2 zip = `nuxt.config.ts` + this file** |
| **v2.7 — hero CTA follows the session + recycle #3 restoration (2026-11-14, owner-requested)** | **`app/pages/index.vue`: signed-in visitors see one "My Trips" button (→ `/trips`); signed-out visitors see "Create your account" + "Sign in" (D35). The old "You are signed in — open your trips" hint is replaced by the button. Delivered ON TOP of a full restoration: sandbox recycle #3 had reverted the tree to the v2.3-era snapshot, so the v2.4 fixes, the v2.6.1 install card, D33 and D34 were rebuilt first (all matching their recorded decisions)** | ✅ **Delivered — two rebuilt files refined in v2.7.2 (D36)** | **lint 0 · typecheck 0 · vitest 206 · mocked Playwright 45 total → 35 passed + 10 env-gated (2 new specs: the hero-CTA session test + place-search-first-try) · build green · budget 165.9/300 KB · install card re-proven on iPhone/Android/desktop UAs + standalone (DOM counts + sheet contents) · manifest link re-verified dev-absent/prod-present** |
| **v2.7.2 — owner-flagged rebuild drift discarded (2026-11-14)** | **Exactly the owner's two listed files returned to their delivered v2-6-3 bytes (D36): `ItineraryItemForm.vue` (the original two-watcher place-search fix, `listbox` ref) and `settings.vue` (the v2.6.1 install card, `detectPlatform` + `guideSteps` structure). The v2.7 hero CTA and every other v2.7 file untouched; the only adjacent change is `scripts/verify-install-card.mjs`'s wait selector widened to accept the lineage card's `add-to-home-button` testid (tool-only, assertions unchanged)** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 206 · mocked Playwright 35 passed + 10 env-gated · build green · budget 165.9/300 KB · install card re-proven on the 4-scenario UA matrix against the restored card · prod manifest link + 200 `application/manifest+json` re-confirmed · both files diff-verified byte-identical to the delivered `pasyal-v2-6-3.zip`** |
| **v2.8 — Google sign-up on the Sign Up page (2026-11-14, owner-requested)** | **`app/pages/auth/signup.vue`: the Google OAuth flow from the sign-in page — `signInWithOAuth` with the redirect target carried through `/auth/callback?redirect=…` (invite links survive, FR-AUTH-07), an "or" divider, the outline button with the inline Google glyph, label "Sign up with Google", mutual disable with the email form while either is in flight. Deliberate non-changes (D37): the tour is not queued on the Google path (an account's freshness is unknowable at click time — parity with the sign-in page), and Google accounts keep getting the email-prefix display name from the existing `on_auth_user_created` trigger — no migration. Delivered on top of a byte-exact restore from the delivered `pasyal-v2-7-2.zip` after recycle #4 (the recycle also wiped the Playwright browsers — reinstalled)** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 206 · mocked Playwright 46 total → 36 passed + 10 env-gated (1 new spec: the button's presence + the OAuth start — the authorize URL carries `provider=google` and the invite redirect through `/auth/callback`) · build green · budget 165.9/300 KB** |
| **v2.9 — offline-mode audit report (2026-11-15, owner-requested)** | **[`offline-mode-state.md`](offline-mode-state.md) at the repo root: a full audit of the app's offline behavior — the verdict (read-mostly PWA with a queued-write path), the four-layer architecture (SW shell/navigations/tiles, read snapshots, write queue, online/offline UI), a screen-by-screen offline catalog for every route, both transitions (online→offline, offline→online), the storage/cache inventory, what the tests prove, nine documented gaps/accepted limitations, a 5-minute manual offline walkthrough, and five prioritized recommendations (listed, NOT implemented). Documentation only — zero code changes (D38). Delivered on top of a byte-exact restore from the delivered `pasyal-v2-8.zip` after recycle #5 (Chromium reinstalled; a stale pre-restore dev server on port 3000 killed first)** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 206 · mocked Playwright 36 passed + 10 env-gated (the v2.8 baseline re-run on the restored tree) · build green · budget 165.9/300 KB · report grounded in file-level evidence, no placeholders** |
| **v2.10 — immersive scroll-driven landing page (2026-11-15, owner-requested)** | **`app/pages/index.vue` becomes a thin page over `app/components/landing/*`: Hero ("Group travel, sorted." + the D35 session CTAs + the turtle peeking in) → Plan (pinned stage; the dashed route draws itself, day cards stack, a mini turtle swims the route) → Money (§6.6 receipts drop in, balance bars fill, the debt tangle collapses into "Dan pays Ana ₱5,500") → Map (island mini-map, itinerary pins, member dots — the opt-in/only-while-open promise) → Works anywhere (grounded in the v2.9 audit; keeps the exact smoke-tested install line) → Final CTA ("Make your first trip.", session-aware like the hero). One sea-turtle mascot (D39): a single SVG with pose groups (peek/receipt/point/wave), time-based blink, scroll-timeline pupil drift, dark-mode palette. Zero new dependencies: the scrubbed animation is pure CSS `animation-timeline: view()` (compositor-only, wrapped in `@supports` + `prefers-reduced-motion: no-preference`); browsers without SDA get the static base layout + a ~1 KB IntersectionObserver reveal (`useLandingMotion`); the Plan/Money/Map/Offline chapters are Nuxt **server components** (`.server.vue` — zero client JS; Hero/Final CTA stay client for the session CTAs). All copy is DOM text; every SVG is aria-hidden; `content-visibility: auto` on the two simple chapters; reserved stage heights (CLS 0)** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 206 · mocked Playwright 44 passed + 10 env-gated (8 new landing specs: 390×844 content+SDA+session, 360×640, 320 px overflow floor, reduced-motion static contract, no-JS prerender contract, ?landing=static reveal path) · landing+smoke specs also green against the production build · build green · budget 171.7/300 KB · landing CSS 4.46 KB gz / SVG 16.9 KB raw / Lighthouse mobile median 95 over 9 runs (89–97; A11y 100 · BP 100 · LCP ~1.2 s) — the v2.9 baseline measured 97–99 in the same sandbox (the landing's cost is the price of the story, kept within the owner's budgets)** |
| **v2.10-1 — owner-review fixes on the landing page (2026-11-16)** | **Exactly four presentational fixes on the v2.10 story, nothing else: Hero — the scroll hint centers under the text column at ≥640 px (it was pinned to the far-left edge on wide screens; on phones it stays bottom-left where the turtle owns the bottom-right) and the hero gains `margin-bottom: clamp(2rem, 7vh, 3.5rem)` before Plan; Plan — the day cards restructure to a fixed day / activity / time stack (grid `1fr` rows, capped width — the owner's sketch) so all three cards share one height and width; Money (D40) — every receipt shows its §6.6 split ("₱4,800 each · all 5"; dinner "₱1,500 each · no Ella"), the settle-up card lists all four payments (Ella→Ana 8,500 · Dan→Ana 5,500 · Dan→Carla 2,000 · Ben→Carla 4,000, "Everyone lands on ₱0 — check the math."), the balance bars get visible warm-sand fills for owes (they read as loading skeletons before), plus short-viewport handling (≤740 px tighter rhythm; ≤600 px the chapter unpins instead of clipping); Map (D41) — members become named person badges (person glyph, live ring, name label; names also in the DOM legend with color chips) and the resting placements repaired. The Offline/Final chapters, `tailwind.css`, app logic, SPEC, and every other route untouched** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 206 · mocked Playwright 44 passed + 10 env-gated (the landing content spec extended with the new contracts: split lines, all four payments, plan time lines, marker + legend assertions) · landing+smoke specs green against the production build · build green · budget 171.7/300 KB · landing CSS 5.05 KB gz (budget 8) · SVG 18.2 KB raw (budget 25) · Lighthouse mobile 95 / A11y 100 / BP 100 / LCP 1.22 s · new 6-viewport pinned-stage fit harness (320×568 → 1440×900) all green · before/after vision review (hero, money rest+mid+dark, map light+dark, plan)** |
| **v2.10-2 — settle-up block removed + animated travel scenery (2026-11-16, owner-requested)** | **Exactly two changes: Money (D42) — the `money-settle` block (the decorative debt-tangle SVG + the "4 payments settle everything" card + the receipt-pose turtle) is removed at the owner's direction ("can you check what is this money-settle do? i think its better to remove it"); the chapter keeps the §6.6 receipts with their split lines and the balances tally, the intro sentence that narrated the tangle→payments beat is rewritten, and the scrub track is shortened 240→200svh with the beats re-mapped to fill the whole pin window; Scenery (D43) — a new `LandingScenery.server.vue` backdrop behind the whole story: two mountain ranges (gradient-faded feet), a river with an animated flow line winding into a lake with breathing ripples, and a two-band ocean lapping along the viewport bottom — ambient `prefers-reduced-motion`-gated loops + SDA `scroll(root)` mountain parallax, `isolation: isolate` on the story root for the z-index -1 layer, WCAG-verified palette both schemes. Fallout fix (D44): the landing's `:global(html.dark) .x` dark rules never applied (the compiler drops the descendant — the recorded D39 caveat); the three task-touched components now use fully-global `:global(html.dark .x)` selectors, so dark mode actually flips the map frame/islands, the owes bars, and the scenery. The Plan/Map/Offline/Final chapters, the turtle, `tailwind.css`, and every other route untouched** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 206 · mocked Playwright 44 passed + 10 env-gated (landing spec updated: payments/tangle absence asserted, balances contracts added, scenery presence, turtle count 4→3) · landing+smoke specs green against the production build · build green · budget 171.7/300 KB · landing CSS 4.56 KB gz (budget 8) · SVG 16.87 KB raw (budget 25 — the tangle+turtle removal outweighs the scenery) · Lighthouse mobile 97 / A11y 100 / BP 100 / LCP 1.21 s · vision review (hero/plan/money/final light+dark, desktop fade) · recycle #8 restoration from `/tmp/my-project/zip-archive/pasyal-v2-10-1.zip`** |
| **v2.10-3 — itinerary card: owner's row order + 3-line clamp (2026-11-18, owner-requested)** | **`app/pages/trips/[id]/itinerary/index.vue` (D45): the item card shows one line per fact in the owner's exact order — Title, Time (own row, 🕒), Location (own row, 📍), Description, Open booking, Open in Maps, Edited by — and every info line clamps at 3 lines (`break-words line-clamp-3`), so long titles/place names/pasted descriptions can no longer stretch a card into a wall of text. The two links promote from inline underlined text to compact outlined chips (🎟️ / 🗺️, one per line, mobile-friendly tap targets, same `primary` token both schemes). pages.spec.ts fallout only: the single time·place line assertion splits into two row assertions, link names follow the new labels, and two new contracts prove the row order (position check on both fixture cards) + the clamp class count. `map.vue`'s own popup link, the form, and every other route deliberately untouched** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 206 · mocked Playwright 44 passed + 10 env-gated · build green · budget 171.7/300 KB (CSS-class-only change, no JS delta) · real-browser clamp proof (6-line title renders at exactly 3 lines, `-webkit-line-clamp: 3`, 66/22 px) · vision review light+dark at 390×844 with a long-text fixture · recycle #9: tree restored byte-verified from the delivered `pasyal-v2-10-2.zip`, stale port-3000 dev server killed, Playwright Chromium reinstalled** |
| **v2.10-4 — Money settle-up card restored, tangle kept out (2026-11-18, owner-requested)** | **One change (D46): the owner asked to "revert it back and remove only this illustration" (quoting the money-tangle SVG) — so `LandingMoney.server.vue` returns to its v2.10-1 form (the "4 payments settle everything" card with all four §6.6 payments, the receipt-pose turtle, the intro sentence, the 240svh track + original beat map, the ≤740px settle tweaks) with the tangle illustration alone removed (the SVG, its base rules, the scrubbed overlay + `lnd-money-tangle` keyframes, the `.money-settle` overlay anchor); the v2.10-2 D44 dark selector fix is kept on purpose. `landing.spec.ts` fallout only: the four payments + `.money-settle`/`.money-turtle` presence re-asserted, "Dan pays Ana" back in the 360×640 / reduced-motion / ?landing=static specs, the no-JS turtle count back to ≥4 — the tangle-absence assertion and the v2.10-2 balances/scenery contracts stay. The Itinerary page, the scenery, the Plan/Map/Offline/Final chapters and every other route untouched** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 206 · mocked Playwright 44 passed + 10 env-gated · build green · budget 171.7/300 KB (server component — no JS delta) · production-build vision check light+dark at 390×844: settle card + turtle present, no tangle (the only curve left is the scenery river behind the story), `.money-track` measured 2025.59 px ≈ 2.4 × 844 (240svh back), `--lnd-owe` flips to the dark value (D44 survives) · diff vs the v2-10-3 zip = the component, the spec, this file** |
| **v2.11 — offline trips list + balances offline UX (2026-11-19, owner-reported)** | **Two owner reports from real offline use. (1) "i cannot see the list of my trips. its show the offline warning that i am offline" — root cause: since M5 the `/trips` stale banner sat in the loading/error `v-else-if` chain, so an offline snapshot restore showed the banner and suppressed the list entirely (reproduced in the production build; the existing offline e2e asserted banners on the itinerary/expenses tabs, which never had the bug, so it slipped through). Fix (D48): the banner is standalone like the other tabs, plus two hardening layers — `reconstructOfflineTripList` (pure, in `app/lib/offline.ts`, unit-tested ×5) rebuilds the index from the per-trip snapshots already on the device when the list snapshot is missing (my-membership filter, dedupe, newest-first; `my_net_minor` is server-computed so the balance badge is hidden on rebuilt rows, banner says "the trips you've opened on this device"), and `app.vue` warms the `__trips_list` snapshot once per app start when online + signed in. (2) "in Balances Page, it says 'TypeError: Failed to fetch' what do you think is the best flow or UX for this matter? I will go to your recommendation" — implemented recommendation (D47): the same offline contract as every other tab — new `balances` snapshot kind (`{balances, settlements, expenses}` per trip), `browserOffline()` fast path + `isNetworkError` fallback → snapshot restore under the amber banner (no doomed fetches, no retry backoff), transport errors never render raw (no snapshot → `OFFLINE_NO_SNAPSHOT` + Try again; real server errors → "Could not load balances. Please try again."), and record/confirm/delete payments refuse offline with `OFFLINE_BLOCKED_MESSAGE` at the entry point (online-only by design, FR-PWA-04 scope — money writes are not queued). Balances also reload after the offline queue flushes (`useQueueSynced`). Files: `app/pages/trips/index.vue`, `app/pages/trips/[id]/balances.vue`, `app/lib/offline.ts`, `app/app.vue` + the two specs + the two state docs. The landing page, the itinerary card, and every other route untouched** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 211 (206+5 new reconstruction tests) · mocked Playwright 49 passed + 10 env-gated (44+5 new v2.11 specs: warm, rebuild, balances snapshot restore, balances friendly empty, offline record refusal) · build green · budget 172.0/300 KB (+0.3 KB) · production-build offline verification 15/15 against the real SW with aborted Supabase requests (`scripts/verify-offline-v211.mjs` pattern) · 390×844 screenshots pixel-checked (content + amber banner) · diff vs the v2-10-4 zip = the four app files, the two specs, the two docs · recycle #10: tree restored from the delivered `pasyal-v2-10-4.zip`, stale port-3000 dev server killed, Playwright Chromium 1254 reinstalled** |
| **v2.12 — SEO & discoverability pass for pasyalph.com (2026-11-21, owner-requested)** | **The app is live in production on the owner's permanent domain; this pass makes it findable. Code (D49): keyword-bearing landing title (verbatim — page-level `titleTemplate: null`, because the config's function template only applies post-hydration and crawlers read the raw HTML), meta description, canonical + og:url from a new `runtimeConfig.public.siteUrl` (default `https://pasyalph.com`, `NUXT_PUBLIC_SITE_URL` override), Open Graph + Twitter `summary_large_image` tags with a generated 1200×630 brand card (`public/images/og-card.png` via `scripts/generate-og-card.py`, landing palette + icon + wordmark, VLM design-QA'd), WebApplication JSON-LD (TravelApplication, featureList, free offer), prerendered `/robots.txt` (landing + /auth crawlable; the ssr:false session shells and the API proxy disallowed) + `/sitemap.xml` (one URL — the landing — build-date lastmod) as Nitro server routes baked static, optional GSC/Bing verification metas via env, og-card + robots.txt excluded from the SW precache. Owner side: **`docs/seo-guide.md`** — GSC (Domain property DNS TXT → sitemap → Request Indexing, honest timelines), Bing import (covers DuckDuckGo/Yahoo), social debuggers, Rich Results test, Vercel canonical-host hygiene, analytics options, Product Hunt / communities / PWABuilder-Store / directories / later-blog marketing surfaces, anti-patterns, maintenance. Files: `app/pages/index.vue`, `nuxt.config.ts`, `server/routes/robots.txt.get.ts` + `sitemap.xml.get.ts` (new), `public/images/og-card.png` (new), `scripts/generate-og-card.py` + `verify-seo-v212.mjs` (new), `tests/e2e/landing.spec.ts` (+2 specs), `.env.example`, `docs/seo-guide.md` (new), `project-state.md`. No app screen, component or behavior touched — head tags, two crawler endpoints and docs only** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 211 · mocked Playwright 51 passed + 10 env-gated (49+2 new SEO specs) · build green · budget 172.5/300 KB (+0.5 KB) · 19/19 production-build SEO verification (`scripts/verify-seo-v212.mjs`) · landing+smoke 17/17 vs the production build · Lighthouse mobile 89 & 94 across two runs (the v2.10-documented 89–97 band; A11y 100 · BP 100 · LCP 1.23–1.33 s) · og-card 1200×630 35 KB, not precached · diff vs the v2-11 zip = the listed files · recycle #11: restored from `pasyal-v2-11.zip`, port-3000 server killed, Chromium 1254 reinstalled** |
| **v2.13 — liquid glass UI/UX pass (2026-11-21, owner-requested)** | **The owner asked for the iOS-26 "liquid glass" look across the whole app ("make all the information, details, value is easy to read and understand, and all the buttons, toggle, cards, and other functions and design should be consistent in all pages"), uploading 7 current-app screenshots as reference ("that doesn't mean that is the final design, i want you to assess it. it just i want to improve the UI/UX… i trust you") and asking not to break function ("focus on the design and not in the function or logic"). Implemented as a four-material design system (D50) in `tailwind.css`: `.glass` (translucent resting surfaces — cards, list groups, the expenses stat strip, empty states; deliberately NO backdrop-filter), `.glass-blur` (frosted floating surfaces — sheets/dialogs, the tour card, the place-search dropdown, 64% mix over the scrim), `.glass-btn` (one shared outline/secondary control material with one hover/active fill) and `.ios-material` redefined as the liquid-glass chrome — all sharing new `--glass-border/highlight/shadow/shadow-float` + `--btn-sheen` tokens (light: white glass, specular top edge, on a mint-washed canvas; dark: smoked glass, moonlit 8% rim) plus two ≤9% emerald radial canvas washes on `body` that give the translucency something to glow against. Consistency pass over every surface: the Card/Badge/Button/Input/Textarea/Switch/DialogContent/EmptyState primitives wear the materials (pill buttons keep the 0.97 press-scale and gain the sheen; ONE `.field` material for every input/select/textarea app-wide including every raw `<select>`; the sheet is frosted glass with 28 px corners and the grabber; the switch keeps UISwitch anatomy with a rim-highlighted track); the trip tab bar becomes the signature **floating glass capsule** (detached from the edge, `rounded-[1.625rem]`, trip content scrolls beneath the blur; page clearance pb-24→pb-28); the expenses toolbar becomes a glass stat strip (₱ total in bold tabular figures + expense count + member-initial cluster — the owner's reference layout); the trips-list balance badge moves UNDER the meta line (the reference layout; kills the wrap crowding); the amber offline banners get one shared glass treatment WITH dark variants (they had none); rows inside cards sit in `bg-card/45` wells; itinerary link-chips become glass pills; the map frame gets a bezel. **The dark scheme goes live**: new `app/plugins/color-mode.client.ts` toggles `.dark` on `<html>` from `prefers-color-scheme` (until v2-13 nothing ever set the class — the style guide §9 palette, every `dark:` variant and the D44 landing fixes were dormant code), `color-scheme` added for native controls. Real UX gap found by the visual pass: the Record-a-payment "To" select rendered BLANK when opened via the plain button — now shows a "Select member" placeholder (the submit guard is unchanged). The landing story components, all app logic, data flows, testids, aria-labels and every user-facing string untouched — visual classes and one presentation-only plugin. `style-guide.md` §5 (Materials → the family table + the why-cards-don't-blur performance rule), §7 (Buttons/Inputs/Cards/Tab bar/Sheets) and §9 (dark mode now live) rewritten; `scripts/visual-v213.mjs` (new) shoots all 19 key surfaces (390×844, light+dark) against the production build with mocked Supabase data | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 211 · mocked Playwright 51 passed + 10 env-gated (zero spec edits — every DOM contract held: the ExpenseForm split-preview `rounded-lg border bg-muted/40` selector, `p.line-clamp-3` ×4, map pin classes, all testids/aria-labels/strings) · build green · budget 172.7/300 KB (+0.2 KB) · Lighthouse mobile 84/90/90/89 across four runs (the 84 a cold-cache outlier; within the v2.10-documented 89–97 band; A11y 100 · BP 100 · LCP 1.20–1.27 s · TBT 400–620 ms) · VLM design review over the 19 screenshots in 4 passes — every finding fixed and re-verified (trips-row badge crowding, avatar-chip size, sheet translucency 72→64%, switch track contrast, the blank To-select, tab-bar clearance) · dark mode live and VLM-verified on 5 surfaces · diff vs the v2-12 zip = the design-system files + this doc · recycle #12: tree restored from the delivered `pasyal-v2-12.zip` (the sandbox had reverted to a pre-v2.10-4 snapshot), stale port-3000 server killed, Playwright Chromium 1254 reinstalled, the v2-10-4/11/12 zips copied into `zip-archive/`** |
| **v2.13 Expenses follow-up — stat card aligned, filter sheet, 3-column rows (2026-11-22, owner-requested)** | **Three owner requests for the Expenses tab, based on `pasyal-v2-13` and a Splitwise-style reference mockup ("i uploaded the reference images"): (1) "the first card 'Expenses' is not properly aligned, can you check the placement of each value" — the v2-13 stat strip was one flex-wrap line (total + 'total' label + count + avatar cluster + Add button) that wrapped unpredictably at phone widths; it is now two purposeful rows: the small-caps count label + member-initial cluster on top, the big tabular total + the Add action below (the reference's card anatomy, still WITHOUT the per-head figure — D50's math rule). (2) "change the filter, when the button clicked, you can filter the category, member, and date range" — the always-on 2×2 select grid + search row becomes the reference's search-with-magnifier + `Filter` pill; the pill opens the shared glass bottom sheet (DialogContent) holding Category / Member / From / To with small-caps `Label`s, live-apply on the same reactive refs, an active-count dot on the pill, and Clear all + Done in the footer. FR-EXP-10's filter semantics, the search, `hasFilters`/`clearFilters` and every date/category/payer matching rule untouched. (3) "Make the each expenses have 3 column. icon | Information Value | Price & how it split" — every row (linked and pending-sync alike) is now a 40-px category icon tile (`bg-primary/10` + hairline border, one stroked lucide-style line icon per category, `role="img"` + `aria-label` for screen readers) | title (15 px semibold) + one meta line | amount (15 px semibold tabular) + the split-type pill; the standalone category Badge is gone (the tile IS the category), and the meta keeps its exact `paid by X · N sharers` string while the date drops to the new compact `formatDateShort` ("Nov 11") — measured so the full meta fits ONE line at 390 px (rows `px-3 py-3`, `gap-2.5`, meta 11 px caption; long payer names still wrap cleanly at a space). New `formatDateShort` in `app/lib/trips.ts` (+1 unit test). aria-label rename to the owner's word: "Filter by payer" → "Filter by member" (visible label "Member", options "Paid by X" — semantics unchanged). Files: `app/pages/trips/[id]/expenses/index.vue`, `app/lib/trips.ts`, `tests/unit/trips.spec.ts`, `tests/e2e/pages.spec.ts` (the UI-06 spec now opens the sheet before asserting the filter labels, and exercises a real category filter + search combine), `style-guide.md` §7 (new "Expense rows & the stat card" subsection), `scripts/visual-expenses-v213.mjs` + `scripts/measure-expense-row.mjs` (new visual/geometry harnesses), `project-state.md`. Every other page, component and behavior untouched** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 212 (211+1) · mocked Playwright 51 passed + 10 env-gated (the updated UI-06 spec green — link name, ₱ amount, 'paid by Ana · 5 sharers', search, Add expense, sheet labels, category+search combine all asserted) · build green · budget 172.7/300 KB (+0.0 KB) · 3-round VLM visual review at 390×844 light+dark (rest / sheet open / filtered): round 1 found the meta wrap + the squeezed search field → fixed (compact date, measured geometry, Clear button folded into the sheet), round 3 approved with zero defects (stat card, one-line metas, pill badge, dark mode, filtered state all verified) · DOM geometry measured programmatically (`wrapped: false` at 390 px) · diff vs the v2-13 zip = the listed files · recycle #13: tree restored byte-verified from `zip-archive/pasyal-v2-13.zip` (the sandbox had reverted to a pre-v2.10 snapshot), stale port-3000 server killed, Playwright Chromium 1254 reinstalled** |
| **v2.13-2 — chrome refinements: shadowless header, 2-column trip header, members-only owner actions, docked tab bar, itinerary day filter (2026-11-22, owner-requested)** | **Five changes across four files: `app.vue` — the header keeps its frosted `.ios-material` chrome but loses the float drop-shadow (a scoped `[box-shadow:inset_0_1px_0_0_var(--glass-highlight)]` override; the specular top edge stays), and the app footer's bottom padding grows 4.5rem → 5rem for a visible gap above the docked bar; `trips/[id].vue` — the trip header becomes `grid-cols-[minmax(0,1fr)_auto]` (Trip information | status badge: a long name truncates, the Active/Archived badge never wraps below), the Edit trip / Archive / Delete row gains `isMembersPage` (`route.path === /trips/{id}`) so it renders only on the Members tab, and the tab bar drops the floating capsule for a docked full-bleed glass bar (`w-full max-w-3xl`, `rounded-t-[1.25rem]`, `border-x border-t`, glass + padding under the home indicator; content still scrolls beneath the blur); `itinerary/index.vue` — the owner's scrollable day filter: one clip line of "All" + Day N pills (`overflow-x-auto`, `shrink-0`, scrollbar hidden, `-mx-4 px-4` edge-to-edge), filled pill = active, never disabled (an empty day is a jump target), hidden while loading or with ≤ 1 day, removing the filtered-to day falls back to All. No logic, data flow, testid or aria-label changes anywhere else** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 212 · mocked Playwright 51 passed + 10 env-gated (the UI-10 itinerary spec extended: filter group visible, Day 2 click hides Day 1, All restores) · build green · budget 172.7/300 KB (+0.0) · visual review at 390×844 light+dark: 35 geometry checks (badge row alignment, truncation, one-line filter at 36 px, 832 px chip overflow scrolling, docked bar flush at bottom 0 / left 0 / right 390, glass shadow kept on the bar) + 4 glass/clearance checks (backdrop-filter + 72% mix live on both bars via a red-stripe translucency test; footer last line 12.5 px above the bar) — all passing; VLM approved light+dark with its "opaque bar" claim disproven by computed styles + the red test · recycle #14: tree restored byte-verified from the delivered `pasyal-v2-13.zip` (the sandbox had reverted to a 2026-11-14 snapshot), stale port-3000 server killed, Playwright Chromium 1254 reinstalled** |
| **v2.13-3 — badge cap, matched Edit/Delete pills, itinerary glass artifact (2026-11-22, owner-requested)** | **Three fixes in three files: `expenses/index.vue` — the stat card's member cluster renders `visibleMembers` (`membersCanonical.slice(0, 3)`) plus a "+N more" text chip (`hiddenMemberCount`, ml-2.5 netting a small gap past the cluster's -space-x-1.5, `whitespace-nowrap`, same 11 px semibold caption tone as the count label; the cluster stays aria-hidden decorative, and the full member list remains available in the Filter sheet); `expenses/[expenseId]/index.vue` — the Edit action becomes a plain `Button size=sm variant=outline` that navigates with `navigateTo(...)` in its click handler, exactly matching Delete's element, variant, size and classes (the `as-child`+NuxtLink anchor/button pair was the only height asymmetry between the two pills — e.g. any environment where the Primitive→anchor class merge degrades renders Edit as a bare text link next to a 32 px pill; no e2e spec clicked the Edit link — all edit flows use direct URLs, so no spec edits); `itinerary/index.vue` — the day `article.glass` gains `overflow-hidden` (clips the square-cornered `bg-foreground/[0.03]` day-header band to the rounded silhouette), the day-filter row gains a `day-filter` hook class + scoped `.day-filter :deep(.glass-btn) { backdrop-filter: none }` (Chromium composites backdrop-filter children of a scroll clip against the scroller's unpainted black overflow region — the sharp-cornered plate under the glass the owner reported; GPU-only, invisible in headless software rendering), and the Open booking / Open in Maps link pills drop `backdrop-blur-sm` (resting surfaces, per the D50 rule). No logic, data, testid, or aria-label changes anywhere** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 212 · mocked Playwright 51 passed + 10 env-gated (zero spec edits) · build green · budget 172.7/300 KB (+0.0 KB) · mocked visual harness re-run at 390×844: cluster = 3 circles + "+4 more" (7-member mock), day pills backdrop-filter none (All solid emerald, Day 1/2 resting glass 76% mix), card links backdrop-filter none, Edit/Delete both `<button>` 32 px at y=153 with identical class tails; VLM review of the fixed stat card approved · diff vs the v2-13-2 zip = the three listed pages + this doc** |
| **v2.13-4 — map full-screen pass: scrollable day filter, viewport-measured canvas, floating share toggle + toasts, no legend/presence, edge direction chips, icon-only locate (2026-11-23, owner-requested)** | **Seven owner requests, two files (+ the e2e spec): `app/pages/trips/[id]/map.vue` — (1) the day filter becomes the itinerary page's one scrollable clip line (`day-filter` `-mx-4 px-4 overflow-x-auto`, `shrink-0` pills, scrollbar hidden, plus the same v2-13-3 scoped `.day-filter :deep(.glass-btn) { backdrop-filter: none }` Chromium mitigation); (2) the canvas is measured against the real viewport instead of a fixed 65 vh — `sizeMapToViewport()` sets height = `innerHeight − document-space top of the shell − docked tab bar − 8 px` (re-run on resize/orientationchange and via a `watch([loading, trip, sharingOn, loadError])`; a 300 px floor only guards a degenerate sliver, and the CSS fallback keeps `h-[65vh] min-h-[300px]`), the canvas is ALWAYS mounted with loading/error/empty as overlays over it, and the shell gains `isolate` so the overlays' z-450/500 stay inside the map's stacking context (app chrome, dialogs and the tour overlay keep painting above — without it the empty-state overlay covered the onboarding tour's Next button); (3) the "Share my location" Card is replaced by a 44 px on/off button floating in the map's lower-left corner (broadcast-wave icon, solid primary + pulsing dot when on, glass when off; same `sharing-toggle` testid, `data-state`, aria-label and consent-dialog flow) with a `map-toast` floating confirmation that fires ONLY on a real state change ("Location sharing on — visible to trip members." / "Location sharing off. Your pin was removed.") — the permission-denied auto-off path still surfaces its own alert; (4) the legend row (stops / members / last-seen / demo chips) is gone; (5) the "In the app now" presence line is gone (`presenceIds` no longer read here; the engine's presence tracking still runs); the card's permission/channel-status lines survive as floating overlays over the canvas. `app/components/map/TripMap.client.vue` — (6) edge indicators: every stop or member pin outside the current viewport gets a direction chip pinned to the padded map edge (parametric ray clip from the viewport center, `EDGE_PAD` keeps chips clear of the zoom control / status card / share toggle / locate button, rAF-throttled on every `move zoom resize` + after marker/pin batches, capped at 8 with live > stale > demo > stop priority, kind-colored chip with a rotated arrow + stop number / member initial, `aria-label` names the target, tap pans there at zoom ≥ 13); (7) the "My location" control becomes an icon-only 44 px circular glass button (crosshair icon, same aria-label/behavior; the locateMessage note moves up to `bottom-20` to clear the new lower-left toggle); plus a `ResizeObserver` → `invalidateSize` so Leaflet re-measures the viewport-sized canvas (and on rotate). `tests/e2e/pages.spec.ts` — the legend/presence/demo-chip assertions flip to `toHaveCount(0)`, and the map specs gain v2-13-4 coverage: single-line filter geometry, canvas-fills-to-the-tab-bar bounding-box math, icon-only locate, the pan → chip → tap → pan-back edge-indicator flow, the toggle's lower-left placement, and the on/off toast texts. No other page, component, behavior, testid or aria-label changes** | ✅ **Delivered** | **lint 0 · typecheck 0 (one TS2783 duplicate-key fixed: `{ key, ..., ...t }` → `{ ...t, x, y, angle }`) · vitest 212 · mocked Playwright 51 passed + 10 env-gated · build green · budget 172.8/300 KB (+0.1 KB) · Playwright Chromium 1254 reinstalled after the sandbox recycle (the 7 map-area specs, then the full suite) · diff vs the v2-13-3 zip = the two map files + the e2e spec + this doc** |
| **v2.13-5 — the sharing banner renders on the Members tab only (2026-11-23, owner-requested)** | **One request, one component (+ the two e2e specs): `app/components/location/LiveLocationStatus.client.vue` — the FR-LOC-11 banner (the "📍 Sharing location: visible to trip members. It stops when you close the app or switch sharing off." paragraph) gains an `isMembersPage` gate (`route.path === /trips/{tripId}` — route-exact, the same rule the wrapper's isActive uses for the Members tab and v2-13-2 used for the owner-actions row) appended to its existing v-if, so the paragraph renders ONLY on the Members tab and is absent from Map / Itinerary / Expenses / Balances and every child route. The engine responsibilities are untouched: the trip wrapper still mounts the component on every trip screen, still starts/stops the private realtime channel, seeds persisted positions and runs the geolocation watcher while sharing is on — transmission never depended on the banner, and the banner still appears/disappears reactively with the sharing flag on the Members tab. The banner's text, `sharing-banner` testid, `role="status"` and styling are unchanged; the v2-13-4 map toggle/toasts are untouched. `tests/e2e/pages.spec.ts` — the consent/toggle spec (title updated): `sharing-banner` `toHaveCount(0)` on the map after sharing turns on, a REAL client-side Members tab switch (the wrapper stays mounted — the v-if must react to the route, not a remount) asserts the banner with both sentences, and each off/on flip is verified on the Members tab between map visits. `tests/e2e/e2e-07.spec.ts` — Ana's and Ben's banner checks become Members-tab visits (then back to the map for the pin assertions), and the switch-off check asserts the banner is gone on the Members tab after the FR-LOC-02 pin-disappearance window (the 5 s assertion itself keeps its original ordering). No other page, component, behavior, testid or aria-label changes** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 212 · mocked Playwright 51 + 10 env-gated · build green · budget 172.8/300 KB (+0.0 KB) · diff vs the v2-13-4 zip = the component + the two e2e specs + this doc · recycle #15: tree restored byte-verified from `zip-archive/pasyal-v2-13-4.zip` (the sandbox had reverted to a pre-v2.13 snapshot), stale port-3000 server killed, Playwright Chromium 1254 reinstalled** |
| **v2.13-6 — Map day-filter pills at one height on touch screens, including no-stop days (2026-11-23, owner-requested)** | **One request, one scoped CSS rule (+ the e2e spec): `app/pages/trips/[id]/map.vue` — the owner's report "the day button filter is not same height with no active location or pin" root-caused to an interaction between two deliberate rules: the map disables a day pill when that day has no LOCATED itinerary item (`:disabled="!dayWithItems(day.id)"`, FR-ITN-08) and the global M6 NFR-UX-02 touch-target CSS sizes only ENABLED controls on coarse pointers (`button:not(:disabled) { min-height: 2.75rem }` — disabled controls are not touch targets), so on a phone the enabled pills ("All days" + days with stops) stretched to 44 px while the no-stop days kept the 32 px `size="sm"` height — a ragged two-height row. Fix: one scoped `@media (pointer: coarse) { .day-filter :deep(button) { min-height: 2.75rem } }` in map.vue's style block gives EVERY pill in the row the same 44 px min-height, enabled or disabled (presentation-level equalization only — the global a11y rule and its disabled-control semantics are untouched); fine-pointer environments are untouched (all pills were already uniform at 32 px); the itinerary page needs nothing (its day pills are never disabled by design, v2-13-2). `tests/e2e/pages.spec.ts` — new coarse-pointer spec (`devices['Pixel 5']` context): a third mock day (D3) with only an UNLOCATED item is injected through endpoint-specific routes registered after the blanket handler (the place-search spec's pattern) + a reload; asserts 4 pills render, Day 3 is disabled, "All days" enabled, and every pill's `getBoundingClientRect().height` is equal and 44 px (± 0.5) — verified to FAIL with the rule removed and PASS with it (regression-proof). No other page, component, behavior, testid or aria-label changes** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 212 · mocked Playwright 52 passed + 10 env-gated (+1 new coarse-pointer spec) · build green · budget 172.8/300 KB (+0.0 KB) · diff vs the v2-13-5 zip = the map page + the e2e spec + this doc · recycle #16: tree restored byte-verified from `zip-archive/pasyal-v2-13-5.zip` (the sandbox had reverted to a pre-v2.13 snapshot), stale port-3000 server killed, Playwright Chromium 1254 reinstalled** |
| **v2.13-7 — the global footer removed; the docked tab bar is the bottom chrome at every width (2026-11-25, owner-requested)** | **One request, one deletion + one spec: `app/app.vue` — the global `<footer>` (brand line "Pasyal — group travel, sorted" + privacy line "Location sharing is opt-in, off by default, and stops when the app closes") is REMOVED, replaced by a comment recording the decision. Root cause (probe-verified at 1280×800 and 820×1180): the fixed docked tab bar (v2.13-2) covers the last ~68 px of the document at EVERY width, but the footer only carried phone-grade clearing padding (`pb-[calc(5rem+safe-area)]`, collapsing to `sm:pb-5` = 20 px at ≥ sm) — so on medium-to-large screens the footer's whole 57 px body sat entirely BEHIND the glass bar on every trip screen even fully scrolled, invisible; non-trip screens (trips list, settings) showed it fine, which matched the owner's "medium to large screen, the footer cannot be seen". The owner left fix-vs-remove to the pass and removal won: clearing the bar with global padding would add a ~80 px dead gap on the many screens with no tab bar, and route-scoped padding would couple the global shell to per-page chrome — negative trade-offs for content that is verbatim redundant (brand: sticky header on every screen; privacy: landing hero, landing map section, sign-in screen, join screen, consent sheet). The flex-column shell, header, mobile menu, dialogs and every page are untouched. `tests/e2e/pages.spec.ts` — new spec (default Desktop Chrome 1280×720 viewport): `footer` count 0 on the trips list, then with the trip mocks on the expenses tab: Tokyo-hotel content rendered, `footer` count 0, and the `Trip sections` nav still visible as the bottom chrome; verified to FAIL with a footer element re-added to app.vue and PASS without it. No other page, component, behavior, testid or aria-label changes** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 212 · mocked Playwright 53 passed + 10 env-gated (+1 new footer-removal spec) · build green · budget 172.6/300 KB (−0.2 KB) · diff vs the v2-13-6 zip = app.vue + the e2e spec + this doc · recycle #17: tree restored byte-verified from `zip-archive/pasyal-v2-13-6.zip` (the sandbox had again reverted to a pre-v2.13 snapshot), stale port-3000 server killed, Playwright Chromium 1254 reinstalled** |
| **v2.13-8 — pre-merge review + the reusable merge checklist for the v2-13-* branch (2026-11-25, owner-requested, docs-only)** | **Two new repo docs, zero code changes: `docs/MERGE-CHECKLIST.md` — the owner's EVERY-merge gate list (reusable), seven phases: (0) branch hygiene — clean tree, the branch matches the last delivered zip byte-for-byte, project-state rows complete, the zip packaging template verbatim (no .env/node_modules/.nuxt/.output/test-results inside), no secrets in the diff; (1) the six automated gates with the certified v2-13-8 baselines — lint 0 · typecheck 0 (SUPABASE_KEY warning expected) · vitest 212 passed/52 skipped · build green · budget ≤ 172.6 KB gz / 300 KB · mocked Playwright 53 passed + 10 env-gated; (2) the real-Supabase phase — the 10 env-gated suites run with actual credentials (e2e-01/02/04/05/07/11/12/13) because they skip silently without keys; (3) the manual device pass — GPU glass rendering on real Chrome + iOS Safari (headless software raster cannot see the backdrop-filter artifacts), coarse-pointer phone (docked bar + safe area, one-height day pills, Members-only banner, 44 px hits), tablet/laptop widths (bar capped, map fills, no footer), installed-PWA safe areas, dark mode, rotate; (4) the 13-item branch feature smoke (every owner improvement v2-13-2..7 with its observable "correct" state); (5) the privacy-copy audit (five surfaces now carry the opt-in promise — the footer was removed in v2-13-7); (6) merge mechanics — re-run the gates ON MAIN, deploy + production smoke, tag, archive the merged zip; plus a written-waivers rule (no silent skips). `docs/MERGE-REVIEW-v2-13.md` — the one-time review of THIS branch: method (zip-chain diffs, the delivered zips as source of truth), the per-version change map table, the untouched-zones list (supabase/, server/, app/lib/, composables, ui kit, public/ PWA, nuxt.config, package.json, all non-trip pages — hence no DB/dependency/service-worker step on merge), six area findings (shell/chrome, location engine & banner — engine responsibilities untouched across the branch, only the banner paragraph is route-gated; map — the canvas math reads the bar's live height, 68 px fallback; expenses/itinerary; tests — every feature locked by a regression-proven spec, no test weakened; docs/scripts — the two v2-13-2 verification scripts are read-only evidence, optional to keep), a 7-item risk register (R1 real-Supabase run · R2 GPU glass unverifiable headless · R3 Chromium-only automation · R4 on-device safe areas · R5 canvas math coupled to the bar · R6 touch-height rule must not widen the global a11y rule · R7 privacy-copy consolidation), and the verdict: code-wise READY, the open items are exactly the checklist's Phases 2–4. Also updated: this state doc only. No other page, component, behavior, testid or aria-label changes** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 212 · build green · budget 172.6/300 KB (±0.0 KB — docs don't ship in the bundle) · mocked Playwright 53 passed + 10 env-gated · diff vs the v2-13-7 zip = the two new docs + this doc only · tree byte-verified against the v2-13-7 zip before the work (no recycle this time)** |
| **v2.13-9 — the pre-merge review-and-fix pass: time-bomb fixture fixed, three coverage gaps closed, evidence tool updated, whole battery re-run (2026-11-25, owner-requested)** | **Four fixes, no app-code changes: `tests/e2e/pages.spec.ts` — (1) the member-positions fixture became `makeMockLocations()`, computed per request inside the route handler instead of frozen at module import — the old const let Carla's "20 s ago" position age past the 2-minute stale threshold (`app/lib/location.ts`) while the suite ran, making the member-pins spec a latent time bomb (it failed in-suite / passed standalone twice during the re-test; v2-13-8 passed only by timing luck); (2) NEW five-surface privacy spec (review R7): the "Location sharing is opt-in, off by default" promise asserted verbatim on the landing hero, the landing map section, the sign-in screen, the join screen (inlined sign-in flow — a second sign-in visit bounces off the live session) and the location consent sheet (its "When:" line, then declined — nothing granted); (3) NEW chrome spec: the header's computed box-shadow is a single inset shadow (no drop shadow — v2-13-2's scoped override) while the docked tab bar's keeps inset + float (comma-separated two shadows after stripping parenthesized colors), plus the trip-header 2-column grid locked by geometry (Active badge top-aligned beside the name in its own column, the "Mar 1 – 8, 2026 · 5 members · PHP" meta line, the owner Edit trip / Archive / Delete row) — verified to FAIL with the scoped override removed and PASS with it; (4) the expense-detail spec gained the Edit/Delete height-parity lock (matched outline pills, equal heights, ≥ 32 px). `scripts/verify-v213-2.mjs` — section B rewritten for the v2-13-7 world: the footer-clearance measurements (which crashed on the removed `footer p:last-of-type`) became footer-absence checks (footer count 0 on a short filtered page and scrolled to the very bottom); the frosted-glass red-stripe test unchanged. Docs synced: `docs/MERGE-CHECKLIST.md` — baselines moved to the v2-13-9 numbers (mocked Playwright 55 + 10 env-gated; vitest/budget unchanged), the newly-automated Phase 4/5 items flagged as spec-locked, the production-build script evidence noted in Phase 3; `docs/MERGE-REVIEW-v2-13.md` — dated v2-13-9 addendum (code re-review clean, the time bomb, the three locks, the stale tool, the full battery) + R7 marked automated + verdict updated. No other page, component, behavior, testid or aria-label changes** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 212 · build green · budget 172.6/300 KB (±0.0 KB) · mocked Playwright 55 passed + 10 env-gated (+2 specs, +1 extended, full suite green twice in a row after the time-bomb fix) · verify-v213-2.mjs 4/4 + visual-v213-2.mjs 35/35 against the production build · diff vs the v2-13-8 zip = the e2e spec + the verify script + the two docs + this doc · tree byte-verified against the v2-13-8 zip before the work (no recycle)** |
| **v2.13-10 — the owner's manual-test findings fixed: the realtime httpSend deprecation and the expenses Transition warning, plus the console-clean lock (2026-11-25, owner-reported)** | **Two fixes, one new spec, one baseline sync: `app/composables/useLiveLocation.ts` — both broadcast send() sites (broadcastStopped at :184, the onFix position stream at :236) now route through broadcastEvent(): websocket push only while `channel.state === 'joined'`; otherwise an explicit `channel.httpSend(event, payload)` REST broadcast — realtime-js 2.119 deprecated send()'s implicit REST fallback (same delivery, minus the warning); rejections swallowed per NFR-REL-02. `app/pages/trips/[id]/expenses/[expenseId].vue` — the bare `<NuxtPage />` template root (a component root Vue cannot animate inside the trip wrapper's page `<Transition>`; reproduced: the warning fired on every detail↔edit swap in a mocked Playwright probe) wrapped in a single inert `<div>`, the same pattern as trips/[id].vue, with the load-bearing comment. `tests/e2e/pages.spec.ts` — NEW regression spec: client-side navigation across the whole expenses flow (list → detail → edit → back → detail → list → new → list) captures the console and asserts ZERO `[Vue warn]` (and no pageerror) on the dev server — the regression net for the non-element-root fix. `docs/MERGE-CHECKLIST.md` — Phase 1 Playwright baseline 55→56 with the v2-13-10 note. No other page, component, behavior, testid or aria-label changes** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 212 passed/52 skipped · build green · budget 172.6/300 KB (±0.0 KB) · mocked Playwright 56 passed + 10 env-gated · tree restored from zip-archive/pasyal-v2-13-9.zip after a sandbox recycle (byte-verified before the work; Playwright browser cache reinstalled) · diff vs the v2-13-9 zip = useLiveLocation.ts + [expenseId].vue + pages.spec.ts + MERGE-CHECKLIST.md + this doc** |
| **v2-14-1 — Balances: payment purpose + who-owes-whom (2026-12-04, owner-reported)** | **Three real-usage confusions fixed: settlements gain optional `expense_id` + `note` (migration `20261204000000_v2141_settlement_purpose.sql`, pure metadata — the §6.4 formula, RLS and M2 hardening untouched; the validation trigger gains the same-trip expense guard, the activity log appends the purpose, a partial index covers per-expense lookups); `app/lib/settleup.ts` gains the pairwise who-owes-whom engine (per-expense transportation allocation with the §6.5 greedy matcher, self-diagonal dropped; paid − owed reconstructed EXACTLY, property-proven 2×500); the Balances UI passes — gross "owes X · gets back Y" subtitles, a drill-down leading with a plain-language direction statement over Who-owes/Who-is-owed sections with per-expense breakdowns and Record buttons, a "What's it for?" + note record dialog with a total-owed caption, purpose labels in history/drill/activity, and "Pay your share" on the expense detail page → `/balances?expense=<id>` prefill. v2.11's offline contract carried through unchanged** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 224 passed/52 skipped (212 + 12 new) · build green · budget 172.6/300 KB (±0.0) · mocked Playwright 59 passed + 10 env-gated (3 new specs) · tree restored from zip-archive/pasyal-v2-13-10.zip and byte-verified before the work · owner must `supabase db push` the new migration** |
| **v2-14-2 — Balances follow-up: the 400 fix + record-per-expense + readable drill-down (2026-12-04, owner-reported)** | **Exactly the owner's three items: (1) the "Could not find the 'expense_id' column … schema cache" POST 400 — the v2-14-1 insert always sent `expense_id: null`/`note: null`, which PostgREST rejects on any database without the v2-14-1 columns (the owner's hosted project hasn't applied the migration, so EVERY payment failed); the insert now sends the purpose columns only when set (plain payments record on any schema) and a still-failing purpose-linked insert shows the actual fix (apply the migration / `supabase db push`) instead of the raw PGRST204; (2) a "Record payment" button on each expenses-list row the signed-in member has not yet paid — sibling of the row link (no invalid nesting), handing off to the v2-14-1 `/balances?expense=<id>` prefill, visibility from the new pure `expenseOutstandingForMember` (per-expense allocation minus payments recorded against that exact expense, clamped at zero), the trip's settlements loaded + snapshotted (new `settlements` snapshot kind) with realtime so buttons appear/disappear live; (3) the drill-down modal's per-expense breakdowns render one expense per line (title left, amount right) instead of one joined overflowing line. No migration, no RLS, no other route touched** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 228 passed/52 skipped (224 + 4 new engine tests) · build green · budget 172.6/300 KB (±0.0) · mocked Playwright 60 passed + 10 env-gated (1 new spec + the two drill-down assertions updated to the per-line markup) · diff vs the v2-14-1 zip = balances.vue + expenses/index.vue + settleup.ts + offline.ts + the three spec files + this doc · owner action open: `supabase db push` so purpose-linked payments stop refusing** |
| **v2-14-3 — Balances: one recording surface, whole-pair attribution, payer-or-owner recording (2026-12-05, owner-reported)** | **The owner's three findings traced to one root cause: payments recorded without an expense link (the Settle-up card's and the modal buttons' default) reduced the pairwise totals but were invisible to every per-expense view, so the modal's row total (₱100) disagreed with its expense list (3 × ₱100), paid expenses stayed listed, and re-paying them double-counted. Fixed: (1) the Settle-up card is REMOVED (owner's proposal) — recording = the Net-balances modal rows + the expenses list per-expense buttons + one generic "Record a payment" entry on the always-rendered Payments card (FR-SET-03 entry preserved; §6.5 list and FR-SET-07 share no longer render — owner-directed spec deviations, engine functions stay exported and unit-pinned); (2) whole-pair attribution in `expenseDebtOptions` (linked payments first, then the pair's general payments in display order; options always sum to the pair's remaining pairwise debt; fully-covered expenses drop out) and `expenseOutstandingMap` replacing `expenseOutstandingForMember` for the expenses list, so the per-row buttons retire under general payments too; (3) payer-or-owner recording — the record dialog's From picker is locked to the signed-in member for non-owners, modal Record buttons appear only where the viewer is the payer or the owner (recipient stays confirm-only, FR-SET-04); DB insert policy deliberately unchanged (no new migration). No migration, no RLS, no other route touched** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 231 passed/52 skipped (228 + 3 net new engine tests) · build green · budget 172.6/300 KB (±0.0) · mocked Playwright 62 passed + 10 env-gated (60 + 2 new specs: the attribution scenario and the non-owner gating; e2e-02's env-gated settle-up block drills the modal now) · tree restored from download/pasyal-v2-14-2.zip (sandbox recycle) and diff-verified before the work · diff vs the v2-14-2 zip = balances.vue + expenses/index.vue + settleup.ts + settleup.spec.ts + pages.spec.ts + e2e-02.spec.ts + scripts/visual-v2143.mjs + this doc · owner action open from v2-14-1: `supabase db push`** |
| **v2-14-4 — Balances: the payment purpose is required + a multi-select with auto-total (2026-12-05, owner-reported)** | **The owner's ask: make "What's it for?" required because a general settle-up left the other expenses listed as unsettled, and turn it into a multi-select dropdown that totals into the Amount field; the Note placeholder becomes "Reference Transaction". Delivered: the single-select (and its "General settle-up" option) is replaced by a checkbox-dropdown of every expense still owed between From → To (Select all / Clear; live trigger summary), the Amount auto-totals the selection and turns read-only, and submitting empty while something is outstanding is refused with the owner's rationale in the copy. The insert writes ONE row per selected expense (single expense_id column = several rows), each with its exact link and amount — settled expenses leave every list immediately. Refinement: a pair with NOTHING outstanding still records a general payment (FR-SET-03 entry); pair-row Record buttons preselect the pair; the "Pay your share" prefill selects its single expense. Note: per-expense PARTIAL amounts are no longer reachable from this dialog — a partial payment is a subset selection (a deliberate follow-up if wanted). Engine/DB untouched — no migration, no RLS** | ✅ **Delivered** | **lint 0 · typecheck 0 · vitest 231 passed/52 skipped (unchanged) · build green · budget 172.6/300 KB (±0.0) · mocked Playwright 63 passed + 10 env-gated (62 + 1 new: the two-expenses-one-pair multi-select scenario; the v2-14-1/v2-14-2 regression tests re-homed: purpose-picking via the dropdown, the no-purpose insert via a genuinely no-debt pair Ella→Ben; the settlements mock accepts array bodies and hands out unique ids) · diff vs the v2-14-3 zip = balances.vue + pages.spec.ts + scripts/visual-v2144.mjs (new) + a one-line lint fix in scripts/visual-v2143.mjs + this doc · owner action open from v2-14-1: `supabase db push`** |
| M7 Demo and pilot readiness | Seed data, demo script, privacy pages, pilots | ⬜ Not started | SC-01 |

---

## Current state — v2-14-17 (Public Trips — publish, discover, follow: the Revision-3 plan implemented, 2026-12-09)

The owner's brief (on top of the delivered v2-14-16 baseline): "Base on
pasyal-v2-14-16. Implement the 'Public-Trips-Implementation-Plan-
Revision-3'. remember to focus only on what task i gave you. update the
project state after. name the latest zip file with pasyal-v2-14-17.zip"
— the plan document itself lives at
`download/Public-Trips-Implementation-Plan-Revision-3.md` (Rev 3,
scenario-reviewed; the locked defaults D-PT-01…10 applied as written,
naming overridden by the owner to v2-14-17).

### What shipped (the plan §7 delivery order)

1. **Migration `20261209000000_v21417_public_trips.sql`** — trips gains
   8 public-settings columns (is_public, join mode open/approval,
   joiner role follower/editor, capacity 1–10000, four section toggles —
   all OFF by default); `trip_members.via_public` (editor joiners become
   real members so the money path and location channels keep working
   with zero policy changes); `trip_followers` (the 15th public table —
   followers + the approval queue, RPC-only writes, realtime
   publication); the RLS helper `is_trip_follower` (the is_trip_member
   pattern — pending never counts) and the **wall helper
   `trip_public_section_visible`** (SECURITY DEFINER: a plain `select
   from trips` inside a policy is itself RLS-filtered for the caller —
   the wall would silently fail for non-members; every section policy
   calls the helper instead: status='active' AND (public OR joined
   follower) AND the toggle); the capacity trigger with a trips-row
   lock (last-slot races impossible); `trips_unpublish_cleanup` (pending
   requests dropped, follower access survives); `member_balances`
   guard widened for followers (D-PT-01); `profiles_select` extended so
   the owner reads follower display names for the queue.
2. **`invite_code` hardening (plan §3.1)** — column-level revoke +
   `get_trip_invite_code` owner-only RPC: the follower self-upgrade
   bypass is closed for good. Side effect by design: **star-selects on
   trips now fail with 42501 for every authenticated user** — the app
   reads through the new `TRIP_COLUMNS` explicit list
   (`app/lib/trips.ts`, the §3.1 audit: useTripData + snapshots +
   every env-gated test file now selects explicit columns / the RPC;
   admin clients keep the service_role path).
3. **12 SECURITY DEFINER RPCs** — `explore_trips` (search by name,
   newest/most-joined, page size capped, my_state), `get_public_trip`
   (the curated visitor header + settings + counts + the member
   directory — D-PT-10: readable names with Members OFF), join /
   request / cancel / approve / decline / leave / remove /
   promote / demote (all the plan's guards: not-ended, not-owner,
   not-member, pending-blocks-join, capacity under row lock, 20-cap
   for editor paths, demote only for via_public members).
4. **App** — `/explore` page (cards with the join-state machine, search,
   sort, Load more, offline snapshot + refusal toasts), the Explore nav
   entry (desktop + mobile sheet), the "Discover public trips" strip on
   `/trips` (top 5 by Most joined + See all); the visitor trip view
   (header from `get_public_trip`, tabs ONLY for owner-exposed sections
   — all OFF → header + Join button only — the read-only render mode
   hides every write affordance in all five tabs, §4.1); the publish
   panel in the Edit-trip dialog (switch + settings + first-publish
   confirmation + unpublish); `useTripData` gains the viewer/publicTrip/
   directory state (member names for followers); the Members tab gains
   the Followers card (pending queue with Approve/Decline, joined list
   with Remove/Promote, live via the trip_followers realtime,
   D-PT-03), the via-Explore badge + Demote for editor-joiners, and
   the invite card becomes the owner's private channel (code via RPC);
   the pending-count badge on the tab bar.
5. **Tests** — pgTAP +60 assertions in `supabase/tests/rls.sql` (plan:
   282 → 284): the full wall matrix, capacity (incl. two-cap
   interaction), the queue lifecycle, promote/demote boundaries,
   unpublish/archive revocations, the invite-code column-revoke
   regression, ended-trip guards, the unverified-email guard, the
   D24 grant counts (15th table); vitest +22 (join-state machine, tab
   gating, capacity validation, typed error surfaces, merge dedupe);
   mocked Playwright +6 (`tests/e2e/explore.spec.ts`: list/cards/search,
   join→leave, offline refusal via context.setOffline, the
   all-toggles-OFF visitor page, the wall with write affordances
   absent, the /trips strip); hosted RLS integration +8 in
   `tests/rls/rls.spec.ts` (env-gated).

### Verification (all gates re-run on the final tree)

* lint 0 · typecheck 0 · vitest **292 passed / 60 skipped** (270 + 22
  new units; the hosted RLS +8 ride the skipped set) · build green ·
  budget **173.7/300 KB** (+0.1 — the Explore page is route-split) ·
  mocked Playwright **77 passed + 10 env-gated** (71 + 6 new).
* **pgTAP — the sandbox embedded-Postgres harness re-created and run
  (previous runs' harness was sandbox-only and recycled): 284/284
  assertions green** (`scripts/pg-verify/run.mjs` pattern: embedded
  PG 17 + Supabase platform stubs — auth.users/uid(), realtime.messages/
  topic() with RLS on, the API roles, the supabase_realtime publication
  — a pgTAP shim, all 12 migrations in order, then rls.sql). The
  harness caught two real bugs before they could ship: the wall
  clauses' silent RLS-filter (fixed via the SECURITY DEFINER helper)
  and a plpgsql variable-collision (`where t.id` resolving to the
  record variable — the house pattern aliases the table; fixed in all
  nine affected RPCs).
* The tree was restored from `download/pasyal-v2-14-16.zip` and
  diff-verified to zero drift before the work.

### Open owner actions

1. **`supabase db push` now carries TWO migrations**: the v2-14-14
   trip_notes trigger AND the v2-14-17 public-trips migration (the
   later stacks on the former — push both in one sitting, then
   re-verify the hosted RLS suites: `npm run test:rls`).
2. After the push: the app-side join/queue flows work against the real
   project; the mocked e2e already covers them deterministically.

---

## Previous state — v2-14-16 (Offline mode keeps you signed in — the sleep-then-offline report closed at the source, 2026-12-08)

The owner's brief (on top of the delivered v2-14-15 baseline): "Base on
pasyal-v2-14-15, I want to improve some functionality, base on my actual
usage. Offline Mode: 1. Check the offline mode, scenario: yesterday i
used it online and login after sleeping, i tried to use it today offline,
but i cannot see my trips and other information and specially i am logged
out, i only see create and sign in so i cannot use the app any further.
but when turned on the data internet, it will refresh as logged in and i
now see my trips. remember to focus only on what task i gave you. update
the project state after. name the latest zip file with
pasyal-v2-14-16.zip"

### The root cause (read out of the installed supabase-js 2.119 source)

The session is NOT lost offline — it stays intact in localStorage under
`sb-<ref>-auth-token` (a retryable refresh failure never removes it).
What breaks is *surfacing* it: once the 1-hour access token has expired
and the refresh call fails (offline it always fails), auth-js's
`__loadSession()` returns `session: null` — its stored-token fallback
only credits a token still inside its real expiry — so
`supabase.auth.getSession()` AND the `INITIAL_SESSION` auth event both
report "no session". The old plugin set `user.value = null` on both
paths → the signed-out header ("Sign in" / "Sign up"), the auth
middleware redirecting every protected route → the owner's "i only see
create and sign in so i cannot use the app any further". Turning data
back on auto-refreshed the still-stored session (TOKEN_REFRESHED) →
"it will refresh as logged in and i now see my trips" — the exact
recovery the report describes. A second cost of the same code path: the
old boot `await supabase.auth.getSession()` offline runs a ~30-second
refresh-retry marathon (bounded by the auto-refresh tick) before the
app renders at all.

### The fix (app-level, three pieces — the auth library is untouched)

1. **`app/plugins/supabase.ts` (client)** — while offline the plugin
   never asks the auth client for the session; the user is restored
   straight from the persisted session JSON (no network, no refresh
   attempt, instant boot). The lie-fi case (the browser claims online
   but the network is dead: `getSession()` returns a transport error)
   takes the same restore through the existing `isNetworkError`
   classifier. Online boots keep the exact previous behavior.
2. **The `onAuthStateChange` guard** — events that carry a live session
   (SIGNED_IN, TOKEN_REFRESHED, USER_UPDATED, the online
   INITIAL_SESSION) always win over the restore. Events that carry a
   null session (the offline `INITIAL_SESSION` after a failed refresh,
   `SIGNED_OUT`) keep the user ONLY while the session slot still holds
   a structurally valid session — every genuine sign-out path empties
   the slot BEFORE notifying (verified in the auth-js source:
   `_removeSession` runs before the event), so real sign-outs and dead
   refresh tokens still land as `user = null`, and no signed-out
   device can be fabricated a user.
3. **New pure helpers in `app/lib/offline.ts`** (framework-independent,
   unit-tested like the rest of the file):
   `authStorageKey(supabaseUrl)` mirrors supabase-js's own
   `sb-<ref>-auth-token` key derivation (first hostname segment of the
   Supabase URL) so the app reads exactly the slot the auth client
   writes; `readStoredAuthUser(storage, supabaseUrl)` validates the
   payload structurally (token pair + `user.id`; the split
   `<key>-user` slot is read as the fallback for split-storage
   installations) and returns null for corrupt, partial, foreign or
   empty storage.

Why this is safe: an offline session never needs a live access token —
offline reads come from the FR-PWA-03 snapshots, offline writes through
the FR-PWA-04 queue, and the user id is what drives the v2.11 offline
trips reconstruction and the display name. The moment the connection
returns, the auth client's own auto-refresh ticker delivers the live
session (TOKEN_REFRESHED → the guard applies it). The
`offline-mode-state.md` audit's §1 line "a signed-in user stays signed
in offline" is now actually true for the overnight-expiry case; §9's
open recommendation list is unchanged otherwise (the auth-pages offline
copy suggestion predates this and stays open).

### Verification

* **Unit (vitest, +11 → 270 passed / 52 skipped)**: the
  `authStorageKey` derivation (real URL, first-segment rule, malformed
  URL fallback) and the `readStoredAuthUser` matrix — the embedded user
  restored whatever the token expiry (the owner's overnight case), the
  split `-user` slot fallback, empty storage (a genuine signed-out
  device → null), corrupt JSON, a payload without a refresh token, a
  user without an id, and another project's key never read.
* **`scripts/verify-offline-auth-v21416.mjs`** — the owner's exact
  timeline against the REAL production build (`.output`) and the REAL
  service worker, 16/16 objective checks: yesterday online
  (route-mocked Supabase, snapshot + navigation cache warm) → the
  night ages the stored token to one hour expired → today offline:
  `/trips` reload stays signed in (Sign out visible, no Sign-in link),
  the trip row + stale banner render from the snapshot, boot 148 ms
  (no marathon); a fresh offline open of the precached landing: signed
  in, 260 ms; "data internet" back on: still signed in, live list, no
  stale banner; control — a genuinely signed-out device offline: Sign
  in shows, no fabricated user; the origin server SIGKILLed + offline:
  the SW shell still serves a signed-in header.
* **Gates re-run on the final tree**: lint 0 · typecheck 0 · vitest 270
  passed / 52 skipped · build green · budget 173.6/300 KB (+0.2) ·
  mocked Playwright 71 passed + 10 env-gated (the suites boot online
  and only then go offline, so the offline-boot path is covered by the
  dedicated script instead; the sandbox recycle again wiped the
  Playwright browser cache — chromium reinstalled first).

The tree was restored from `download/pasyal-v2-14-15.zip` and
diff-verified to zero drift before the work. Diff vs the v2-14-15 zip =
`app/plugins/supabase.ts` + `app/lib/offline.ts` +
`tests/unit/offline.spec.ts` + `scripts/verify-offline-auth-v21416.mjs`
(new) + `project-state.md` + `offline-mode-state.md`.

No migration, no DB change — the v2-14-14 `supabase db push` (the
trip_notes trigger) is still the one open owner action.

---

## Current state — v2-14-15 (The owner's new app icon everywhere it lives — turtle/compass mark: PWA set, SVG favicon, header logo, OG card, 2026-12-07)

The owner's brief (on top of the delivered v2-14-14 baseline): "Base on
pasyal-v2-14-14, I want to improve some UI/UX and functionality, base on my
actual usage. Icon: I want to Improve all the Icon in the Project. I Upload
the new icon in svg so you can customized the size and modify if needed.
remember to focus only on what task i gave you. update the project state
after. name the latest zip file with pasyal-v2-14-15.zip"

Every icon surface now carries the owner's uploaded master — the white
turtle-with-compass mark at 45° on the emerald-teal gradient tile — and
nothing else changed:

1. **The master is served**: `public/icons/icon.svg` (the uploaded SVG
   verbatim). The head links it as the favicon AFTER the 64px PNG
   (`{ rel: 'icon', type: 'image/svg+xml', href: '/icons/icon.svg' }`) —
   Chromium/Firefox draw the mark crisp at every tab and dock size, and
   Safari, which has no SVG favicon support, falls back to the PNG (the
   order matters: Chromium keeps the LAST rel=icon). The service worker
   precaches it (globPatterns already covered svg) — verified on a prod
   build, as is dev's silence (the manifest link stays prod-only).
2. **The PNG set is regenerated from the master** (cairosvg in the
   sandbox, `~/scripts/make-icons-v21415.py` — one-shot, the PNGs are
   the deliverable): icon-64 / icon-192 / icon-512 keep the rounded tile
   exactly as drawn (rx 118 — transparent corners); maskable-512 and the
   180px apple-touch-icon drop the rx per the master's own comment
   ("Remove rx=118 for full-bleed Android maskable export") — full-bleed,
   opaque corners, the mark well inside the 80% safe zone. Objective
   pixel checks on every file: corner alpha as expected, gradient + white
   mark present at each size. The manifest entries themselves are
   untouched (same 192/512/maskable paths), as is theme_color #047857 —
   the app accent, which the icon's emerald-teal family shares.
3. **The header logo** (`app/app.vue`) — the old location-pin glyph is
   replaced by the turtle/compass glyph built from the master's own
   paths, wrapped into a 24-unit viewBox (512 → 24, optical 1.25× + a
   compensating translate so the mark's center sits at the box center
   exactly as the master places it; shell-ring stroke 34 so the mark
   carries the old pin's visual weight; 7 paths). The tile is unchanged:
   `bg-primary` rounded-lg — the app's ONE accent — so the in-app mark
   reads as a small cut of the home-screen icon; light scheme renders
   near-white on emerald-700, dark renders emerald-950 on emerald-600,
   exactly the `--primary`/`--primary-foreground` pair every primary
   chip in the app (including the old pin) already used. One real defect
   was caught by the 8× review loop and fixed before shipping: the
   optical scale had been applied about the viewBox ORIGIN, pushing the
   mark's center 3 units down-right and a flipper tip to 0.6 units from
   the box edge; the compensating translate (`translate(-2.88 -3.06)`)
   re-centers it — the rendered mark now sits +0.23% off the tile center,
   pixel-measured.
4. **The OG card is regenerated** (`scripts/generate-og-card.py` re-run —
   its brief says regenerate when the brand mark changes): same water
   background and copy, the new icon-512 now the brand mark; the script's
   icon-description comment updated to match.
5. **README** tree line for `public/icons/` now lists the svg master.

Gates re-run on the final tree: lint 0 · typecheck 0 · vitest 259
passed / 52 skipped (unchanged — no logic touched) · build green ·
budget 173.4/300 KB (+0.4 — the header glyph's cost) · mocked Playwright
71 passed + 10 env-gated (Playwright's browser cache had been wiped by
the sandbox recycle — reinstalled `npx playwright install chromium`
before the run). Visual pass: `scripts/visual-v21415.mjs` — production
server, light + dark, desktop + phone headers plus an 8× logo zoom —
11/11 objective checks (tile 28×28 · tile bg the oklch emerald-700
accent · 7 mark paths · rendered-mark centering from the live path rects
· glyph at 20px · icon link order PNG → SVG → apple-touch ·
`/icons/icon.svg` 200 `image/svg+xml` · manifest icons · SW precache),
VLM sign-off in both schemes on the header shots, the zoom pair, the
icon review sheet (master/maskable/apple/favicon/glyph strokes) and the
OG card.

The tree had drifted stale again (the sandbox had recycled to the
v2.3-era tree — 95 files off); restored from
`download/pasyal-v2-14-14.zip` and file-diff verified to ZERO before
the work. Diff vs the v2-14-14 zip = `app/app.vue` + `nuxt.config.ts`
(one link) + `README.md` (one tree line) + `scripts/generate-og-card.py`
(comment) + `scripts/visual-v21415.mjs` (new) + `public/icons/` (5 PNGs
regenerated, icon.svg new) + `public/images/og-card.png` (regenerated) +
this doc.

No migration, no DB change — no new owner action (the v2-14-14
`supabase db push` for the trip_notes trigger is still the open one).

Deliverable: `download/pasyal-v2-14-15.zip`.

---

## Previous state — v2-14-14 (Members tab: the Notes card's phone-screen pass — creator names, one-line footers, the ellipses popover, the app's accent, 2026-12-06)

The owner's brief (on top of the delivered v2-14-12 baseline), from real
usage on the phone: "Base on pasyal-v2-14-12, I want to improve some
UI/UX and functionality, base on my actual usage. Member Page: Mobile
Screen: 1. Hide the text 'Ctrl + Enter'. 2. Use the name of the Note
Creator Instead of 'Former Member'. 3. Use Ellipses icon for Edit and
Delete, and make it Popover menu for Edit and Delete. 4. Make the Name,
Time, Copy, Ellipses in one line row only. 5. Truncate the Name and Time
if needed. 6. make the color accent same with the app for consistency.
remember to focus only on what task i gave you. update the project state
after. name the latest zip file with pasyal-v2-14-14.zip" — with the
two phone screenshots: the current v2-14-12 state (the "Ctrl + Enter"
hint visible, "Former member" footers, Copy/Edit/Delete stacked) and
the target design (no hint, one-line footers with a truncated
"Dec 6, …" time, Copy inline + an ellipses overflow button, the
signed-in author's avatar in the app's mint/emerald tint and the
departed one gray).

**The six asks** (one component + one page + one composable + one lib +
one migration — nothing else):

- **`app/components/member/TripNoteRow.vue`** — the footer becomes ONE
  line that never wraps: `avatar · Name · time` on the left (`min-w-0
  flex-1`, the meta `truncate`s with an ellipsis when the row runs out
  of room — a long author or a medium date past a day both collapse
  cleanly), Copy kept inline (the reference mock keeps its icon + label),
  and below sm an **ellipses button** (a plain `size-7` round ghost —
  no Button size-variant padding to fight, same pill/focus language)
  opening a **popover menu** with "Edit note" (pencil) and "Delete
  note" (trash, destructive red): a transparent backdrop at `z-[60]`
  (ABOVE the app chrome's z-40 tab bar / z-50 header, so a tap on
  chrome closes the menu instead of acting) catches outside clicks,
  Esc closes through the wrapper's keydown, both items hand the same
  `startEdit`/`requestDelete` contracts to the parent, and the menu
  closes when picked. At sm+ the plain text Edit/Delete buttons stay
  (`hidden sm:inline-flex` — twMerge keeps `hidden` winning over the
  base `inline-flex`). Archived trips hide the ellipses with them
  (BR-03; Copy stays). The **avatar accent is the app's ONE accent
  now**: `bg-primary/15 text-primary` (the emerald token, correct in
  both schemes — computed colors verified) for a known author, the
  muted chip for the departed fallback — the v2-14-12 eight-color
  per-author hash is gone (see `app/lib/notes.ts` below).
- **`app/pages/trips/[id]/index.vue`** — the compose card's "Ctrl +
  Enter" hint is `hidden … sm:inline`: a phone has no keyboard, so the
  hint was noise there; sm+ keeps it (and the shortcut itself still
  works everywhere — it was real since v2-14-12).
- **`app/composables/useTripNotes.ts`** — `addNote` now sends
  `created_by` with the signed-in member's id (belt and braces: the
  trigger below is the authority, but the request is honest on its
  own and the footer is correct even before the migration is applied).
- **`supabase/migrations/20261206140000_v21414_trip_notes_created_by.sql`
  (NEW)** — `trip_notes_set_created_by()`: a BEFORE INSERT trigger
  stamping `created_by := auth.uid()` (guarded like the itinerary's
  updated_by — no JWT → untouched for the service path). This is the
  REAL fix for "Former member": nothing ever recorded the author, so
  every real note's profiles embed came back empty and the footer fell
  back. Idempotent (drop-if-exists + create), explicit comment, applied
  with `supabase db push` per SPEC §1.5.
- **`app/lib/notes.ts`** — `noteAvatarClass` and its eight-class
  palette removed (the avatar speaks the app accent now — a component
  token, nothing pure to test); `initialsOf` and `formatNoteWhen`
  unchanged and still unit-tested.

Tests and verification:

- `tests/unit/notes.spec.ts` — the palette describe (4 cases) removed
  with the helper; the initials/when/order/validation coverage stands.
  Vitest **259 passed** / 52 skipped (263 before; −4 removed tests).
- `supabase/tests/rls.sql` — +8 pgTAP assertions (plan 215 → 223) on a
  fresh trip: an insert with NO author is stamped from the JWT; a
  spoofed `created_by` is OVERWRITTEN (authorship can't be forged); a
  no-JWT insert keeps NULL (service path). The same run exposed three
  STALE grant-count assertions that predate this round (trip_notes
  has been the 14th public table since v2-14-10, but nobody re-ran
  the suite): SELECT 13→14, INSERT/DELETE/UPDATE 12→13, service_role
  13→14 — corrected. Sandbox embedded-Postgres harness:
  **223/223 passed** (`scripts/pg-verify/run.mjs`, sandbox-only).
- `tests/e2e/pages.spec.ts` — NEW phone-viewport describe
  (`test.use({ viewport: 390×844 })`): the hint is hidden, the desktop
  Edit/Delete buttons are hidden, the meta line never wraps (footer
  heights ≤ 24 px) and a long author truncates (`scrollWidth >
  clientWidth`), the ellipses popover opens with both menuitems, edit
  AND delete ride it end-to-end, and a note created on the phone
  POSTs WITH `created_by` — the root cause stays closed. Mocked
  Playwright: **71 passed** + 10 env-gated (70 before).
- Full gates on the final tree: lint 0 · typecheck 0 (vue-tsc) ·
  build green · bundle **173.0/300 KB** (±0.0) · vitest 259/52.
- `scripts/visual-v21414.mjs` (new, port 4175) — light + dark 390 × 844
  phone shots seeded from the owner's trip (Ana's pinned Test note,
  Maria S.'s powerbank note, a long-named author, a LEGACY departed row
  — the pre-fix shape every note used to have — and Ana's second Test
  note) + objective checks in-page: the hint's computed `display:none`,
  every footer 20 px tall (one line), truncating flags where expected,
  computed avatar colors (light: primary @ 15% + emerald-700 text,
  dark: emerald-500 @ 15% + emerald-500 text; the departed row muted
  gray in both), the ellipses visible + the desktop buttons hidden, and
  the popover opens and backdrop-closes. VLM review of the shots in
  both schemes: one-line footers with emerald-tinted avatars and the
  gray departed chip, amber Important cards kept, the long name
  ellipsized, the popover styled and right-aligned with red Delete —
  sign-off in light, dark and the popover capture.

Deliverable: `download/pasyal-v2-14-14.zip`.

Migration: YES — `20261206140000_v21414_trip_notes_created_by.sql`.
Owner action: run `supabase db push` (or paste the file into the SQL
editor — it is re-run-safe). Notes written BEFORE this fix keep the
"Former member" label — their author was never recorded and cannot be
recovered; every note written from this build on carries its creator.

## Previous state — v2-14-12 (Members tab: the Notes card's reference-design restyle, 2026-12-06)

The owner's brief (on top of the delivered v2-14-11 baseline), from real
usage: "Base on pasyal-v2-14-11, I want to improve some UI/UX and
functionality, base on my actual usage. Member Page: 1. In Notes Card, I
want to improve the UI/UX. I will upload the reference design. remember
to focus only on what task i gave you. update the project state after.
name the latest zip file with pasyal-v2-14-12.zip" — with two reference
screenshots (a compose card — textarea over its own action row: star
"Pin as important" pill, "Ctrl + Enter" hint, "Add note" — and per-note
cards under "Important ★ 2" / "Other notes 3" headers, each with an
avatar-initials · author · timestamp footer and Copy / Edit / Delete
actions, important ones amber-tinted).

**The restyle** (one page, one component, one lib — nothing else):

- **`app/pages/trips/[id]/index.vue`** — the compose area becomes ONE
  field-well card (the reference design): the textarea sits borderless
  over its own action row (hairline divider) — the reference's
  example placeholder ("e.g. Airbnb lockbox is 4825, bring powerbank &
  raincoat..."), a "Pin as important" star pill on the left (outline
  neutral, amber-tinted when active; the checkbox itself is a
  transparent full-pill overlay so the whole pill toggles, keyboard
  focus rides the input and lights the pill via `has-[:focus-visible]`),
  and "Ctrl + Enter" + "Add note" on the right — the shortcut is now
  REAL: Ctrl/⌘+Enter on the textarea submits (and the e2e drives
  validation AND creation through it). "Add note" is the card's one
  emerald action (the style guide's one-per-view rule). Sections grow
  reference headers — "Important" keeps its amber star, both it and the
  new "Other notes" carry a count badge (`tabular-nums` pill) — and the
  card description is the reference's one-sentence copy. Every grid on
  the card stays `grid-cols-1` (the v2-14-9 lesson).
- **`app/components/member/TripNoteRow.vue`** — each note is its own
  card (rounded-xl, the app's in-card well material), no longer a
  divided-inset list row: important notes read as **amber cards**
  (`bg-amber-50/85` + amber border, amber hairline above the footer,
  dark: `amber-950/40`), regular ones stay neutral. The pin star moves
  top-right of the body (filled amber when pinned, quiet outline when
  not — same aria-pressed/name contract, so the v2-14-10 star tests
  pass untouched). The footer line is the reference's: **avatar
  initials** (size-5 rounded-md, a stable per-author tint —
  `noteAvatarClass`, white initials) · author (`You` when the signed-in
  member wrote it, else the name, else "Former member") · **the new
  relative stamp** (`formatNoteWhen`: "Just now" / "Xm ago" / "Xh ago",
  medium date past a day) · "edited" when touched — then **Copy** (new:
  clipboard write, the button flashes "Copied!" with `aria-live`;
  silent no-op if the clipboard is blocked — the text stays selectable),
  Edit and Delete (hidden on archived trips, BR-03; Copy stays: it
  mutates nothing). Edit mode is unchanged (the shared Textarea editor
  inside the card).
- **`app/lib/notes.ts`** — three pure helpers for the above:
  `initialsOf` ("Maria S." → "MS", "Former member" → "FM", one word →
  its letter), `noteAvatarClass` (stable 8-tint palette hash — the
  class literals live in the file so Tailwind emits them), and
  `formatNoteWhen` (the relative stamps; invalid input → ""), all
  unit-tested.

Tests and verification:

- `tests/unit/notes.spec.ts` — +11 cases: initials, palette stability
  and spread, and the when-formatter's boundaries (minute/hour/day,
  clock skew, invalid). Vitest **263 passed** / 52 skipped (252 before).
- `tests/e2e/pages.spec.ts` — the v2-14-10 notes spec follows the new
  surface: the "by Ana" indicator asserts the **"You"** footer (the
  owner authored the seed), create/validation runs through
  **Ctrl+Enter**, the pin checkbox answers its new "Pin as important"
  label, and two NEW assertions cover Copy end-to-end (clipboard
  permissions granted; the seeded body is read back off the clipboard).
  Mocked Playwright: **70 passed** + 10 env-gated (69 before, all green
  in full re-run).
- Full gates on the final tree: lint 0 · typecheck 0 (vue-tsc) ·
  build green · bundle **173.0/300 KB** (±0.0) · vitest 263/52.
- `scripts/visual-v21412.mjs` (new, port 4175) — light + dark 390 × 844
  shots of the Notes card seeded like the reference (You "Just now"
  long test note, Former member's powerbank note, Maria S.'s host
  contact, an edited meet-up note) + objective geometry: card 358 px,
  note cards 308 px, compose 168 px — all inside the 390 track, headers
  read "Important 2" / "Other notes 3". VLM review of all four shots:
  amber tinting correct in both schemes, avatars/initials (FM · A · MS)
  legible, relative stamps render ("9h ago", "Just now", "7h ago"),
  Copy/Edit/Delete consistent, the active pill "amber with filled star"
  confirmed; the header overlap seen in the captures is the
  element-screenshot artifact under sticky chrome (documented in the
  v2-14-11 pass), not a layout defect.

Deliverable: `download/pasyal-v2-14-12.zip`.

No migration, no environment change, no new dependency. Owner action:
none for this delivery (the `supabase db push` from v2-14-1 stays
open).

## Previous state — v2-14-11 (Expenses: the Pay chip + the matched-height detail pills, 2026-12-06)

The owner's brief (on top of the delivered v2-14-10 baseline), from real
usage: "Base on pasyal-v2-14-10, I want to improve some UI/UX and
functionality, base on my actual usage. Expenses Page: I think the
'Record Payment' button in the list is not Visually Appealing to my eyes,
what is the best solution for this? remove the button because it already
a button inside the expenses details or improve the button to make it
aesthetic UI/UX? 2. the 'Pay your share' button inside the Expenses
Details is not same height with the other button like the edit and
delete. remember to focus only on what task i gave you. update the
project state after. name the latest zip file with pasyal-v2-14-11.zip"

**The decision on question 1 — improve, not remove.** The per-row entry
was the owner's own v2-14-2 request ("create a record button on each
expenses that not yet paid"), and removing it would bury that flow two
navigations deep (detail → Pay your share, or Balances → drill-down →
Record). What read as "not visually appealing" was its WEIGHT: a 141-px
outlined glass pill with 14-px text repeated on every unpaid row — and,
as the measurement below shows, half of it was literally off-screen. So
the button became a compact chip that carries real information instead
of chrome:

- **`app/pages/trips/[id]/expenses/index.vue`** — every row the
  signed-in member still owes a share of grows a soft-tinted
  **"Pay ₱X"** chip (`bg-primary/10 text-primary`, h-7, 11-px
  semibold tabular, a 12-px banknote line icon, the iOS press scale and
  focus ring) on a **trailing line right-aligned under the amount
  column** — money with money — so the v2-13 three-column row keeps its
  FULL width and the middle column gets 177–187 px instead of the
  60–100 px any inline variant (the 141-px v2-14-2 pill included) would
  leave. The chip shows the exact number `expenseOutstandingMap`
  computes for that expense — the same number the record dialog
  prefills — and keeps the identical `/balances?expense=<id>` hand-off
  (one recording flow, two entry points, D53 unchanged), the same
  attribution semantics, the same offline snapshot truth, and the same
  sibling-of-the-link placement (valid interactive nesting). The
  accessible name reads "Record payment for <title> — pay ₱X".
- **The page finally gets the v2-14-9 grid fix** — the real disease
  behind the "not appealing" symptom, measured on the REBUILT v2-14-10
  tree before touching anything: `docScrollW = 473` on a 390-px phone
  (`scripts/probe-v21411.mjs`). The page root was a bare single-column
  grid, so its implicit auto track sized to the rows' max-content and
  the whole page carried a sideways scroll — the record buttons were
  clipped at the fold, the stat card's "+2 more" and "Add expense" sat
  past the fold. Root + every single-column grid in the filter sheet
  now declares `grid-cols-1` (minmax(0,1fr)); after the fix the probe
  reports scrollW == innerW == 390, **zero** off-screen elements,
  titles un-truncated ("Train to Kyoto" fits whole), and the meta line
  wraps cleanly at a space for the longest payer names (the documented
  v2-13 degradation, unchanged).
- **`app/pages/trips/[id]/expenses/[expenseId]/index.vue`** — "Pay
  your share" was the last remaining `as-child` + NuxtLink pill in the
  detail header, and on the owner's real device it rendered a different
  height from the Edit/Delete buttons beside it (the same anchor/button
  asymmetry v2-13-3 diagnosed and fixed for Edit). It is now the same
  plain `Button size="sm" variant="outline"` with
  `@click="navigateTo(...)"` — identical element, variant and size as
  Edit and Delete, so the three pills are 32 px tall by construction in
  any browser.

Tests and verification:

- `tests/e2e/pages.spec.ts` — one assertion edited: the "pay only that
  expense" spec's `getByRole('link', … 'Pay your share')` becomes
  `getByRole('button', …)` (the element is a real button now). The
  v2-14-2 spec is untouched and still passes — it targets
  `a[href*="/balances?expense="]`, which the chip still is.
- Full gates re-run on the final tree: lint 0 · typecheck 0 · vitest
  252 passed/52 skipped · build green · bundle 173.0/300 KB gz · mocked
  Playwright 70 passed + 10 env-gated (re-run in full after the row
  restructure).
- `scripts/visual-v21411.mjs` (new, port 4174) — light + dark 390 × 844
  screenshots of the list and the detail header plus objective geometry
  (chip boxes, pill boxes); `scripts/probe-v21411.mjs` (new) — the
  scrollW/overflow/title measurement harness that caught the 473-px
  blowout. VLM review of the final shots: titles fully readable, chips
  quiet and legible in both schemes, the three detail pills identical
  height/border/padding, nothing clipped.

Deliverable: `download/pasyal-v2-14-11.zip`.

No migration, no environment change, no new dependency. Owner action:
none for this delivery (the `supabase db push` from v2-14-1 stays
open).

## Previous state — v2-14-10 (Members tab: a Notes card — full CRUD + the Important pin list, 2026-12-06)

The owner's brief (on top of the delivered v2-14-9 baseline), from real
usage: "Base on pasyal-v2-14-9, I want to improve some UI/UX and
functionality, base on my actual usage. Member Page: I want to add a
card for 'Notes' for additional Notes CRUD and List for important
notes on trip. remember to focus only on what task i gave you. update
the project state after. name the latest zip file with
pasyal-v2-14-10.zip"

What shipped — one feature, the owner's whole ask:

- **`supabase/migrations/20261206000000_v21410_trip_notes.sql` (new)** —
  the `trip_notes` table: `body` text (1–2000 chars, the same check the
  client validates), `important` boolean, `created_by` → profiles (the
  "by <name>" indicator, the itinerary's FR-ITN-06 language), timestamps.
  Security mirrors the house pattern exactly: member-only RLS (§9.3,
  `is_trip_member` on all four statements), the archived-read-only guard
  (BR-03, `trip_writable_guard_direct`), the realtime publication (guarded
  DO block, M3 pattern), and explicit grants for authenticated +
  service_role with anon revoked (the M6 changelog-45329 rule — new tables
  carry their own GRANTs). Applied by the owner with `supabase db push`.
- **`app/lib/notes.ts` (new)** — the pure helpers: `validateNoteBody`
  (trim-then-measure, messages in the EI-08 voice), `normalizeNoteBody`,
  `orderNotes` (important first; then written order — oldest first; id as
  the stable tie-break so every member sees one list) and `importantNotes`
  (the pin list). No framework imports, unit-tested in
  `tests/unit/notes.spec.ts` (12 tests: limit edges, empty/blank refusal,
  trim semantics, ordering tables, non-mutation).
- **`app/composables/useTripNotes.ts` (new)** — load (with the embedded
  author profile), add, update, delete; error strings return to the card.
  Offline philosophy, scoped like the itinerary screen's documented
  decision: successful loads are snapshotted (FR-PWA-03; a new `notes`
  kind in `app/lib/offline.ts`'s `snapshotKey`) and restored with the
  amber "possibly outdated" banner; WRITES are online-only — offline they
  refuse with the OFFLINE_BLOCKED_MESSAGE instead of failing silently
  (§10.2). FR-PWA-04's write queue still covers only expenses and
  itinerary edits, the documented M5 scope.
- **`app/pages/trips/[id]/index.vue` (the Members tab)** — the new Notes
  card after the Members card: a create form (textarea + the
  "Mark as important" pill checkbox + Add note), the **Important pin
  list** (amber star + hairline amber border, always above everything,
  `data-testid="important-notes-list"`), the regular notes in written
  order, inline edit (one row at a time swaps to the editor), star
  toggle, and delete-with-confirm dialog. The card shows the author +
  date + "edited" per row, the empty state, the stale banner, and archived
  trips keep it read-only (BR-03 — form and row actions hidden, an
  explainer line). Realtime: the page's existing subscription now also
  listens to `trip_notes`, so a note written by one member appears for
  the others without a refresh.
- **`app/components/member/TripNoteRow.vue` (new)** — one note row (read
  mode: pre-wrap body, by-line, star/Edit/Delete; edit mode: the
  editor). Star is an aria-pressed icon button whose accessible name
  flips between "Mark as important" / "Remove from Important".
- **`app/types/database.types.ts`** — the `trip_notes` table types (Row /
  Insert / Update, the created_by FK relationship) + `TripNote` /
  `NoteWithAuthor`.

Grid-blowout hardening the visual pass forced (measured, not guessed —
`scripts/probe-v21410-width.mjs` + the first visual run reported the card
at 879 px inside a 360-px viewport with a long URL body): every
single-column grid on the Members page — the page root, both existing
cards' CardContents, the Notes create form, the Important section and the
row editor — now declares `grid-cols-1` (minmax(0,1fr)), the v2-14-9
lesson applied to this page before the new card could inherit it. The
same pass caught a PRE-EXISTING 320-px overflow: the
"Regenerate link (invalidates the current one)" ghost button's
`whitespace-nowrap` label overflowed its box and pushed the page to
356 px — it now wraps (`whitespace-normal text-left`).

Tests:

- `tests/unit/notes.spec.ts` (new, 12) — validation edges (the 2000
  boundary both sides, trim semantics), ordering tables (pin priority,
  written order, id tie-break), importantNotes filter.
- `tests/e2e/pages.spec.ts` (+1): `the Members tab offers a Notes card
  with create, pin, edit and delete (v2-14-10)` — signs in with a new
  stateful `notesRoute` handler (POST/PATCH/DELETE mutate the in-memory
  list the GET returns): empty-note refusal client-side, create with the
  important pill, the pin lands in the Important list (aria-pressed),
  inline edit rewrites the body, unpin leaves the Important list but
  keeps the card row, pin-back from the regular list, delete-with-confirm
  removes it, the seeded note survives everything.
- `scripts/visual-v21410.mjs` (new, port 4183) + the probe: card and
  editor fully on-screen at 360 AND 320 px, docScrollW == innerW, zero
  off-screen controls; the Important section's amber accent pixel-verified.

Deliverable: `download/pasyal-v2-14-10.zip`.

Owner action: `supabase db push` (still open from v2-14-1; now also
covers the trip_notes table).

## Previous state — v2-14-9 (Itinerary: one-row link pills; Balances: no sideways scroll in the drill-down, 2026-12-06)

The owner's brief (on top of the delivered v2-14-8 baseline), from field
usage: "Base on pasyal-v2-14-8, I want to improve some UI/UX and
functionality, base on my actual usage. Itinerary Page: 1. In actual
phone visual , the button 'open booking' and 'open in maps' still not in
one line row. Balances Page: 1. in 'Members Balance' Modal, the table
overlap the screen, now i need to scroll to the right to read the other
info or click the 'record' button, what is the best fix to make all the
information or table fix on the screen without scrolling left or right.
for me its not visually appealing and minor hassle to do. remember to
focus only on what task i gave you. update the project state after.
name the latest zip file with pasyal-v2-14-9.zip"

Diagnosis first (nothing was guessed — a production-build probe measured
both defects):

- **Itinerary pills** (`scripts/probe-v219-drill.mjs` measured the
  layout family): v2-14-5's pills row lived INSIDE the content column,
  which is flanked by the number circle and the two action-button
  columns — on real phones (text zoom, ~320-360 px) the column measured
  under the pills' combined ~188 px, so the v2-14-5 flex-wrap stacked
  them onto two lines again.
- **Balances drill-down (the "Members Balance" modal)**: classic CSS
  GRID BLOWOUT — every single-column `grid` on the page sizes its
  implicit auto track to the rows' max-content (grid items carry
  min-width:auto), so long expense titles/amounts pushed the drill
  body's track to 682 px inside a 318-px sheet: the Record buttons and
  the right-hand info landed off-screen, reachable only by a horizontal
  swipe (the sheet's overflow-y-auto computes overflow-x to auto). The
  page behind carried the same defect (396 px on a 360-px viewport).

What shipped:

- **`app/pages/trips/[id]/itinerary/index.vue`** — the item card is a
  two-band layout: band 1 = the facts row (number circle ·
  title/time/place/description · the action buttons, unchanged); band 2
  = a full-card-width footer (indented `pl-10` to the content column)
  holding the pills row (`flex flex-nowrap` — one line by construction,
  the labels' truncate as an ultra-narrow last resort) and the "edited
  by" line. The owner-approved D45 order (… Description → Open booking
  → Open in Maps → Edited by) is preserved — the existing order spec
  still passes untouched.
- **`app/pages/trips/[id]/balances.vue`** — `grid-cols-1`
  (= minmax(0,1fr), the canonical grid-blowout guard) on every
  single-column grid on the page: the page root, both CardContent
  stacks, the Net balances list, the drill body, both who-owes lists,
  the per-row expense sub-lists, the every-expense/payment lines, the
  record dialog's form, the "What's it for?" panel + option list, and
  its five field wrappers (the long member-name `<select>` was the last
  offender the visual pass caught). Tracks now equal their containers;
  the rows' own min-w-0/truncate/shrink-0 rules do the fitting. Markup
  order untouched, class-only.

Tests (both PROVEN: each new spec fails exactly at its new assertion
when the pre-fix page files are swapped back — the drill spec at the
off-screen-controls check, the pills spec at the same-top-edge check):

- `tests/e2e/pages.spec.ts` (+2): `the balance drill-down fits a phone
  screen with no sideways scroll (v2-14-9)` — 360-px viewport, the new
  `mockTripDetailLong` handler (long names + long titles reproducer,
  base §6.6 arrays never mutated): page docScrollW == innerW, the sheet
  has no horizontal scrollbar, every control (Record buttons included)
  fully on-screen; `the itinerary link pills stay on one row on narrow
  phones (v2-14-9)` — 320-px worst-case viewport: both pills share one
  top edge and stay inside the screen, and the D45 card order survives.
- `scripts/probe-v219-drill.mjs` + `scripts/visual-v219.mjs` (new):
  the diagnostic probe and the production visual pass (port 4182) —
  pills one row at 360 AND 320 px; drill + record dialogs clean
  (dialogScrollW == clientW, zero off-screen controls, page fits);
  screenshots pixel-verified.

Gates: lint 0 · typecheck 0 · vitest 240 passed / 52 skipped
(unchanged) · build green · budget 172.9/300 KB gz (±0.0) · mocked
Playwright 69 passed + 10 env-gated (67+2).

Deliverable: `download/pasyal-v2-14-9.zip`.

---

## Previous state — v2-14-8 (Settings: theme appearance — System / Light / Dark, 2026-12-06)

The owner's brief (on top of the delivered v2-14-7 baseline), from field
usage: "Base on pasyal-v2-14-7, I want to improve some UI/UX and
functionality, base on my actual usage. Settings Page: 1. Create a Option
to make the app theme appearance System, Light and Dark. remember to
focus only on what task i gave you. update the project state after. name
the latest zip file with pasyal-v2-14-8.zip"

What shipped (presentation-only, no data path touched):

- **`app/lib/theme.ts` (new)** — the pure half: `ThemePreference`
  ('system' | 'light' | 'dark'), the `pasyal:theme-preference` storage
  key, `readStoredThemePreference()` (only the three known words survive
  a localStorage round trip; missing/corrupt/throwing storage degrades
  to 'system' = the pre-v2-14-8 behavior), `resolveThemeDark()` (a
  forced choice pins the class regardless of the OS, 'system' delegates
  to the OS answer), and `THEME_COLORS` (#f5f5f5/#0e0e0e — kept in
  lockstep with the two `theme-color` meta tags nuxt.config.ts declares).
- **`app/composables/useThemePreference.ts` (new)** — the shared state
  (useDemoMode pattern): useState whose client factory reads the stored
  preference, `setTheme()` writes state + localStorage
  (private-browsing failures degrade to a per-visit choice).
- **`app/plugins/color-mode.client.ts` (rewritten)** — v2-13's
  OS-following behavior becomes the 'system' arm of a resolver. Still
  client-only (class absent in SSR HTML, present before first paint of
  the hydrated app); the plugin is the FIRST state consumer, so the
  stored preference resolves before first paint (no flash). The OS
  `change` listener stays live; a `watch` on the shared state makes a
  Settings change apply instantly app-wide. `syncThemeColorMeta()`
  repaints both `theme-color` metas on a forced choice (whichever media
  the browser evaluates, the chrome matches the page) and restores the
  media-scoped originals on 'system'.
- **`app/pages/settings.vue`** — the Appearance card leads the page
  (theme is the most commonly reached device preference): an exclusive
  three-pill row (System / Light / Dark) using the map/itinerary day
  filter conventions — `role="group"` + `aria-pressed`, filled pill for
  the active choice — `data-testid="theme-option-{system,light,dark}"`.
  The page tagline now reads "Theme, device preferences, the install
  entry and the guided tour."

Tests: `tests/unit/theme.spec.ts` (new, 8) — storage round trip + the
degrade-to-system table (missing / corrupt / throwing), the exhaustive
class-decision table, and the chrome colors pinned to nuxt.config's
declarations. `tests/e2e/pages.spec.ts` (+1) — OS emulated dark for the
whole spec: System default follows it; forced Light drops `.dark` while
the OS stays dark and repaints both metas #f5f5f5; forced Dark returns
(both #0e0e0e); System restores the media-scoped originals; reload
proves the stored preference wins over the dark OS before first paint
and persists via localStorage.

Visual pass: `scripts/visual-v2148.mjs` (production build, port 4180) —
dark canvas on system+dark OS, light canvas after forcing Light on that
same dark-OS context, dark again on Dark, light on a fresh light-OS
context; meta contents logged at every step and confirmed by the
pixel-level check of the four shots.

Gates: lint 0 · typecheck 0 · vitest 240 passed / 52 skipped (232+8) ·
build green · budget 172.9/300 KB gz (+0.3) · mocked Playwright 67
passed + 10 env-gated (66+1).

Deliverable: `download/pasyal-v2-14-8.zip`.

---

## Previous state — v2-14-7 (Balances: "Record a Payment" — What's it for? is strictly required, inline validation, 2026-12-05)

The owner's brief (on top of the delivered v2-14-6 baseline), from field
usage: "Base on pasyal-v2-14-6, I want to improve some UI/UX and
functionality, base on my actual usage. Balances Page: 1. I think we need
to have a form validation in 'Record a Payment' Modal, that require to
select a to select or to have selected in 'What's it for?' field. because
i tried to record a payment without a expenses selected, it record a
payment and create new owns and owned record, and when i tried to record
the payments, it create a loop bug that double the owns and owned value.
remember to focus only on what task i gave you. update the project state
after. name the latest zip file with pasyal-v2-14-7.zip"

One fix, the balances page only — the record dialog
(`app/pages/trips/[id]/balances.vue`); the engine is untouched:

1. **"What's it for?" is ALWAYS required** — both branches of the empty
   submit are refused:
   - a pair WITH outstanding expenses, nothing picked: "Pick at least one
     expense — a payment without one leaves the listed debts unsettled."
     (the v2-14-4 rule, kept);
   - a pair with NOTHING outstanding: "Nothing is outstanding between
     them — there is no payment to record here." — the v2-14-4 escape
     hatch ("a pair with NOTHING outstanding still records a general
     payment", FR-SET-03's advance-payment entry) is REMOVED. Root cause
     of the owner's doubling: a general payment inserts unlinked;
     `pairwiseDebts` subtracts it from a ZERO cell, flipping the pair
     into a phantom reverse debt ("B owes A" from nothing — the "new owns
     and owned record"). Recording that phantom away opened the same
     empty dropdown ("Nothing outstanding — general payment") and minted
     the OPPOSITE phantom — each "fix" doubled the owes/owed records.
     With the hatch closed the loop can neither start nor continue.
     FR-SET-03's advance-payment path is now an owner-directed spec
     deviation (the recording entries that remain: the drill-down pair
     rows and the expenses-list per-expense buttons, all
     expense-linked); stray general payments already in a trip's history
     still render and can be DELETED from the Payments history — that
     deletion, not another recording, is the cleanup for the owner's
     existing doubled records.
2. **The validation is now visible — INLINE inside the dialog.** The old
   writes went to the page-level `actionError`, which renders BEHIND the
   modal overlay: no refusal was ever seen while recording (the owner's
   "we need to have a form validation in the Modal" — it existed in
   logic, invisibly). A new `recordFormError` ref renders under the
   "What's it for?" field (`role="alert"`, `data-testid="record-error"`),
   cleared on open, on From/To change, and on any selection change; the
   dialog's other guards (offline, pair, note) and the translated
   PGRST204 insert error render inline too. The dropdown's empty state
   copy and the closed trigger label dropped the "general payment"
   wording ("Nothing outstanding between them"), and the PGRST204
   message no longer advises clearing "What's it for?" (that path is
   gone). The dead manual-amount / no-purpose insert branch was removed
   with the hatch — every recorded row now carries its exact expense
   link, so the v2-14-2 "don't send purpose columns when unset" concern
   narrows to the note column.

Gates re-run on the final tree: lint 0 · typecheck 0 · vitest 232
passed / 52 skipped (unchanged — the engine and its unit tests are
untouched) · build green · budget 172.6/300 KB (±0.0 KB) · mocked
Playwright 66 passed + 10 env-gated (65 + 1 new spec: the phantom-debt
loop — a stray general payment seeded exactly like the owner's state,
the phantom "Ben owes Ella ₱100" it shows, the row's Record button
opening that pair, and the empty submit refused inline with nothing
posted, plus the with-options refusal branch; the new test was first run
against the reverted v2-14-4 guard and fails at exactly the missing
inline refusal, then passes with the fix; the v2-14-1 no-purpose
regression now asserts the refusal instead of the insert, and the
v2-14-4 refusal assertion targets the in-dialog record-error). The
sandbox recycle wiped Playwright's browser cache again — reinstalled
with `npx playwright install chromium` before the run. Visual review on
the production build via `scripts/visual-v2147.mjs` (390px: the inline
"Pick at least one expense…" refusal under the field, the
nothing-outstanding pair's inline refusal, the empty dropdown's copy;
screenshots in /tmp/v2147-shots).

The tree had been reverted to an old snapshot by a sandbox recycle —
restored from `download/pasyal-v2-14-6.zip` and file-diff verified
before the work (diff vs the v2-14-6 zip = `balances.vue` +
`pages.spec.ts` + `scripts/visual-v2147.mjs` (new) + this doc). Owner
action still open from v2-14-1: `supabase db push` for the purpose
columns.

Shipped as `pasyal-v2-14-7.zip`.

---

## Previous state — v2-14-6 (Map: the day filter labels by position like the itinerary page, 2026-12-05)

The owner's brief (on top of the delivered v2-14-5 baseline), from field
usage: "Base on pasyal-v2-14-5, I want to improve some UI/UX and
functionality, base on my actual usage. Map Page: 1. Related to
pasyal-v2-14-5 'Day renumbering' and 'Ordered numbering' resolution, fix
also the day filter. remember to focus only on what task i gave you.
update the project state after. name the latest zip file with
pasyal-v2-14-6.zip"

One fix, the map page only — it closes the "known follow-up" v2-14-5
recorded as deliberately out of scope:

1. **The day-filter pills label by POSITION, not stored day_index**
   (`app/pages/trips/[id]/map.vue`). Root cause, identical to the
   itinerary page's v2-14-5 fix 1: a day delete is a direct
   `itinerary_days` delete and the trips-sync trigger that renumbers
   day_index only fires on trip inserts/updates, so the survivors' stored
   index goes stale — after Day 1 was deleted the map's pills kept
   reading "Day 2..5" while the itinerary page's cards (v2-14-5) read
   Day 1..4. Days load ordered by day_index, so the position in that
   list is the same contiguous rank the itinerary cards label by; a new
   `dayPositionById` computed builds the id → position map once and every
   pill renders `dayLabel(position)`. No migration, no DB change.
2. **The pin numbers needed no change** — v2-14-5 fix 2's reference
   order was already the map's own (both pages sort items by the same
   (day_index, sort_order, id) comparator), so after the same delete the
   lone located stop already renumbered in step with the itinerary rows;
   verified, not touched.

Gates re-run on the final tree: lint 0 · typecheck 0 · vitest 232
passed / 52 skipped (unchanged) · build green · budget 172.6/300 KB
(±0.0 KB) · mocked Playwright 65 passed + 10 env-gated (64 + 1 new spec:
the post-delete map — only the old Day 2 row with its STALE day_index
and cascaded items — its pill reads "Day 1" with no "Day 2" left, the
lone located stop renumbers to 2 matching its itinerary row, and
clicking the relabeled pill still filters that day; the test was first
run against the pre-fix label expression and fails at exactly the
missing "Day 1" pill, then passes with the fix). Playwright's browser
cache had been wiped by the sandbox recycle — reinstalled with
`npx playwright install chromium` before the run. Visual review on the
production build via `scripts/visual-v2146.mjs` (normal-state pills
"All days / Day 1 / Day 2" with markers 1-2-4; post-delete pills
"All days / Day 1" with the lone marker renumbered to 2; screenshots in
/tmp/v2146-shots).

The tree had been reverted to an old snapshot by a sandbox recycle —
restored from `download/pasyal-v2-14-5.zip` and file-diff verified
before the work (diff vs the v2-14-5 zip = `map.vue` + `pages.spec.ts` +
`scripts/visual-v2146.mjs` (new) + this doc). Owner action still open
from v2-14-1: `supabase db push` for the purpose columns.

Shipped as `pasyal-v2-14-6.zip`.

---

## Previous state — v2-14-5 (Itinerary: day renumbering, ordered numbers, line icons, one-row pills, no Day select, 2026-12-05)

The owner's brief (on top of the delivered v2-14-4 baseline), from field
usage: "Base on pasyal-v2-14-4, I want to improve some UI/UX and
functionality, base on my actual usage. Itinerary Page: 1. i have 5 days,
when i delete the Day 1, the Day 2 should be now the Day 1, but it still
the Day1. 2. Then numbering of itinerary is not in order when i add new
and got rumble the numbering order sometimes. 3. use the same sets of
icon line in expenses page for consistency. 4. make the "Open Booking"
and "Open in Maps" in row in one line. 5. in "Add itinerary item" modal,
remove the day selection, because when you add the item in Day Itinerary
Card, you already know on what day you adding a new itinerary. remember
to focus only on what task i gave you. update the project state after.
name the latest zip file with pasyal-v2-14-5.zip"

All five delivered, itinerary page only (+ the shared lib and its tests):

1. **Day labels follow the card's POSITION, not the stored day_index**
   (`app/pages/trips/[id]/itinerary/index.vue`). Root cause: removing a
   day is a direct `itinerary_days` delete; the trips-sync trigger that
   renumbers day_index only fires on trip inserts/updates, so Postgres
   keeps the gap and every remaining day kept its old label ("Day 2..5"
   after Day 1 went). Days load ordered by day_index, so the display
   position is always the contiguous rank the owner expects — the card
   header, the day-filter pills and the remove-day aria-label now all use
   it; deleting Day 1 really does relabel the old Day 2 as Day 1. No
   migration, no DB change (still avoiding one while v2-14-1's push is
   open). Known follow-up, deliberately out of scope: the MAP tab's day
   chips still label by stored day_index, so after a manual day delete
   they read one higher than the itinerary page until the next trip edit
   re-syncs the indexes.
2. **Item numbers follow the full itinerary order (day, then sort)** —
   the exact order the map already numbers its pins. Root cause of the
   "rumble": the circle number was `items.indexOf(item) + 1` over a list
   loaded globally ordered by (sort_order, id) — sort_order is per-day,
   so the sort interleaved days and uuids made the numbers jump within a
   day whenever anything was added (and quietly disagreed with the map's
   pins, whose order was already (day, sort)). A new `itemNumbers`
   computed sorts by (day_index, sort_order, id) — identical tie-breaks
   to the map page — so the numbers read monotonically down the page and
   a row always agrees with its pin. The badge gained
   `data-testid="item-number"` so the e2e pins it.
3. **The page's icons are the expenses page's line-icon family** — the
   emoji set is gone. `app/lib/itinerary.ts` now exports
   `ITEM_CATEGORY_ICON_PATHS` (24×24 viewBox, stroked, lucide-style):
   transport / lodging / food / shopping / other reuse the expenses
   `CATEGORY_ICON_PATHS` EXACTLY (unit-pinned by literal so a silent
   divergence on either page fails a test); activity / beach /
   sightseeing / none are new sets drawn by the same rules; unknown
   values fall back to the other/package set like expenses does. The
   item row renders the category icon as an inline stroked SVG
   (`role="img"` with the category label, matching the expenses tiles'
   accessibility), and UNCATEGORIZED items show no icon (FR-ITN-11 keeps
   the icon optional — `categoryIcon`'s old 📌 is gone with
   `categoryLabel` replacing it). The time/location lines swapped 🕒📍 for
   clock/pin line icons and the edit/delete buttons' ✏️🗑 for
   pencil/trash. The two link pills became TEXT-ONLY compact chips
   (11px): the content column is ~212px on phones (number circle + action
   buttons flank it), and label-plus-icon pills measure past it — a
   text-only row action is exactly the expenses page's own "Record
   payment" style, and the two chips fit side by side with ~18px slack
   (measured: one 26px row at 390px; narrower viewports wrap gracefully).
   The form's category `<select>` shows labels only (native options
   cannot render SVG, and the expenses form already shows labels only
   there).
4. **"Open booking" and "Open in Maps" sit in ONE row** — both pills are
   children of a single `flex flex-wrap` line (gap-1.5, compact 11px
   chips) instead of two stacked anchors; measured as one 26px row at
   390px, and on narrower screens they wrap instead of stretching.
5. **The add-item dialog has no Day select** — the day is the card you
   tapped "+ Add item" on (`initial-day-id`), and an edit keeps the
   item's day; `ItineraryItemForm` dropped the `days` prop and the field.
   Consequence, recorded as the owner's explicit call: moving an item
   BETWEEN days is no longer reachable (FR-ITN-04's within-day reorder
   via the ↑/↓ buttons is unchanged).

Gates re-run on the final tree: lint 0 · typecheck 0 · vitest 232
passed / 52 skipped (231 + 1: the category assertions became line-icon
path/label assertions, plus a new label-fallback case) · build green ·
budget 172.6/300 KB (±0.0 KB) · mocked Playwright 64 passed + 10
env-gated (63 + 1 new spec: the post-delete state — only the old Day 2
row with its STALE day_index and cascaded items — renders as "Day 1"
with items renumbered 1-2 and no filter row; the existing itinerary spec
now pins the four circle numbers 1-4 and the line-icon/img assertions,
and the form spec asserts the Day field is absent). Playwright's
browser cache had been wiped by the sandbox recycle — reinstalled with
`npx playwright install chromium` before the run. Visual review on the
production build via `scripts/visual-v2145.mjs` (screenshots + geometry:
two day cards with ordered numbers 1-4 and line icons, the dialog with
no Day field, and the post-delete single "Day 1" card; the pill row
measured one line at 390px).

The tree had been reverted to an old snapshot by a sandbox recycle —
restored from `download/pasyal-v2-14-4.zip` and file-diff verified
before the work (diff vs the v2-14-4 zip = `lib/itinerary.ts` +
`itinerary/index.vue` + `ItineraryItemForm.vue` + `itinerary.spec.ts` +
`pages.spec.ts` + `scripts/visual-v2145.mjs` (new) + this doc). Owner
action still open from v2-14-1: `supabase db push` for the purpose
columns.

Shipped as `pasyal-v2-14-5.zip`.

---

## Previous state — v2-14-4 (Balances: the payment purpose is required + multi-select with auto-total, 2026-12-05)

The owner's brief (on top of the delivered v2-14-3 baseline), from field
testing: "Base on pasyal-v2-14-3, here is my observation and need to
improve. Balances Page: 1. What do you think, is it better to make the
\"What's it for\" required in \"Record a Payment\" Modal ? because if you
select the general settle-up , the other expenses still shows in the list
and not settled, and i want make the select field to be a multi select
field and still a drop down, it can now select multiple expenses and
automatically total in the Amount Field. What do you think ? 2. Change
the Note Field Placeholder to \"Reference Transaction\". remember to
focus only on what task i gave you. update the project state after. name
the latest zip file with pasyal-v2-14-4.zip"

Delivered, both items — and the answer to "What do you think?" on item 1
is yes, with two refinements (both recorded so the intent is explicit):

1. **"What's it for?" is required — and a multi-select dropdown**
   (the owner's proposal, adopted). The reason it fixes the owner's
   observation: a payment recorded through the GENERAL settle-up (no
   expense link) still left the drill-down's per-expense list showing
   those expenses — v2-14-3's attribution distributes general payments
   over the list, but the recorded row itself carries no link, so the
   history and the "for X" labels say nothing specific and the pairing
   of payment-to-expense stays implicit. Now the purpose is explicit and
   mandatory: the field is a dropdown of checkboxes listing every
   expense still owed between the picked From → To, each with its
   remaining amount; Select all / Clear controls sit in the panel; the
   trigger summarises the selection live ("Select expenses…" → "Tokyo
   hotel — ₱4,800.00" → "2 expenses · ₱8,000.00"); the Amount field
   auto-totals the selection and turns read-only (deselecting updates
   it live; the input mirrors the total). Submitting with nothing
   selected while something IS outstanding is refused: "Pick at least
   one expense — a payment without one leaves the listed debts
   unsettled." **The insert writes one row per selected expense** — the
   settlements table's single `expense_id` column is what multi-select
   means here: several rows with exact links, not several links on one
   row. One PostgREST array insert (a single statement — all-or-nothing),
   each row carrying its expense's exact remaining amount and the same
   note/reference; every settled expense therefore leaves every list
   immediately, and the recorded data equals exactly what the dialog
   displayed. **Refinement 1**: a pair with NOTHING outstanding between
   them may still record a general payment — FR-SET-03's
   advance-payment entry (a payment with no pairwise debt behind it
   yet) stays reachable; the dropdown shows "Nothing outstanding —
   general payment" and the Amount is manually entered only in that
   case. **Refinement 2, a consequence the owner should know**: with the
   amount automatic, a PARTIAL payment of a single expense (less than
   its remaining amount) is no longer reachable from this dialog — a
   partial payment is expressed as a subset selection (e.g. pay the
   train, not the hotel). If per-expense custom amounts are wanted,
   that is a deliberate follow-up. The drill-down's pair-row Record
   buttons now open the dialog with the pair's expenses preselected
   (the amount totals to the row); the expense page's "Pay your share"
   prefill selects exactly its one expense. The engine
   (`app/lib/settleup.ts`) and the database are untouched — the
   v2-14-3 invariant (the surviving options sum to the pair's remaining
   pairwise debt) is what makes the auto-total exactly the row total,
   so no new tests were needed there (231 unit tests unchanged).
2. **The Note field's placeholder is "Reference Transaction"** (the
   label "Note (optional)" is unchanged — the owner asked for the
   placeholder only).

Gates re-run on the final tree: lint 0 · typecheck 0 · vitest 231
passed / 52 skipped (unchanged — no engine change) · build green ·
budget 172.6/300 KB (±0.0 KB) · mocked Playwright 63 passed + 10
env-gated (62 + 1 new spec: a two-expenses-one-pair fixture — the
required-field refusal, both selections totalled at ₱8,000.00, TWO
posted rows with the exact expense links and amounts, both history
lines naming their expense, and the drill-down's "Who Ben owes" empty
afterwards; the v2-14-1 purpose test now picks through the dropdown,
and the v2-14-2 no-purpose regression moved to a genuinely no-debt
pair (Ella → Ben) since general payments are only legal there; the
settlements POST mock accepts array bodies and hands out unique row
ids so multi-row inserts render without duplicate keys). Visual review
on the production build via `scripts/visual-v2144.mjs` (screenshots:
empty state, open panel, both-selected, totalled dialog).

Diff vs the v2-14-3 zip = `balances.vue` + `tests/e2e/pages.spec.ts` +
`scripts/visual-v2144.mjs` (new) + a one-line no-unused fix in
`scripts/visual-v2143.mjs` (it shipped failing lint) + this doc. Owner
action still open from v2-14-1: `supabase db push` for the purpose
columns.

## Previous state — v2-14-3 (Balances: one recording surface, whole-pair attribution, payer-or-owner recording, 2026-12-05)

The owner's brief (on top of the delivered v2-14-2 baseline), from field
testing: "Base on pasyal-v2-14-2, here is my observation and i found a
bug and need to improve. Balances Page: 1. The Net Balances Card and
Settle Up Card is not the same ? i mean when i record a payment from
Settle Up it doesn't reflect in Net Balance Member Modal , and when i
record a payment from the modal , it doubles the owns or owned. What do
you think the solution ? let's remove the Settle Up Card because the
member can record a payment from Net Balances Modal ? 2. Can you
investigate in The Net Balances Modal , its says i owned total of 100 in
member1 but in the list it has 3 expenses with 100 each, and i think i
already paid it but it still in the list. can you double check it.
3. is this a features or a bug , can you check what is the best flow or
approach , anyone can record a payment of other member ? i mean self and
the owner of the trip or the admin of the trip should be allowed to
record the payment, can you check what is the best."

Delivered, the three items plus the one root cause behind all of them:

1. **One recording surface — the Settle-up card is removed** (the
   owner's proposal, adopted). All three findings traced to a single
   defect: payments recorded WITHOUT an expense link — exactly what the
   Settle-up card's Record buttons and the modal's own Record buttons
   created — DID reduce the pairwise totals (the `member_balances` RPC
   and the client engine both count every settlement, so the Net
   balances numbers always moved), but were INVISIBLE to every
   per-expense view, which subtracted only payments linked to that
   exact expense. So the modal said "I owed 100" while its expense list
   still showed three expenses of 100 each — "already paid but still in
   the list" — and the record dialog's "What's it for?" list kept
   offering each expense at its full amount, so paying them again
   double-counted (the owner's "it doubles the owns or owed"). The card
   is gone; recording now lives in exactly two linked places — the Net
   balances modal's per-pair rows and the expenses list's per-expense
   "Record payment" buttons — plus one generic "Record a payment" entry
   on the now always-rendered Payments card (FR-SET-03 still needs an
   entry when no pairwise debt exists yet; empty state added). The
   "All settled" banner and the FR-SET-01 net list are untouched.
   Owner-directed spec deviations, recorded here: the §6.5 simplified
   list no longer renders on the screen and the FR-SET-07 share button
   went with the card — `simplifySettlements` / `settleUpShareText`
   stay exported and pinned by unit tests, so both are one small commit
   away if the owner wants them back.
2. **Whole-pair attribution** (`app/lib/settleup.ts`): for each member
   pair, `expenseDebtOptions` now subtracts the payments LINKED to each
   expense first, then distributes the pair's GENERAL payments (no
   expense link) over the remaining expenses in the caller's display
   order — first listed, first covered, deterministic. The surviving
   options always sum to the pair's remaining pairwise debt, so the
   drill-down's row total, its per-expense list and the record dialog's
   options can no longer disagree; an expense fully covered by a
   general payment drops out of the list instead of lingering.
   `expenseOutstandingMap` (new, replacing the single-expense
   `expenseOutstandingForMember` — the expenses page is its only
   caller) applies the same attribution per payer pair, so the expenses
   list's per-row "Record payment" buttons also retire when covered by
   any payment, linked or not. Over-coverage still clamps at zero.
   3 net new unit tests pin it (the exact ₱100-vs-3×₱100 scenario, the
   mixed linked+general sum invariant, the multi-payer general split),
   and the old "general payments are deliberately NOT attributed"
   assertions are inverted to the new policy.
3. **Who may record a payment — payer or owner, the owner's call.**
   The best flow, as shipped: the payer records their own payment; the
   trip owner can record for anyone; the recipient's role stays
   confirming it (FR-SET-04) — confirmation is the recipient's control,
   so recording AND confirming don't need to be the same power. The
   record dialog's From picker is locked to the signed-in member for
   everyone else (disabled select with a single option plus an
   explanatory line), and the drill modal's Record buttons appear only
   where the signed-in member is the payer (their own rows) or the
   owner — drilling someone else's balance no longer offers buttons
   that the DB insert policy would reject with a raw RLS error. The DB
   policy itself (payer, recipient or owner, M2 §8) is deliberately
   unchanged — no new migration while the hosted project still hasn't
   pushed v2-14-1's; the recipient-recording path stays reachable
   through the API but has no UI entry anymore.

Gates re-run on the final tree: lint 0 · typecheck 0 · vitest 231
passed / 52 skipped (228 + 3 net new engine tests) · build green ·
budget 172.6/300 KB (±0.0 KB) · mocked Playwright 62 passed + 10
env-gated (60 + 2 new specs: (a) the attribution scenario — Ella's two
general payments, the drill-down row total and its expense breakdown
agree at ₱2,400, the fully-covered counterparty row is gone, and the
record dialog offers only what is still owed; (b) the non-owner gating —
a regular member sees Record buttons only on their own debts, the From
picker is locked to them, the owner-only note shows; the env-gated
e2e-02's settle-up block now drills the who-owes-whom modal instead of
the removed card).

The tree had been reverted to a pre-v2-14-1 snapshot by a sandbox
recycle — restored from `download/pasyal-v2-14-2.zip` and file-diff
verified before the work. Diff vs the v2-14-2 zip = `balances.vue` +
`expenses/index.vue` + `settleup.ts` + `settleup.spec.ts` +
`pages.spec.ts` + `e2e-02.spec.ts` + `scripts/visual-v2143.mjs` (the visual-review
script) + this doc. Owner action still open
from v2-14-1: `supabase db push` for the purpose columns.

Shipped as `pasyal-v2-14-3.zip`.

---

## Previous state — v2-14-2 (Balances follow-up: the 400 fix + record-per-expense + readable drill-down, 2026-12-04)

The owner's brief (on top of the delivered v2-14-1 baseline), from field
testing: "Base on pasyal-v2-14-1, here is my observation and i found a bug
and my opinion on improvements. Balances Page: 1. Could not find the
'expense_id' column of 'settlements' in the schema cache … POST
…/rest/v1/settlements 400 (Bad Request). 2. create a record button on
each expenses that not yet paid. 3. make the list per line on the balance
modal not in one to make it readable or improve it to make it readable.
remember to focus only on what task i gave you."

Delivered, exactly the three items:

1. **The 400 bug fixed at the app layer** — root cause: the v2-14-1
   record dialog unconditionally sent `expense_id: null` and `note: null`
   in the insert payload; PostgREST validates every named column against
   the schema cache, and the owner's hosted database has not applied the
   v2-14-1 migration, so every payment insert failed — even a plain
   payment with nothing in "What's it for?". The insert now carries the
   two columns only when set (plain payments record on any schema), and
   a purpose-linked insert that still fails (database without the
   columns) shows the actual fix instead of PostgREST's raw message:
   apply `20261204000000_v2141_settlement_purpose.sql` (`supabase db
   push`) or clear "What's it for?". The database-side root cause stays
   open on the owner's side — `supabase db push` — until then only
   purpose-linked payments are refused (with that explanation).
2. **"Record payment" on each not-yet-paid expense** — the expenses list
   now loads the trip's settlements alongside the expenses (new
   `settlements` snapshot kind in `app/lib/offline.ts`, the same
   FR-PWA-03 offline contract; settlements realtime subscription added,
   so recording a payment makes the button disappear live) and every
   expense the signed-in member still owes a share of grows a "Record
   payment" button on its row — a sibling of the row link (a button
   inside the anchor would be invalid nesting), linking to the v2-14-1
   `/balances?expense=<id>` prefill. Visibility = `expenseOutstandingForMember`
   (new pure helper in `app/lib/settleup.ts`): the expense's pairwise
   allocation minus payments recorded against that exact expense, clamped
   at zero — an expense the member paid themself, or fully paid back
   with a linked payment, shows no button. 4 new unit tests pin the
   policy (payer's own expense = 0, unlinked payments don't count,
   over-payment clamps, multi-payer sums).
3. **The drill-down modal is readable** — the per-expense breakdowns under
   each counterparty row (both "Who X owes" and "Who owes X") now render
   one expense per line, title left and amount right, instead of a single
   joined "Hotel ₱200 · Taxi ₱50 · …" line that overflowed and truncated
   in the narrow modal.

Gates re-run on the final tree: lint 0 · typecheck 0 · vitest 228
passed / 52 skipped (224 + 4 new engine tests) · build green · budget
172.6/300 KB (±0.0 KB) · mocked Playwright 60 passed + 10 env-gated (1
new spec: three record buttons on the §6.6 list, none on the expense the
viewer paid, hand-off prefill verified; the two v2-14-1 drill-down
assertions updated to the per-line markup — the row locator still proves
   the expense name and amount are attached to the counterparty row; and
the purpose test gained the direct 400 regression — a purpose-less
payment must POST without the purpose columns at all, key-for-key).

Shipped as `pasyal-v2-14-2.zip`.

---

## Previous state — v2-14-1 (Balances: payment purpose + who-owes-whom, 2026-12-04)

The owner's brief (on top of the delivered v2-13-10 baseline), from
actual usage of the Balances page: "(1) Sometimes I want to pay only a
specific expense and not the total expenses, currently the app only
record the payment but it doesn't say what is the payment for. (2) In
member balance modal, you don't know who member you need to pay for or
which member you owned. (3) If you have Positive balance and other member
paid and you own them, it will just subtract to your positive balance."

Delivered, all three plus a fourth entry point:

1. **Payments say what they are for** — `settlements` gains an optional
   `expense_id` link and a `note` (≤ 140 chars). The record dialog asks
   "What's it for?": per-expense options for the picked From → To pair
   (exact remaining per expense, amount auto-fills), or “General
   settle-up”; a note field; and a “X owes Y ₱N in total right now”
   caption so per-expense and total never get confused. The payments
   history, drill-down lines and the activity log all show
   "for Tokyo hotel · GCash transfer". One migration
   (`20261204000000_v2141_settlement_purpose.sql`), pure metadata — the
   §6.4 net formula, RLS policies and the M2 hardening are untouched.
2. **The drill-down now leads with direction** — a plain-language
   statement (“Ben owes ₱4,000.00”) over two sections: “Who Ben owes” /
   “Who owes Ben”, each row naming the counterparty, the amount, the
   per-expense breakdown, and a Record button.
3. **Netting no longer hides direction** — the net list subtitle shows
   the gross both ways (“owes ₱8,500.00 · gets back ₱4,500.00”) instead
   of only a netted number. Backed by a new pairwise engine in
   `app/lib/settleup.ts` (transportation allocation per expense,
   self-diagonal dropped) whose reconstruction of paid − owed is exact —
   zero drift, property-proven, and the §6.6 worked examples pinned in
   the unit suite. Overpayment flips a debt's direction naturally.
4. **"Pay your share" on the expense detail page** — when the signed-in
   member still owes a payer for that expense, a button hands off to
   `/balances?expense=<id>` and the record dialog opens prefilled for
   exactly that expense (amount capped at the total still owed).

The v2.11 offline contract (balances snapshot + amber stale banner,
record/confirm/delete online-only with the shared refusal copy) carried
through unchanged. Gates re-run on the final tree: lint 0 · typecheck 0
· vitest 224 passed / 52 skipped (12 new unit + property tests) · build
green · budget 172.6/300 KB (±0.0 KB) · mocked Playwright 59 passed +
10 env-gated (3 new specs: pairwise direction, purposeful recording,
expense→balances hand-off).

Process note (second occurrence): the sandbox tree had silently lost
the v2-1x lineage again (stale pre-v2-13 content). Restored from
`zip-archive/pasyal-v2-13-10.zip` and byte-verified against the zip
BEFORE re-applying this work — the diff-the-tree-first rule from the
v2.3 note is now a hard pre-step for every delivery.

Shipped as `pasyal-v2-14-1.zip`.

---

## Previous state — v2.13-9 (pre-merge review-and-fix pass, 2026-11-25)

The owner's brief (on top of the delivered v2.13-8 baseline):
"Base on MERGE-CHECKLIST and MERGE-REVIEW-v2-13, review and fix all
that need to be fix and review again and test it again, after we
double check all are working i will merge it."

Delivered (see the v2.13-9 milestone row for the file-level details):
the review's open findings worked to completion — one real latent
test-suite bug fixed (the member-positions time bomb that made the
member-pins spec suite-timing-dependent), three coverage gaps closed
with regression-proven specs (five-surface privacy, chrome shadow +
trip-header grid, Edit/Delete parity), one stale evidence tool
updated to the v2-13-7 world, both docs synced to the new baselines,
and the whole battery re-run green — including both production-build
evidence scripts. What remains before the merge is exactly the
owner's manual checklist phases: the real-Supabase e2e run (needs
keys) and the real-device visual pass.

Shipped as `pasyal-v2-13-9.zip`.

---

## Previous state — v2.13-8 (pre-merge review + checklist, 2026-11-25)

The owner's brief (on top of the delivered v2.13-7 baseline):
"Now that i finished all the improvements and coding in this branch
'v2-13-*', before i merge it to main branch, i want you to review the
code changes from 'v2-13' to 'v2-13-7' all the important need to
check, and create checklist so every time i will merge it to main, i
will check it again."

Delivered as two repo docs (no code changes): the one-time branch
review (`docs/MERGE-REVIEW-v2-13.md` — change map, untouched zones,
area findings, risk register, verdict) and the reusable every-merge
checklist (`docs/MERGE-CHECKLIST.md` — seven phases, certified
baselines, manual-device and real-Supabase phases for the things the
automation cannot see). The review's verdict: code-wise ready to
merge; work the checklist's Phases 2–4 (real-credential e2e run,
GPU-glass device pass, installed-PWA pass) before the first merge.

Shipped as `pasyal-v2-13-8.zip`.

---

## Previous state — v2.13-7 (global footer removed, 2026-11-25)

The owner's brief (on top of the delivered v2.13-6 baseline):
"Footer 1. medium to large screen, the footer cannot be seen. what is
the best solution for this? i will let you handle it, if you modify and
improve it or remove it."

Delivered (see the v2.13-7 milestone row for the file-level details):
the footer is REMOVED, and the reasoning is recorded in a decision
comment in app.vue itself. Worth restating: it could never be seen on
trip screens at ≥ sm — the docked glass tab bar covers the document's
last ~68 px at every width and the footer only carried phone-grade
clearing padding — and making it clear would have cost either a dead
gap on every non-trip screen or a shell-to-page coupling, for two
lines that exist verbatim in five more-relevant places (header brand,
landing hero, landing map section, sign-in, join, consent sheet). The
docked tab bar is the app's bottom chrome at every width; a website
footer behind it was a pattern this PWA did not need.

Shipped as `pasyal-v2-13-7.zip`.

---

## Previous state — v2.13-6 (Map day-filter pill heights, 2026-11-23)

The owner's brief (on top of the delivered v2.13-5 baseline):
"Map 1. the day button filter is not same height with no active
location or pin."

Delivered (see the v2.13-6 milestone row for the file-level details).
Interpretations worth knowing: "with no active location or pin" names
the DISABLED day pills — the map disables a day when that day has no
located itinerary item, i.e. no pin to show (FR-ITN-08) — and the
height mismatch only appears on touch screens, because the global
NFR-UX-02 rule stretches only ENABLED buttons to 44 px there (desktop
renders every pill at the same 32 px already). The fix equalizes the
row visually (same 44 px min-height for every pill, enabled or
disabled) WITHOUT touching the global a11y rule — disabled controls
are still not considered touch targets; this is presentation, not
hit-area, and the pill itself remains unclickable. The new coarse-
pointer e2e spec locks the contract (all pills one height) and was
proven to fail with the rule removed.

Shipped as `pasyal-v2-13-6.zip`.

---

## Previous state — v2.13-5 (banner on the Members tab only, 2026-11-23)

The owner's brief (on top of the delivered v2.13-4 baseline):
"can you make the '📍 Sharing location: visible to trip members. It
stops when you close the app or switch sharing off.' visible only in
the member page and not in the other page."

Delivered (see the v2.13-5 milestone row for the file-level details).
Interpretations worth knowing: "the member page" is the Members tab —
the trip home `/trips/{id}`, route-exact like the wrapper's isActive
(the same rule v2-13-2 already used for the owner-actions row) — not
every screen that shows member content; and the change is purely
presentational for the banner: the live-location engine (private
channel, watcher, persisted positions) still runs on every trip
screen because the component still mounts everywhere — only the
paragraph's v-if gained the route gate. The banner still appears and
disappears reactively with the sharing flag on the Members tab —
proven by a real client-side tab switch in the mocked e2e suite (the
wrapper keeps the component mounted, so the v-if itself must react to
the route change, not a remount). The v2-13-4 map's own confirmations
(lower-left on/off toggle + toasts) are untouched.

Shipped as `pasyal-v2-13-5.zip`.

---

## Previous state — v2.13-4 (map full-screen pass, 2026-11-23)

The owner's brief (on top of the delivered v2.13-3 baseline):
"Base on pasyal-v2-13-3, here are my additional improvements: Tasks:
Map 1. Change the filter into scrollable in 1 line. 2. let's make the
map whole screen as possible. 3. remove the "Share my location" card,
make it like a button on and off and add a toast message that it notif
that it share the location and it off the share location, put that
button in the lower left of the map. 4. remove the legends … 5. Remove
the "In the app now". 6. Add a function that showing the direction of
other pin or location of itinerary and other member if the location or
pin cannot see in the current map. 7. make the "My location" button
only."

All seven delivered (see the v2.13-4 milestone row for the file-level
details). Interpretations worth knowing: "whole screen as possible"
means the canvas measures and fills every viewport pixel between the
content above it and the docked tab bar (it does not collapse the
header/filter above it — that chrome was deliberately kept, task scope
respected); the share toggle keeps its testid, data-state, aria-label
and the consent-dialog-before-permission flow, so every existing
e2e flow (and the tour) works unchanged; "make the 'My location'
button only" reads as icon-only — the crosshair keeps its accessible
name, matching the new floating-button idiom of the share toggle (the
"Fit to group" action is untouched); and the toast fires only on real
state changes — setSharing leaves sharingOn untouched on failure, and
the engine's permission-denied auto-off path surfaces its own alert
instead of a success-style toast.

Two integration bugs found and fixed by the gates themselves: the
420 px min-height floor (both the JS constant and the CSS class)
pushed the canvas 12.5 px under the glass tab bar on the 720 px test
viewport — the floor is now 300 px and only guards a degenerate sliver;
and the new absolute-positioned overlays (loading/error/empty, z-450)
escaped the shell's stacking context and painted above the onboarding
tour overlay (z-90) — the tour's Next button was covered exactly at
the map step, reproduced and root-caused with a frame-by-frame
geometry + hit-test harness (the geometry was perfectly stable; the
hit test pointed at the empty-state overlay) — fixed with `isolate`
on the shell, the same pattern the TripMap root has carried since
M3.

Shipped as `pasyal-v2-13-4.zip`.

---

## Previous state — v2.13-3 (badge cap, matched pills, itinerary glass fix, 2026-11-22)

The owner's brief (on top of the delivered v2.13-2 baseline):
"Expenses — 1. make the 'membersCanonical' limit to badge and the
rest hide it and make a text of how many more. 2. in expenses details
page, the edit and delete button are not same height. Itinerary — 1.
check the shadow or something black background under the card and it
has sharp corner and it show in the frontend, remove it or fix it."

All three delivered (see the v2.13-3 milestone row for the file-level
details). Interpretations worth knowing: the badge cap keeps three
circles — the reference apps' avatar-stack idiom — with everyone past
the cap in a "+N more" caption; nothing is hidden from the user, the
full roster stays in the Filter sheet's Member select. The Edit/Delete
fix removes the only structural asymmetry (anchor via as-child vs
plain button) rather than chasing a pixel: the two pills are now the
same element with the same classes, so no browser, font stack or
hydration path can render them at different heights. The itinerary
artifact investigation: the owner's own screenshots (Nov 21) and the
v2-13-2 code pointed at two real sources — the square-cornered
day-header band bleeding past the day card's rounded corners
(overflow was visible), and Chromium compositing backdrop-filter
children of an overflow-x-auto scroll clip against the scroller's
unpainted black region — a sharp-cornered dark plate that only shows
with GPU rasterization (headless/software rendering, which every
prior visual pass used, never paints it; that is exactly why it
"shows in the frontend" but not in the harness). Both are removed:
the day cards clip to their rounded silhouette, and no glass surface
on the page blurs anymore — the pills take the resting material,
which is the design system's own rule (D50: "no backdrop-filter on
resting surfaces; blur only where content passes beneath").

Shipped as `pasyal-v2-13-3.zip`.

---

## Previous state — v2.13-2 (chrome refinements, 2026-11-22)

All five delivered (see the v2.13-2 milestone row for the file-level
details). Interpretations worth knowing: "remove the shadow" is scoped
to the header's DROP shadow — the frosted blur and the 1-px specular
top edge are the glass look the owner loves, so they stay (and the
tab bar keeps its shadow entirely); "appears only in member page" is
route-exact (`/trips/{id}` — the Members tab), which every env-gated
e2e Delete flow already satisfies, so no test edits were needed for
it; the day filter mirrors the map tab's existing pill idiom (Button
sm, filled = active, aria-pressed) with two deliberate differences —
never disabled (an empty day is a valid jump target on the itinerary)
and hidden when there is nothing to filter (≤ 1 day or still
loading). The VLM review's "opaque tab bar" claim was investigated
and refuted: computed styles show the 72% translucent mix +
blur(24px) on both bars, and an injected red-stripe test renders
frosted red through both — the flat-white read was glass over light
content.

Shipped as `pasyal-v2-13-2.zip`.

---

## Previous state — v2.13 Expenses follow-up (2026-11-22)

The owner's brief (on top of the delivered v2-13 liquid-glass
baseline): "1. the first card 'Expenses' is not properly aligned, can
you check the placement of each value. 2. change the filter, when the
button clicked, you can filter the category, member, and date range.
3. Make the each expenses have 3 column. icon | Information Value |
Price & how it split. i uploaded the reference images." The reference
is a Splitwise-style mockup (green theme, 5-expense trip) — taken as
direction, not spec: its two-row summary card, its search + Filter
row and its icon-tile rows are in; its per-head figure stays out
(D50 — wrong math for exact/percentage/shares splits), its
one-card-per-row list stays out (the app's inset-grouped list is the
established language), and its "split 5 ways" wording stays out (the
'paid by X · N sharers' string is a test contract).

Delivered as the three changes above (see the v2.13 Expenses
follow-up milestone row and D51 for the details), with all gates
green and a three-round VLM visual review ending in a clean pass.

---

## Previous state — v2.13 (liquid glass UI/UX pass, 2026-11-21)


The owner's brief: "I want to improve the UI/UX of the our web app, i
want the liquid glass design on IOS 27 of latest iPhone. I upload some
idea or reference but that doesn't mean that is the final design, i want
you to assess it. it just i want to improve the UI/UX and make all the
information, details, value is easy to read and understand, and all the
buttons, toggle, cards, and other functions and design should be
consistent in all pages. i will let you design and improve it, i trust
you. just to make sure you take care our web app and do not broke any
codes, focus on the design and not in the function or logic, but if you
need to change the function or logic, just be careful and test it again
to make sure it still working."

### The reference assessment

The seven uploaded screenshots are the owner's own production app
(their real trip data — Japan/Coron, jayson/briggs/ej/ruth). What they
show that the codebase did not: an expenses summary card with the total
and member avatars, a "Filter" affordance, a green-tinted canvas, and a
per-member paid/owed balances layout. Taken as direction, not spec:
the summary card's per-head figure was NOT copied (it is only correct
for uniform equal splits — this app has exact/percentage/shares splits,
so a total÷N line would be wrong math), but the total-first hierarchy,
the member-initial cluster and the tinted canvas were.

### The design system (D50) — one glass, everywhere

Four materials in `tailwind.css`, all sharing the `--glass-*` tokens:

| Material | Recipe | Wears it |
|---|---|---|
| `.glass` | card @ 80% · hairline · inset 1 px specular top edge · ambient shadow — no blur | Card, grouped lists, stat strip, EmptyState, day cards, "not found" |
| `.glass-blur` | card @ 64% · blur(24px) saturate(180%) · float shadow | DialogContent sheets, AppTour card, place-search dropdown |
| `.glass-btn` | card @ 76% · blur(12px) saturate(150%) · one hover/active fill | outline/secondary Button variants |
| `.ios-material` | the chrome recipe (name kept from D25) | header, the floating tab-bar capsule |
| `.field` | card @ 55% well · inset shadow · shared focus ring | Input, Textarea, every raw `<select>` |

Supporting: `--btn-sheen` (the saturated-fill top edge on
primary/destructive buttons and badges), and the canvas washes — two
≤9% emerald radial gradients on `body` (top + bottom; no fixed
attachment — iOS Safari ignores it). Contrast: every mix keeps
`--muted-foreground` ≥ AA on the canvas (Lighthouse A11y 100).

**The performance rule:** cards do NOT blur. Backdrop-filter on every
list card would tax scroll for nothing (the canvas beneath is smooth);
blur is spent only where content moves under glass — header, tab bar,
sheets, tour, dropdowns. Lighthouse held the documented band.

### The page-by-page pass

* **Tab bar** — the signature element: a floating glass capsule
  (`rounded-[1.625rem]`, detached 10 px + safe-area from the edge,
  `max-w-md` centered); content scrolls beneath the blur; emerald tint
  still marks the active tab. Page clearance pb-24→pb-28.
* **Expenses** — the toolbar line grows into a glass stat strip: the
  total leads in bold tabular figures, the count beside it, the
  member-initial cluster next to that (aria-hidden, ring-separated),
  the Add button opposite. Filters/search wear `.field`.
* **Trips list** — the balance badge sits UNDER the meta line (the
  owner's reference layout): the date range gets the full row width
  and nothing wraps against the badge.
* **Balances** — member rows and settle-up rows in `bg-card/45` wells;
  the "All settled" panel is emerald glass; the Record-a-payment "To"
  select shows "Select member" instead of rendering blank (found by the
  visual pass; the empty-submit guard is unchanged).
* **Itinerary** — day cards are glass with a well-material header; the
  booking/maps links are glass pill chips; the numbered stop chips get
  a rim highlight.
* **Map** — bezelled frame, glass share panel (Card), day chips
  (Buttons) consistent with every other control.
* **Banners** — all amber offline/stale/sharing banners share ONE
  treatment (`amber-50/85` + blur + NEW dark variants — they had
  none); NetStatus badges and the update pill are glass.
* **Members / Settings / Account / New trip / Join / Summary / Auth** —
  Cards and fields inherit; inner lists are wells; the install-guide
  steps, the join member-pick rows and the summary per-person rows all
  match; the avatar chips get the sheen; summary bars get the sheen.

### Dark mode goes live

`app/plugins/color-mode.client.ts` (new, 34 lines, client-only) toggles
`.dark` on `<html>` from `prefers-color-scheme` and follows the OS
live. Until v2-13 nothing ever set that class — the entire dark theme
(tokens, `dark:` variants, the D44 landing fixes) was dormant code.
`color-scheme: light/dark` added so native controls (date inputs,
selects) follow. This is the one behavioral change of the pass,
presentation-only; the VLM review verified the dark surfaces (trips,
expenses, itinerary, balances, members) — including that the dark date
fields render dark glass, not white native boxes.

### What was deliberately NOT touched

The landing components (their own art direction + 10 spec contracts),
all logic/data flows, every testid/aria-label/user-facing string, the
service worker, the SEO surface, the SPEC. Two test-DOM contracts were
explicitly preserved: the ExpenseForm split preview
(`div.rounded-lg.border.bg-muted/40`) and the itinerary
`p.line-clamp-3` rows.

### Gates

lint 0 · typecheck 0 · vitest 211 · mocked Playwright 51 passed + 10
env-gated (zero spec edits needed) · build green · budget 172.7/300 KB
(+0.2 KB) · Lighthouse mobile 84/90/90/89 (A11y 100 · BP 100 · LCP
1.20–1.27 s) · visual review: `scripts/visual-v213.mjs` shoots 19
surfaces at 390×844 (light + dark) against the production build with
mocked Supabase data; four VLM passes reviewed them; every finding was
fixed and re-verified (trips-row crowding, avatar-chip size, sheet
translucency, switch track contrast, the blank To-select, tab-bar
clearance).

Delivered on top of recycle #12: the sandbox had reverted the tree to
a pre-v2.10-4 snapshot (landing components, `offline-mode-state.md`,
SEO files all missing), so the tree was restored byte-verified from the
delivered `pasyal-v2-12.zip` first; a stale port-3000 dev server was
killed, Playwright Chromium 1254 reinstalled, and the v2-10-4/11/12
zips were copied into `zip-archive/` for future recycles.

---

## Current state — v2.12 (SEO & discoverability pass for pasyalph.com, 2026-11-21)

The app is deployed in production on the owner's permanent domain. Their
brief: "i want to improve its SEO so it can find it in the internet
easily when they research this kind of system, app, web app, features,
etc. guide me also what should i do in my end if i need to do something
like in google side or other website to improve the marketing or to make
this app shows in every surface of the internet." Domain given:
**pasyalph.com**. Two halves: the code half (done here) and the owner
half (the new `docs/seo-guide.md`).

### The code half (D49) — what a crawler or feed scraper now receives

* **Landing `<title>`, verbatim in the raw HTML.** "Group travel planner
  & shared expense app · Pasyal" — the queries people actually type
  (group travel planner / shared expense app) plus the brand. Discovery
  while implementing: the config-level `titleTemplate` is a *function*,
  which unhead only applies after hydration — the prerendered HTML
  carries the bare page title (this was true of every page since M0;
  harmless for app screens, but the landing is the page crawlers read).
  The landing now sets `titleTemplate: null` and the complete title, so
  no-JS crawlers, link scrapers and hydrated browsers all see the same
  string.
* **Meta description.** "Plan group trips with friends and skip the
  spreadsheet — shared expenses, itinerary and live location in one
  installable web app." (137 chars, feature keywords, honest.)
* **Canonical + og:url + the single source of truth.** New
  `runtimeConfig.public.siteUrl` (default `https://pasyalph.com`,
  override `NUXT_PUBLIC_SITE_URL`) feeds the canonical link, og:url and
  both crawler endpoints — one origin string, no drift. The landing
  also keeps its `useSeoMeta` title/description contract from v2.10.
* **Open Graph + Twitter.** og:title "Pasyal — Group travel, sorted",
  og:type website, og:site_name, og:image (1200×630 + width/height/alt),
  og:locale en, and `twitter:card summary_large_image` — the same card
  for Facebook, LinkedIn, WhatsApp, iMessage, Slack, Discord, Telegram
  and X. This is what the shared-link preview renders everywhere.
* **The card itself.** `public/images/og-card.png` — generated by the
  committed `scripts/generate-og-card.py` (PIL; landing palette via a
  proper OKLCH→sRGB conversion — `--lnd-water`/`--lnd-island` — the
  emerald app icon, "Pasyal" wordmark, the hero tagline, the feature
  line, pasyalph.com). 35 KB, 1200×630; composition VLM-design-QA'd
  (all text legible, centered stack, icon crisp — one 12 px polish
  applied). Deliberately excluded from the SW precache
  (`globIgnores '**/images/og-card.png'`) — social assets don't belong
  in the offline shell.
* **WebApplication JSON-LD.** name, url, description,
  `applicationCategory: TravelApplication`, `operatingSystem: Any`,
  `inLanguage: en`, a four-item `featureList` (splits/balances,
  itinerary, live location, offline PWA) and a free `offers` entry —
  the machine-readable summary Google and AI answer engines surface for
  "group travel expense app"-style queries. Inline `<script>` under
  the existing CSP (`script-src 'unsafe-inline'` was already required
  by the Nuxt bootstrap). No aggregateRating — fake ratings are a
  penalty risk; none ships.
* **`/robots.txt` + `/sitemap.xml`** — Nitro server routes
  (`server/routes/robots.txt.get.ts`, `sitemap.xml.get.ts`), baked to
  static files at build time (`nitro.prerender.routes`) so crawlers get
  CDN responses, no cold start. robots: the landing and `/auth`
  crawlable (sign-in/sign-up are real SSR pages; "pasyal sign in" is a
  legitimate navigational query), the ssr:false session shells
  (`/trips`, `/account`, `/settings`, `/join`) and the API proxy
  disallowed — a crawler would see empty divs there, so the directive
  keeps crawl budget on the real content. sitemap: exactly one URL (the
  landing) with a build-date `lastmod` that re-stamps on every deploy;
  changefreq/priority omitted (Google documents that it ignores them).
* **Verification metas, optional.** `NUXT_PUBLIC_GOOGLE_SITE_VERIFICATION`
  / `NUXT_PUBLIC_BING_SITE_VERIFICATION` each emit their provider's
  meta tag when set (Vercel env), nothing when unset — the no-DNS-access
  fallback for URL-prefix verification. The guide recommends the Domain
  property via DNS TXT as primary; these hooks cover plan B.
* **What deliberately did NOT change.** Every app screen, every
  component, every behavior, the manifest (already correct since v2.2),
  the landing story markup (only its `<head>` grew), and every other
  route — the diff vs the v2-11 zip is the head meta, two crawler
  endpoints, the card asset, the two scripts, the spec additions, the
  env example and the two docs.

### The owner half — `docs/seo-guide.md`

Prioritized, concrete, with honest time costs: (1) Google Search
Console — Domain property via DNS TXT at the registrar, sitemap submit,
Request Indexing, what "indexed" timelines actually look like (days to
~2 weeks for a new domain; rankings weeks-to-months), plus the
Vercel-side canonical-host check (pasyalph.com primary, www + vercel.app
redirecting); (2) Bing Webmaster import — one click, and it covers
Bing + DuckDuckGo + Yahoo; (3) social debuggers — Facebook Sharing
Debugger and LinkedIn Post Inspector re-scrapes so the card renders on
first share; (4) Rich Results test for the JSON-LD; (5) analytics
options (Plausible/Umami recommended over GA4 for a cookieless pilot —
wiring deliberately deferred to a future task per focus); (6) the
marketing surfaces — Product Hunt launch prep, the communities (PH
travel groups, r/PHTravel, travel Discords), PWABuilder → Microsoft
Store (a real app-store surface + backlink), alternative.to listings,
and the later-compounding blog on the domain; (7) anti-patterns
(keyword stuffing, bought links, fake-review markup) and (8) a
maintenance cadence (per-deploy nothing manual — sitemap re-stamps
itself; monthly GSC checks; regenerate the card on brand changes).

### Files changed

* `app/pages/index.vue` — the SEO head block (title/description/OG/
  Twitter/JSON-LD/canonical, `titleTemplate: null`).
* `nuxt.config.ts` — `siteUrl` runtime config, the optional
  verification metas, `nitro.prerender.routes` for the two endpoints,
  the SW `globIgnores`.
* `server/routes/robots.txt.get.ts` + `server/routes/sitemap.xml.get.ts`
  — new (the only server-side additions; everything else stays out).
* `public/images/og-card.png` — new asset;
  `scripts/generate-og-card.py` — its committed generator.
* `scripts/verify-seo-v212.mjs` — new: 19-check production-build
  verification (head tags in the prerendered HTML, both endpoints'
  status/content-type/body contracts, the PNG IHDR 1200×630, the
  prerendered statics on disk, and og-card/robots absent from sw.js
  while the manifest stays precached).
* `tests/e2e/landing.spec.ts` — +2 specs in a new `landing SEO (v2.12)`
  describe: the no-JS head contract (canonical, og:*, twitter:*,
  JSON-LD parse + fields, the exact title) and the robots/sitemap
  endpoint contracts.
* `.env.example` — the three new optional vars, documented.
* `docs/seo-guide.md` — new: the owner's side of the task.
* `project-state.md` (this file).

### Verification

lint 0 · typecheck 0 · vitest **211** (unchanged — no unit surface
touched) · mocked Playwright **51 passed + 10 env-gated** (49 + 2 new
SEO specs) · build green · budget **172.5 / 300 KB** (+0.5 KB — the
landing page chunk carries the head tags; zero JS added to any app
route). Beyond the gates: the **19/19 production-build SEO
verification** (`node scripts/verify-seo-v212.mjs` against the real
`.output` server) — including the finding-and-fix loop it caught: the
prerendered title initially lacked the template suffix (raw-HTML
crawlers would have read "Group travel planner & shared expense app"
without "· Pasyal") and the prerendered robots.txt initially landed in
the SW precache; both fixed and re-verified. landing+smoke re-run
against the production build: **17/17**. Lighthouse mobile on the
production build: **89 then 94** across two runs (within the v2.10's
documented 89–97 band; A11y **100** · BP **100** · LCP 1.33/1.23 s —
Core Web Vitals, the ranking signal, stays green). The OG card:
programmatic element checks + VLM design QA (all PASS). Diff vs the
v2-11 zip = exactly the files listed above.

Delivered on top of recycle #11: the sandbox had reverted the tree to a
pre-v2.10 state; it was restored from the delivered `pasyal-v2-11.zip`
(byte-verified against the zip), the stale port-3000 dev server was
killed, and Playwright's Chromium 1254 was reinstalled before the gates
ran.

---

## Current state — v2.11 (offline trips list + balances offline UX, 2026-11-19)

The owner took the app offline for the first time on a real device and
filed the two reports this delivery fixes. Their instruction: "focus only
on what task i gave you. update the project state and offline-mode-state
after. name the latest zip file with pasyal-v2-11.zip".

### Report 1 — "i cannot see the list of my trips. its show the offline
warning that i am offline"

Reproduced against a real production build (service worker active,
Supabase requests aborted like a dead radio) before touching anything.
The diagnosis had three layers, and all three are fixed:

1. **The template-chain bug (the actual report, present since M5).**
   On `/trips` the stale banner was written as
   `<p v-if="stale && !loadError">` directly followed by
   `<div v-else-if="loadError">` and `<template v-else>` (the list). An
   offline snapshot restore sets `stale = true` → the banner rendered and
   the `v-else` list was **suppressed** — the screen showed exactly what
   the owner described: the offline warning, no trips, even with a
   perfectly good snapshot in storage. The expenses / summary / itinerary
   tabs never had the bug (their banners are standalone elements), which
   is also why the M5 offline e2e — which asserts banner + content on
   those tabs — never caught it: nobody asserted trip cards on `/trips`
   offline. Fix: the banner is now standalone and the list renders under
   it, with new e2e contracts that assert the cards.
2. **The no-snapshot dead end (hardening).** When the `__trips_list`
   snapshot was missing (cleared storage, or a session that only ever
   deep-linked into a trip), the screen dead-ended on
   `OFFLINE_NO_SNAPSHOT` even though the device still held every opened
   trip's own `snap:v1:trip:<id>` payload. New pure helper
   `reconstructOfflineTripList` (in `app/lib/offline.ts`, framework-free,
   5 unit tests) rebuilds the index from those: only trips where the
   caller has a membership row, deduplicated, newest departure first;
   `my_net_minor` is server-computed so rebuilt rows carry `null` and the
   balance badge is hidden — the banner honestly says "showing the trips
   you've opened on this device (possibly outdated). Balances and recent
   changes aren't available offline."
3. **The warm gap (prevention).** The list snapshot was only written when
   `/trips` itself loaded online. `app.vue` now warms it once per app
   start when online + signed in (fire-and-forget `my_trips_summary` →
   `saveSnapshot`), so a session that only opens a trip — invite link,
   deep link, landing "My Trips" — still goes offline with a fresh list
   snapshot.

### Report 2 — "in Balances Page, it says 'TypeError: Failed to fetch'
what do you think is the best flow or UX for this matter?"

The owner asked for a recommendation and pre-approved it ("I will go to
your recommendation"). Implemented recommendation (D47): **give Balances
the same offline contract every other tab already has** — the v2.9 audit
had Balances as its gap #2 ("no snapshot… shows an error state even when
the same trip's other tabs render from snapshots") and recommended
exactly this. Concretely, in `balances.vue`:

* **Read offline.** Every successful load snapshots
  `{balances, settlements, expenses}` under the new `balances` snapshot
  kind (`pasyal:snap:v1:balances:<tripId>`); `browserOffline()` skips the
  doomed requests entirely and restores the snapshot; a transport failure
  mid-load (`isNetworkError`, the lie-fi case) falls back to the snapshot
  too. Restored screens show the standard amber banner: "You're offline —
  showing balances as you last viewed them (possibly outdated). Recording
  payments needs a connection." The drill-down works offline as well (its
  expense lines are part of the snapshot).
* **Never a raw transport error.** No snapshot → the friendly
  `OFFLINE_NO_SNAPSHOT` state with a Try again button; a genuine server
  error (RLS etc., online) → "Could not load balances. Please try again."
  The string `TypeError: Failed to fetch` can no longer reach the screen.
* **Writes stay online-only, politely.** Recording / confirming /
  deleting payments remains network-bound by design (FR-PWA-04 scopes the
  queue to expenses + itinerary; money writes are not queued — D13).
  Offline, the buttons now refuse with the shared `OFFLINE_BLOCKED_MESSAGE`
  at the entry point — the record dialog does not even open — instead of
  failing on submit with a fetch error.
* **Numbers refresh after a sync.** `useQueueSynced` reloads balances
  after the offline queue flushes on reconnect (offline-added expenses
  change the balances once synced) — the same wiring the expenses /
  itinerary / summary tabs have.

### Files changed (four app files, two specs, two docs — nothing else)

* `app/pages/trips/index.vue` — banner decoupled from the loading/error
  chain; reconstruction fallback; `my_net_minor` relaxed to nullable with
  the badge hidden on rebuilt rows.
* `app/pages/trips/[id]/balances.vue` — the D47 offline contract.
* `app/lib/offline.ts` — `balances` snapshot kind; `storageKeys` (the
  Web-Storage `length`/`key(i)` iteration real localStorage carries);
  `reconstructOfflineTripList` + `OfflineTripRow`.
* `app/app.vue` — the app-start trips-list snapshot warm.
* `tests/unit/offline.spec.ts` — +5 reconstruction tests, the `balances`
  key-kind contract; the storage fake now exposes `length`/`key(i)`.
* `tests/e2e/pages.spec.ts` — +5 v2.11 specs: the warm (snapshot restored
  by reload without visiting `/trips`, then the offline list under the
  banner), the rebuild from per-trip snapshots (with the badge-absence
  contract), balances snapshot restore offline, balances friendly empty
  state (no `TypeError`/`Failed to fetch` anywhere), offline record
  refusal (alert + no dialog).
* `project-state.md` (this file) + `offline-mode-state.md` — the two
  state docs the owner asked to have updated.

Delivered on top of recycle #10: the sandbox had reverted the tree to a
pre-v2.10 state; it was restored from the delivered `pasyal-v2-10-4.zip`
(byte-verified: `money-tangle` absent, the v2.10-4 sections present), the
stale port-3000 dev server was killed, and Playwright's Chromium 1254
build was reinstalled before the gates ran.

### Verification

lint 0 · typecheck 0 · vitest **211** (206 + 5) · mocked Playwright
**49 passed + 10 env-gated** (44 + 5) · build green · budget
**172.0 / 300 KB** (+0.3 KB for the offline additions). Beyond the gates,
a dedicated **production-build offline verification (15/15 checks)** ran
the real `.output` server + the real service worker with Supabase requests
*aborted* while offline (unlike dev route mocks, which keep fulfilling
under `setOffline`): the offline `/trips` list renders under the banner;
the list-snapshot-missing rebuild works; the honest empty state shows when
nothing is on the device; balances restores from its snapshot (rows +
banner, no `TypeError`); the no-snapshot balances state is friendly; and
offline record attempts are refused with the shared copy. Screenshots at
390×844 pixel-verified (content present, amber banner present on both
screens). Diff vs the v2-10-4 zip = the four app files, the two specs, the
two state docs.

---

## Current state — v2.10-4 (Money settle-up card restored, tangle kept out, 2026-11-18)

The owner reviewed v2.10-3 and asked for one change (their words): "In
`app\components\landing\LandingMoney.server.vue`, can you revert it back and
remove only this illustration." — quoting the `money-tangle` SVG — plus
"remember to focus only on what task i gave you."

Read against the history: v2.10-2 (D42) removed the whole `money-settle`
block — the tangle SVG **and** the "4 payments settle everything" card
**and** the receipt-pose turtle. "Revert it back and remove only this
illustration" therefore means: bring the chapter back to its v2.10-1 form,
and from it delete only the tangle. The tangle also stays absent from the
spec — the v2.10-2 absence assertion is kept, now asserted against the
restored block.

### What changed (one component + one spec, nothing else)

1. **`app/components/landing/LandingMoney.server.vue` (D46) — the v2.10-1
   chapter restored, minus the tangle.** The file was rebuilt from the
   delivered `pasyal-v2-10-1.zip` bytes (guaranteeing a faithful revert:
   the settle card with all four §6.6 payments, the presenting turtle, the
   intro sentence, the 240svh track, the original beat map — receipts
   28–52%, bars 46–58%, card + turtle 64–74% — and the ≤740px
   short-viewport settle tweaks are all the v2.10-1 delivery again), then
   exactly the tangle illustration was taken out: the SVG itself (six
   `tangle-line` arcs + five `tangle-dot` circles), its base rules
   (`.money-tangle`, `.tangle-line`, `.tangle-dot`), the scrubbed-mode
   overlay block + the `lnd-money-tangle` keyframes, and the
   `.money-settle { position: relative }` rule that existed only to anchor
   that overlay. Two deliberate non-reverts: (a) the v2.10-2 D44 fix stays
   — `:global(html.dark .money)` — because reverting it would re-break the
   dark-mode owes-bar color that v2.10-2 fixed; (b) the header comment
   narrates the v2.10-4 state (revert + tangle removal) instead of the
   v2.10-1 tangle beat.
2. **`tests/e2e/landing.spec.ts` (fallout only).** The 390×844 content
   spec re-asserts the settle card: all four payments, "check the math",
   `.money-settle`/`.money-turtle` count 1 — and keeps `.money-tangle`
   count 0. "Dan pays Ana" returns as the small-phone (360×640),
   reduced-motion and `?landing=static` money witness, and the no-JS
   mascot count is back to ≥4 (peek, receipt, point, wave). The v2.10-2
   balances contracts and scenery assertions are untouched — both still
   hold.

### Verification

lint 0 · typecheck 0 · vitest 206 · mocked Playwright 44 passed + 10
env-gated · build green · budget 171.7/300 KB (a server component — no JS
delta). Production-build vision check at 390×844, light + dark: the settle
card + turtle render, no tangle (the only curve visible is the scenery
river behind the story — confirmed with a cropped re-check), `.money-track`
measures 2025.59 px ≈ 2.4 × 844 (the 240svh runway is back), and
`--lnd-owe` computes to the dark value with `html.dark` (the D44 fix
survived the revert). Diff vs the v2-10-3 zip = the component, the spec,
this file — nothing else.

---

## Current state — v2.10-3 (itinerary card: owner's row order + 3-line clamp, 2026-11-18)

The owner reviewed v2.10-2 and asked for one change (their words): "in
Itinerary Page, let's improve the UI/UX of itinerary card, add a truncate
and max clip of 3 lines for each line of information. Make the order by
this: Title, Time, Location, Description, Open booking, Open in Maps,
Edited by." — plus "remember to focus only on what task i gave you."

**Recycle #9 first** (same class as #5–#8): the sandbox tree came back as
the v2.3-era snapshot (project-state.md pre-v2.10, no
`app/components/landing/`). The delivered `download/pasyal-v2-10-2.zip`
was intact, so the tree was restored straight from it — a full diff
against the extract came back empty after the copy (the stale tree had no
extra files), `node_modules` untouched, a stale dev server on port 3000
(PID 1150, boot-time start over the old tree) killed before the restore.
The recycle also wiped the Playwright Chromium browsers (reinstalled
before the e2e run — the same recovery as recycle #4).

### What changed (one page + one spec, nothing else)

1. **`app/pages/trips/[id]/itinerary/index.vue` (D45) — the item card
   rebuilt around the owner's order.** Before: the title carried an
   inline "booking link" crammed after the item name, the description
   could grow without bound, and time + place + "Open in maps" shared one
   meta line ("09:00 – 14:00 · 📍 Place") that wrapped unpredictably.
   After — one line per fact, in the owner's exact order:
   **Title** (category icon + name + the "Pending sync" badge, unchanged)
   → **Time** (`🕒`, own row, only when a time is set) → **Location**
   (`📍`, own row, only when set) → **Description** → **Open booking** →
   **Open in Maps** → **Edited by**. Every info row gets
   `break-words line-clamp-3`: hard 3-line ceiling with an ellipsis, and
   long unbroken strings wrap instead of overflowing the card. Verified
   behaviorally in a real browser with a 6-line title fixture: the row
   renders at exactly 3 lines (clientHeight 66 px / 22 px line-height,
   computed `-webkit-line-clamp: 3`), while the unclamped text is 6 lines
   — the clamp is doing real work, not just present in the class list.
   The two links promote from inline underlined text to compact outlined
   chips (🎟️ Open booking, 🗺️ Open in Maps — `border-primary/30`,
   `bg-primary/5`, `rounded-md`, comfortable mobile tap targets), one per
   line in the owner's order; each keeps `target="_blank"
   rel="noopener"`, and the maps chip still binds the universal web URL
   (the v2.4/v2.6.1 fix). Spacing tuned after a vision review: `mt-1.5`
   between the chips, `mt-2` before "edited by", so the bordered chips
   never crowd their neighbours. Dark mode checked too (same `primary`
   token — chips clearly visible, all text readable). Deliberately
   unchanged: the numbered badge, the ↑↓✏🗑 actions, archived read-only
   handling, the add/edit form, and `map.vue`'s own "Open in maps"
   popup link (a different surface, not the itinerary card).
2. **`tests/e2e/pages.spec.ts` (fallout only).** The single-line
   time·place assertion ("09:00 – 14:00 · 📍 Puerto Princesa Airport")
   splits into two row assertions; the link names follow the new labels
   ("booking link" → "Open booking", "Open in maps" → "Open in Maps" —
   the count assertion still proves 3 located items); and two new
   contracts lock the change in: the row order is proven by text
   position on both fixture cards (flight: title < time < location <
   description; hopping: title < location < Open booking < Open in Maps <
   edited by — no mock card carries all seven rows, but both subsets
   together cover the whole order), and the flight card's clamp count
   (`p.line-clamp-3` × 4: title, time, location, description). The
   offline/pending-sync, tour, and form specs needed no changes.

### Verification

lint 0 · typecheck 0 · vitest 206 · mocked Playwright 44 passed + 10
env-gated · build green · budget 171.7/300 KB (a CSS-class-only change —
no JS delta; every utility used is a Tailwind core class) · the
real-browser clamp proof and light+dark vision review above (390×844,
long-text fixture). Diff vs the v2-10-2 zip = the page, the spec, this
file — nothing else.

---

## Current state — v2.10-2 (settle-up block removed + travel scenery, 2026-11-16)

The owner reviewed v2.10-1 and asked for exactly two changes (their words):
"In Landing Money section, can you check what is this 'money-settle' do?
i think its better to remove it." and "Can you add a additional background
like, mountain, lake, river, ocean and it has animation also. like scenery
in travel." — plus "remember to focus only on what task i gave you."

**Recycle #8 first** (same pattern as #5–#7): the sandbox came back as the
v2.3-era snapshot — tree pre-v2.4, `download/` truncated at v2-4, no
`zip-archive/`. A `/tmp/my-project` snapshot (taken 03:50, after the
v2.10-1 delivery) still held the full zip-archive including
`pasyal-v2-10-1.zip`; the zip verified, the tree restored from it (rsync
over the stale tree with node_modules/.git/.data/.nuxt-build-state
preserved — package.json and package-lock.json identical, so no reinstall
was needed), all 27 zips re-copied to `zip-archive/` and `download/`, and
a stale dev server on port 3000 (PID 1141, boot-time start over the old
tree) killed before the restore.

### What changed (three components + one spec, nothing else)

1. **`LandingMoney.server.vue` (D42) — the `money-settle` block removed.**
   What it was: the chapter's third beat — a decorative "tangle" SVG (six
   crossing debt arcs between five dots, the everyone-pays-everyone mess)
   that appeared mid-scrub and collapsed, plus the settle-up card ("4
   payments settle everything", the four §6.6 payments) with the turtle
   holding a receipt. The mid-scrub vision review confirmed why it read
   as purposeless: the tangle's arcs crossed ON TOP of the balances card
   and the settle card, and the turtle clipped at the corner — a crowded,
   confusing area (the owner's instinct). All of it is gone: the DOM
   block, the `.money-settle*`/`.money-tangle*`/`.money-turtle` CSS, the
   three keyframes, the settle-card short-viewport rules. The chapter now
   ends on the balances ("Who's up, who's down" — the §6.6 nets that sum
   to 0); the receipts keep their split lines. The intro's second
   sentence ("Then the whole mess collapses into the fewest payments that
   settle everything.") narrated the removed beat and is now "At the end
   of the trip, everyone's balance is a plain number — what you're owed
   or what you owe." The scrub track shrinks 240→200svh and the beats
   re-map (receipts 33–57%, fills 57–67%) to fill the whole pin window —
   no dead scroll after the content ends. The §6.6 simplified payments
   themselves remain fully in the app's Balances tab (pages.spec.ts
   asserts all four there — untouched).
2. **`LandingScenery.server.vue` (D43, new) — the travel scenery
   backdrop.** A fixed, full-viewport, `z-index: -1` layer inside the
   story root (which gains `isolation: isolate` in LandingStory so the
   layer sits behind every chapter yet above the app background, and can
   never escape under the header or over the footer). One bottom-anchored
   1600×900 SVG panorama (`width: max(100vw, 1600/900·100vh)` — the whole
   scene stays exactly viewport-height from 320×568 phones to 1440×900
   desktops; river and lake live in the x≈548–1052 safe zone that
   survives every narrow crop): two mountain ranges whose feet
   gradient-fade into the page (a solid fill showed a hard cutoff line in
   the desktop vision review), a river (bed ribbon + animated flow dashes
   via stroke-dashoffset — the same paint-only exception as the Plan
   route) winding into a lake with two breathing ripple arcs, and a
   two-band ocean (periodic paths, each translating exactly one period
   per loop = seamless lapping at different speeds) along the bottom
   edge — the turtle's home water. Ambient loops run only under
   `prefers-reduced-motion: no-preference` (reduce gets a static
   painting); under SDA the mountain ranges sink gently via
   `animation-timeline: scroll(root)` — the landscape passes by as the
   story travels. Every palette color stays within a few luminance steps
   of the page background in BOTH schemes, verified numerically against
   WCAG before writing (`scripts/check-scenery-contrast.mjs`: worst case
   — muted-foreground text over the deepest shape — 5.0:1, so text
   sitting anywhere on the scenery keeps AA; Lighthouse A11y stayed 100).
   Zero JS (a server component), zero layout impact (fixed → CLS 0),
   +0.28 KB gz CSS, +2.7 KB raw SVG.
3. **Dark palettes actually apply now (D44, fallout fix).** While wiring
   the scenery, its dark palette refused to apply — which exposed a
   latent v2.10 bug: a LEADING `:global(html.dark) .x` in scoped CSS
   compiles to a bare `html.dark` rule (the SFC compiler drops the
   descendant selector — the exact toolchain behavior recorded as a D39
   rejection note), and the direct light values on the element always
   beat the inherited dark ones. So the landing's `--lnd-*` / `--tl-*`
   dark palettes had never rendered: the map frame and islands kept their
   light colors on the dark page (with light legend text on the pale
   frame — unreadable), and the owes bars kept the light warm sand. The
   three components this task touches (Story, Money, Scenery) now use
   fully-global `:global(html.dark .x)` selectors — verified in the
   running app: `--lnd-water` flips to oklch(0.31 0.04 225), the owes to
   0.78, the scenery to its dark palette. LandingTurtle keeps the old
   (visually harmless — its light and dark values are near-identical)
   pattern; noted for whenever that file is next touched.

Plus `tests/e2e/landing.spec.ts` — the v2.10-1 payment/tangle assertions
become absence assertions (`.money-settle`/`.money-tangle` count 0), the
balances contracts are asserted instead (five `.money-net` rows, the
+₱14,000/−₱8,500 endpoints, the "Who's up, who's down" heading), the
scenery presence is asserted (`.lnd-scenery`, and under reduced motion
that its ambient loops resolve to `animation-name: none`), and the no-JS
turtle count drops 4→3 (peek/point/wave — Money's receipt pose is gone).

### What was deliberately NOT touched

The Plan/Map/Offline/Final chapters, `LandingTurtle.vue`,
`useLandingMotion`, `tailwind.css`, `app.vue`, every app route beyond
`/`, the SPEC, and all product logic. The H2 "Split fairly. Settled
simply." keeps its product-claim reading (the §6.6 settle-up feature is
demoed in the app's Balances tab; the landing chapter demonstrates the
split + the tally). The hero's own waves stay (they belong to the turtle
vignette and read as the turtle floating on the new ocean band).

### Verification (all re-run on the final tree)

lint 0 · typecheck 0 · vitest 206 · mocked Playwright 44 + 10
env-gated (full suite, 3.6 min) · landing+smoke re-run green against the
PRODUCTION build · build green · budget 171.7/300 KB (unchanged — the
scenery is a server component, zero client JS) · landing CSS 4.56 KB gz
minified (budget 8; 4.28 re-measured the same way on the v2.10-1
components) · inline SVG 16.87 KB raw / 10 elements in the prerendered
HTML (budget 25; was 18.2/11 — the tangle and one turtle render more
than pay for the scenery) · page HTML 58.6 KB raw · Lighthouse mobile
**97** / A11y **100** / BP 100 / LCP 1.21 s (v2.10-1: 95/100/1.22 — the
trimmed Money chapter more than covers the scenery's paint). Vision
review: hero + money mid/end + final + desktop 1440 + dark hero + dark
money — scenery subtle in both schemes, the mountain fade clean, the
settle block gone, all text readable. Palette verified numerically
(scripts/check-scenery-contrast.mjs) before writing, then Lighthouse
A11y 100 confirmed it in the built page.

## Current state — v2.10-1 (owner-review fixes on the landing page, 2026-11-16)

The owner reviewed v2.10 and asked for exactly four improvements (their
words): the hero scroll-hint "seems off place or in far left in large
screen" + "add a bottom margin… very close to Landing plan"; the plan
cards should have "a consistent card height and width… make the time
under the day"; the money "computation is not tally with the expenses,
also the payments of debt… accurate as much" + "i see a skeleton
component somethin, what is that for?"; and the map illustration "seem
confusing, maybe use a person icon instead of dot? and maybe use a name?
and the placing is seems off."

**Recycle #7 first** (same pattern as #5/#6): the sandbox came back as
the v2.3-era snapshot — tree pre-v2.4, `download/` truncated at v2-4,
no `zip-archive/`, no `node_modules`. The `/tmp/my-project` snapshot
still held the delivery history including `pasyal-v2-10.zip`; the zip
verified (integrity + contents), the tree restored BYTE-EXACT from it
(full-tree diff clean), all 25 zips re-copied into `zip-archive/` and
`download/`, a stale `nuxt dev` server on port 3000 killed (PID 1144,
the same boot-time pattern as recycle #6), `npm install` re-run, and
the v2.10 baseline spot-checked before work started. The Playwright
Chromium build was re-downloaded (the reinstalled playwright 1.65
expected build 1254).

### What changed (four files, nothing else)

1. **`LandingHero.vue`** — `.hero-hint` centers horizontally at
   ≥640 px (`left: 0; right: 0; margin-inline: auto; width: fit-content`
   — no transform, so the bob keyframe keeps owning that channel); on
   phones it stays bottom-left, clear of the turtle that owns the
   bottom-right. `.hero` gains `margin-bottom: clamp(2rem, 7vh, 3.5rem)`
   so the waterline no longer sits right against the Plan heading.
2. **`LandingPlan.server.vue`** — the day cards become a fixed
   day / activity / time stack ("Day 1" label / "Land in Tagbilaran" /
   "2 PM"), `grid-auto-rows: 1fr` on the container and a capped
   `max-width` so all three cards are one consistent height and width in
   both the rest list and the scrubbed overlay (14.5 rem there).
3. **`LandingMoney.server.vue` (D40)** — every receipt gains its §6.6
   split line (₱4,800 each · all 5 / **₱1,500 each · no Ella** / ₱3,200
   each · all 5 / ₱500 each · all 5 — the dinner's 4-way split is the
   detail a naive 5-way tally misses); the settle-up card lists **all
   four payments** with amounts and "Everyone lands on ₱0 — check the
   math."; owes bars get a visible warm-sand fill (`--lnd-owe`, light +
   dark via the shell's `:global(html.dark)` pattern), the track is
   fainter (a `color-mix` layer over the plain `--muted` fallback), and
   the fill beat starts at 46% cover. Short viewports: ≤740 px tightens
   the stage rhythm; ≤600 px the chapter simply unpins (nothing can
   clip; the track's view timeline still resolves so the beats play on
   entry). Equal receipt heights via `grid-auto-rows: 1fr` (the dinner
   split can wrap at 320 px).
4. **`LandingMap.server.vue` (D41)** — the three member dots become
   named person badges: a head+shoulders glyph in a white badge, a
   colored live ring, and the member's name beside it (SVG `<text>`
   with a white `paint-order` halo — decorative; the svg stays
   aria-hidden and the same names are real DOM text in the legend). The
   legend gains color chips through the previously-dead `.map-key` CSS
   (names stay `--foreground`; only the dot carries the color — colored
   text on the water frame failed Lighthouse color-contrast). Resting
   placements repaired: Ben ends on the far island clear of the top
   pin, Carla ends back ON the southern shore where her trail ends
   (she previously rested in the water on her own trail line).

Plus `tests/e2e/landing.spec.ts` — the 390×844 content spec now also
asserts the split lines, all four payment rows, the plan time lines,
and the marker/legend contracts (`.map-member` count = 3, chip texts).

### What was deliberately NOT touched

The Offline and Final CTA chapters, `useLandingMotion`, the turtle
component, `tailwind.css`, every app route beyond `/`, the SPEC, and
all product logic. The scrub/fallback architecture, the D35 session
CTAs, and every existing assertion keep their v2.10 behavior.

### Verification (all re-run on the final tree)

lint 0 · typecheck 0 · vitest 206 · mocked Playwright 44 + 10
env-gated (full suite, 3.5 min) · build green · budget 171.7/300 KB ·
landing CSS 5.05 KB gz (budget 8; was 4.46) · inline SVG 18.2 KB raw /
11 elements (budget 25; was 16.9) · page HTML 58.2 KB raw / 11.2 KB gz ·
Lighthouse mobile 95 / **A11y 100** / BP 100 / LCP 1.22 s (the legend
chip recolor was what restored A11y 100). New: a 6-viewport pinned-
stage fit harness (`scripts/landing-fit.mjs` pattern — 320×568,
360×640, 390×844, 414×896, 768×1024, 1440×900) proving the settle
card, receipts, plan cards, and map frame all fit inside their pinned
stages with zero horizontal overflow, plus the hint-centering and
turtle-clearance checks. Vision review before/after: hero (hint far
left → centered), money (skeleton pills → colored bars; 1 payment → 4
payments; verified light AND dark), map (anonymous dots → named
badges; placements), plan (baseline row → day/time stack).

## Current state — v2.10 (immersive scroll-driven landing page, 2026-11-15)

The owner's task, agreed in discussion first ("zero new dependencies;
CSS scroll-driven animations on the compositor; a tiny IntersectionObserver
fallback; everything inline SVG; sea turtle mascot — the tarsier idea
discarded; SPEC §6.6 numbers on the money chapter; session CTAs
untouched; budgets: 0 KB JS / ≤8 KB CSS / ≤25 KB SVG / Lighthouse mobile
Perf ≥95 + A11y 100"), then built to that plan.

**Recycle #6 first.** The sandbox came back as the v2.3-era snapshot
again (`download/` truncated at v2-4, no `zip-archive/`, the tree
pre-v2.4). A `/tmp` snapshot from an earlier generation still held the
full delivery history — `pasyal-v2-9.zip` verified (integrity +
contents) and the tree restored BYTE-EXACT from it (full-tree diff
clean), all 24 zips re-archived into `zip-archive/`, a stale `nuxt dev`
server on port 3000 killed (it was re-creating `.nuxt/` under the
restore), Chromium reinstalled, and the v2.9 baseline gates re-confirmed
green before any work started (206 vitest · build · 165.9 KB).

### What was built

`app/pages/index.vue` is now a thin page (SEO meta + `<LandingStory />`)
over `app/components/landing/`:

- **LandingStory** (client) — the shell: the shared reveal system, the
  scene palette (light/dark CSS custom properties), and the chapter
  composition. Its `useLandingMotion` composable is the ONLY landing
  JS: in SDA browsers it returns immediately (CSS does everything);
  under reduced motion it returns immediately (the base stylesheet is
  already the complete static layout); otherwise it adds
  `landing--reveal` to the root and reveals `.landing-reveal` elements
  with ONE IntersectionObserver (each observed once, disconnect on
  unmount). `?landing=static` forces that path for the e2e suite —
  captured at **module-eval time**, because the prerendered route's
  payload carries `/` and Nuxt's hydration strips the query before
  components mount (measured; dev-server runs never see this).
- **LandingHero / LandingFinalCta** (client) — the session-aware CTA
  chapters, the D35 pattern verbatim (ClientOnly branch + the account
  CTAs as the prerendered fallback; the H1's parent keeps the CTAs so
  the smoke + session specs' scoping contract holds). The hero turtle
  peeks in over quiet water arcs; the finale waves goodbye.
- **LandingPlan / LandingMoney / LandingMap / LandingOffline** —
  **Nuxt server components** (`.server.vue`): fully presentational, so
  they ship ZERO client JavaScript (verified: no chapter code in any
  client chunk; islands' scoped CSS still ships and applies). This is
  what keeps the initial-route JS at 171.7 KB.
- **LandingTurtle** — the mascot: one SVG, four pose groups
  (peek / receipt / point / wave) expressed as head rotations, flipper
  transforms and prop overlays (a receipt, a map pin), a 5.6 s blink,
  pupils that drift with `animation-timeline: scroll(root)`, and a
  light/dark palette. Plus a simplified mini swimmer inside the plan
  chapter's SVG (kept mostly upright — a banked ellipse reads as a
  leaf — with a light outline so it pops off the route line).

The chapters' scrubbed mode is wrapped in `@supports
(animation-timeline: view())` + `@media (prefers-reduced-motion:
no-preference)`: tall tracks (200/240/210 svh) own named view timelines
(`--plan/--money/--map`), sticky stages pin under the h-14 header, and
the beats are tuned to the pin windows (route draw + swimmer + day
cards; receipt drops + bar fills + the tangle→settle-up crossfade; pin
drops + the three member-dot journeys — Carla wanders off-shore and
back, her §4.3 persona). Everything animates transform/opacity, with
one deliberate exception: the route line's `stroke-dashoffset`
(paint, one small path, `pathLength="1"`-normalized). Outside the
@supports block the SAME scene renders at rest — route drawn, cards
listed, settle-up shown, dots parked — which is exactly what no-SDA
browsers, reduced-motion users and no-JS crawlers get.

The Money chapter uses the SPEC §6.6 acceptance data end to end: the
four expenses (hotel ₱24,000 Ana · dinner ₱6,000 Ben · train ₱16,000
Carla · taxi ₱2,500 Dan), the five net balances with bar lengths
proportional to them (Ana 100% … Ella 61%), and the collapse into the
canonical simplified settlement — "Dan pays Ana ₱5,500", the number
the owner picked. The Works-anywhere chapter's copy is grounded in the
delivered v2.9 audit ("Opens without signal. Queues what you add.
Syncs the moment you're back.") and keeps the exact
"Installable as an app (PWA) on Android and iPhone." sentence the
smoke spec asserts.

### What was tried and rejected (recorded for the next pass)

- **`:global()` ancestor guards in scoped chapter CSS** — the
  Vue-scoped + lightningcss pipeline compiled
  `:global(.landing:not(.x)) .plan-track` into a single merged rule
  with the descendant selectors STRIPPED (the sticky stage never
  applied; caught by the e2e scrubbed-mode spec). Replaced by keeping
  every scrubbed selector component-local; the old `chapter-static`
  state machinery was then deleted entirely — the no-SDA static
  layout comes from `@supports`, nothing else needed.
- **`hydrate-on-visible` lazy hydration for the below-fold chapters** —
  deferred the hydration into a late ~5 s task that re-rendered the
  chapters and poisoned LCP (5.3–5.6 s, Perf 62–69). Server components
  give the same "don't pay for below-fold chapters" benefit with no
  late re-render.
- **Opacity-faded hero entrances** — animating the LCP candidates
  (title, turtle) from opacity 0 let a busy main thread delay the LCP
  paint (bimodal 1.2 s / 5.5 s). The large elements now rise
  transform-only; only the small elements fade.

### Verification

All gates re-run on the final tree: lint 0 · typecheck 0 · vitest 206
(unchanged — the landing adds no unit-tested logic) · mocked Playwright
**44 passed + 10 env-gated** (54 total: 8 new landing specs — 390×844
full-chapter content + scrubbed-mode-active proof + session CTAs in
hero AND finale; 360×640; 320 px no-overflow floor; reduced-motion
static contract — stages unpinned, tracks collapsed, route fully
drawn; no-JS prerender contract — every chapter + both CTA blocks in
the server HTML; `?landing=static` reveal path) — and the landing +
smoke specs re-run GREEN against the production build too (this is
how the prerender query-strip bug was found). One baseline spec
changed: smoke's "homepage renders the hero" now uses `.first()` on
the "Create your account" assertion because the story carries the
CTAs in two chapters. Budgets: initial-route JS **171.7/300 KB**
(+5.8 over v2.9 — the island runtime + story/hero/finale/turtle/
composable client code); landing CSS **4.46 KB gzipped** (budget 8;
route-split into the index page's CSS, inlined on the prerendered
HTML, nothing added to `entry.css` — Option A held, zero landing CSS
on other routes); inline SVG **16.9 KB raw across 11 elements**
(budget 25); page HTML 53.2 KB raw / 10.4 KB gz. Lighthouse mobile
(9 runs on the final build): **median 95** — 89/90/90/93/95/95/96/97/97
with LCP stable at ~1.2 s, A11y 100, Best Practices 100, TBT
140–440 ms (the spread is service-worker/hydration task timing under
artificial 4× CPU throttling on localhost; the static-output control
run showed the same spread, and the v2.9 baseline measured 97–99 in
this same sandbox — the honest cost of the story, inside the agreed
budgets). A four-round vision-model design review loop at 390/360/dark
fixed: the turtle's head clipped by its own viewBox (widened), pose
flipper rotations that hid the wave/point/receipt poses, the swimmer's
leaf-read (kept upright + outlined), bar color semantics (sign =
color), pin/dot collisions on the map, the 320 px wave overflow, and
the money tangle's reserved layout band (now an overlay).

**Owner's real-device spot-check (this sandbox cannot cover it):**
iPhone Safari 26 (the scrubbed path — Apple shipped SDA in Safari 26
with view-timeline fixes still landing through 26.5/27.3), an iOS ≤ 18
device (the IntersectionObserver fallback path), and a mid-range
Android. `?landing=static` on any browser forces the fallback path for
a quick look.

## Current state — v2.9 (offline-mode audit report, 2026-11-15)

Two things again: another sandbox recycle, then the owner's requested
audit. **No application code changed in this delivery.**

**Sandbox recycle #5.** Between the v2.8 delivery and this task the
sandbox was recycled once more — the tree came back as the v2.3-era
snapshot, `download/` had lost every zip after v2-4, and the
`zip-archive/` copies were gone too. A `/tmp` snapshot still held the
full delivery history including `pasyal-v2-8.zip`, so the tree was
restored BYTE-EXACT from the owner's accepted v2-8 bytes (extract +
full-tree diff — clean) rather than rebuilt from the record, and the
zip history was re-copied into `download/` and `zip-archive/`. Two
environment snags had to be fixed before the gates meant anything:
the home snapshot's Playwright Chromium was the wrong build for the
locked `@playwright/test` 1.65 (reinstalled), and a stale v2.3-era dev
server was still bound to port 3000 serving pre-restore code — the
first e2e attempt failed against it until it was killed and Playwright
booted the real tree.

**The owner's v2.9 task (D38):** scan the project's offline mode and
report whether the app is still usable offline and what happens —
delivered as [`offline-mode-state.md`](offline-mode-state.md) at the
repo root (next to `project-state.md` / `style-guide.md`). The audit is
a static read of the v2.8 tree (config, lib, composables, plugins,
middleware, every page, the specs) with file-level evidence:

- **The verdict:** usable offline as a read-mostly PWA with a
  queued-write path. Works offline: the app shell (prerendered landing,
  precached), the persisted session (signed-in users stay signed in),
  banner-marked read snapshots for the trips list / trip / expenses /
  itinerary / summary screens, queued expense create+edit and itinerary
  add+edit (pending cards, sync exactly once on reconnect), and
  previously viewed map tiles. Does not work offline — each with a
  visible message, never a silent break: authentication, live location
  of other members, place search, balances, destructive/atomic actions
  (deletes, reorder, settle-up, trip create/join), and uncached tiles.
- **Both transitions:** what happens the moment the connection drops
  (badge, snapshot fallback, in-flight writes diverted into the queue)
  and what happens on reconnect (auto-flush, queue-synced screen
  reloads, realtime resume, the update banner).
- Plus: a screen-by-screen catalog for every route, the storage/cache
  inventory (localStorage keys, CacheStorage names and bounds), what
  the unit / mocked-e2e / env-gated E2E-08 tests each prove, **nine
  gaps and accepted limitations** (headline items: the auth pages show
  generic failure copy offline; balances has no snapshot; unqueueable
  deletes show raw error copy), a 5-minute manual offline walkthrough
  against a production build, and five prioritized recommendations —
  listed for the owner, NOT implemented (scope discipline: the task
  asked for a report).

Verification, all re-run on the restored tree and matching the v2.8
baseline exactly: lint 0 · typecheck 0 · vitest 206 · mocked Playwright
36 passed + 10 env-gated · `nuxt build` green · budget 165.9/300 KB.
Diff vs the delivered `pasyal-v2-8.zip`: two files — the new report and
this update.

## Current state — v2.8 (Google sign-up on the Sign Up page, 2026-11-14)

Two things happened in this delivery: another sandbox recycle, and the
owner's requested feature. The restoration came first.

**Sandbox recycle #4 (data-loss incident, mirror of #3).** Between the
v2.7.2 delivery and this task the sandbox was recycled again — the tree
came back as the same v2.3-era snapshot, and with it every zip still in
`download/` and the `zip-archive/` copies from v2.7.2 were wiped. A
`/tmp` filesystem snapshot that had captured `pasyal-v2-7-2.zip` right
after its delivery survived, so the tree was restored BYTE-EXACT from
the owner's accepted bytes (extract-over, then a full-tree diff against
the zip — clean apart from `node_modules`/`.git`/runtime state) instead
of another decision-record rebuild. The recycle also wiped `~/.cache`,
so the Playwright Chromium was reinstalled before the e2e run. Lesson
repeated: nothing inside the sandbox is durable — the owner's own zip
copies outside it are the record.

**The owner's v2.8 feature (D37):** `/auth/signup` now offers Google
sign-up, mirroring the sign-in page.

- Same OAuth flow verbatim: `signInWithOAuth({ provider: 'google' })`
  with `redirectTo` carrying the redirect target through
  `/auth/callback?redirect=…` — invite links survive Google sign-up
  exactly as they survive Google sign-in (FR-AUTH-07).
- Same card anatomy: an "or" divider under the email form, the outline
  button with the inline Google glyph, and mutual disable while either
  path is in flight. The label reads **"Sign up with Google"** — the
  page-appropriate variant of the sign-in page's "Continue with Google".
- The confirmation-state branch replaces the whole form area, so the
  Google button hides once the email confirmation screen is shown.
- **Deliberate non-change 1 — the tour is not queued on the Google
  path.** At click time it is unknowable whether the Google account is
  new or existing (the round trip has not happened yet); the sign-in
  page's Google button behaves the same. A fresh Google account can
  start the tour from Settings → "Show the tour again".
- **Deliberate non-change 2 — no migration.** The `on_auth_user_created`
  trigger already creates the profile for OAuth users, falling back to
  the email prefix when `display_name` is absent (Google sends
  `full_name`); the name is editable on the Account page — identical to
  every Google account created through the sign-in page today.
- New mocked smoke spec: on `/auth/signup?redirect=/join/…` the email
  form stays primary, the divider and "Sign up with Google" render, and
  clicking starts the OAuth navigation to the Supabase authorize
  endpoint — the intercepted URL is asserted to carry `provider=google`
  and the invite redirect through `/auth/callback` (fulfilled with a
  marker page so no real request leaves the test browser).

Verification, all re-run on this tree: lint 0 · typecheck 0 · vitest
206 · mocked Playwright 36 passed + 10 env-gated (46 total — the
lineage's 45 plus the new spec) · `nuxt build` green · budget
165.9/300 KB.

## Current state — v2.7.2 (two owner-flagged files back at their delivered bytes, 2026-11-14)

The owner reviewed the v2.7 delivery against their own `pasyal-v2-6-3.zip`
and flagged two files as out-of-scope for the task they gave ("Discard
these following files, because this is not the task i gave you"):

- `app/components/itinerary/ItineraryItemForm.vue`
- `app/pages/settings.vue`

The flag was correct. The v2.7 pass had rebuilt both from the recorded
decisions after recycle #3 wiped the sources, and the rebuilds — while
functionally equivalent (the place-search list still opened the moment
results arrived; the install card still showed one button per platform)
— drifted from the delivered v2-6-3 bytes: a re-combined watcher with a
renamed ref in ItineraryItemForm, a restructured platform/sheet
implementation in settings.vue. A delivery that changes files the task
never mentioned makes the owner re-review work they already accepted —
the same scope-discipline failure v2.6 was called out for.

**The fix (D36):** both files restored BYTE-EXACT from the delivered
`pasyal-v2-6-3.zip`. During this task a sandbox filesystem snapshot
still holding every v2-5→v2-6-3 zip was found, so the restore copies
the owner-accepted bytes instead of reconstructing them again (the
recovered zips were archived at `zip-archive/` in the sandbox root,
outside the app tree — that archive was itself wiped by recycle #4
before v2.8; the owner's own copies outside the sandbox remain
the durable record). Scope was held to exactly the two listed files:
the hero CTA (D35), the itinerary/map v2.4-fix restorations,
pages.spec.ts, smoke.spec.ts, nuxt.config.ts (D33/D34) and the rest of
the v2.7 tree are untouched.

One adjacent tool-only adjustment: `scripts/verify-install-card.mjs`
(v2.7's uncommitted verification script — not app code, not a spec)
waited on the rebuilt card's testids, so its wait selector now also
accepts the lineage card's `add-to-home-button`. Every assertion in it
is behavior-based and unchanged.

Verification, all re-run on this tree: lint 0 · typecheck 0 · vitest
206 · mocked Playwright 35 passed + 10 env-gated (45 total — includes
the hero-CTA spec and the place-search-first-try spec against the
restored component) · `nuxt build` green · budget 165.9/300 KB ·
install card re-proven on iPhone/Android/desktop UAs + standalone
against the restored card · prod manifest link + 200
`application/manifest+json` re-confirmed on the fresh build's server.

## Current state — v2.7 (hero CTA + recycle #3 restoration, 2026-11-14)

Two things happened in this delivery: a sandbox recycle, and the owner's
requested feature. The restoration had to come first — read top to
bottom.

**Sandbox recycle #3 (data-loss incident).** Between the v2.6.3 delivery
and the owner's v2.7 request, the sandbox was recycled and
`/home/z/my-project` came back as the 2026-11-14 02:53 snapshot — the
v2.3-era tree. Lost: the v2.6/v2.6.1/v2.6.2/v2.6.3 working trees and
every `pasyal-v2-5/6/6-1/6-2/6-3.zip` in `download/` (only v2-3.zip and
v2-4.zip survived — and both contain identical v2.3 trees, so no
v2.4-fix source survived either). Detected because the post-edit
full-suite run reported one test fewer than the lineage demanded and
`nuxt.config.ts`/`project-state.md` no longer carried D33/D34.

**Restoration (before the feature, same standards).** Everything was
rebuilt from the recorded decisions and the delivery record, then every
gate re-run:

- the **v2.4 fixes** re-applied onto the v2.3 base exactly the way
  v2.6.1 did: the place-search watcher in ItineraryItemForm (the
  suggestion list opens the moment results arrive + scrollIntoView +
  `max-h-56` capped listbox), the universal `maps.google.com/?q=…`
  links in the itinerary page and the map popups (the stray `mapsGeo()`
  helper gone — the v2.3 anchor even had a latent href/v-if mismatch
  binding the `geo:` URI while gating on the web URL), and the
  pages.spec geo→web assertion plus the "place search results appear on
  the first try" spec;
- the **v2.6.1 install card** rebuilt in `settings.vue` per D31→D32
  (its source was lost; the card matches the recorded behavior and was
  re-proven in a real browser — see the test-status table);
- **D33 + D34** restored verbatim in `nuxt.config.ts` — the v2.6.2
  manifest link and the v2.6.3 `isDev` gate, with their original
  reasoning comments;
- this file's v2.6.x sections re-created (v2.6.2/v2.6.3/v2.6.1 verbatim
  from the delivery record; the v2.6 section reconstructed from D31 and
  the superseding notes).

**The owner's v2.7 feature (D35):** in `app/pages/index.vue` the hero
CTA now follows the session — signed-in visitors get ONE button,
**"My Trips"**, linking to `/trips`; signed-out visitors get the two
account CTAs, **"Create your account"** and **"Sign in"**.

- The Supabase session lives in the browser, so the branch renders
  client-side only — the same `<ClientOnly>` + `v-if="user"` pattern
  the header in `app.vue` uses (the plugin restores the session before
  the app renders, so an SSR-rendered branch would hydration-mismatch).
- The `#fallback` slot keeps the two account CTAs in the prerendered
  HTML of `/` (SEO, no-JS visitors and the offline shell).
- The old "You are signed in — open your trips" hint paragraph is gone
  — the button is its replacement.
- New mocked spec (smoke.spec.ts): signs in through the mocked UI,
  returns to `/`, asserts exactly one "My Trips" and zero account CTAs
  in the hero, then clicks through to `/trips`; the signed-out leg
  asserts both CTAs and zero "My Trips".

Verification: lint 0 · typecheck 0 · vitest 206 · mocked Playwright
35 passed + 10 env-gated skipped (45 total — the v2.6.x lineage's 44
plus the new hero spec; the place-search-first-try spec restores the
lineage's pages.spec count) · `nuxt build` green · budget 165.9/300 KB
· install card re-proven on iPhone/Android/desktop UAs and standalone
display-mode · manifest link re-verified dev-absent/prod-present.

Recycle #3 lessons (mirrors the recycle #1/#2 entries): the delivered
zips are the only durable copies — keep them outside the sandbox; the
decision log plus the delivery record were sufficient to rebuild
everything, which is why decisions here are written to be
reconstructable.

## Current state — v2.6.3 (dev-server manifest 404, 2026-11-14)

The owner reported, from `nuxt dev` at `http://localhost:3000`:

```
manifest.webmanifest:1  Failed to load resource: the server responded with a status of 404 (Page not found: /manifest.webmanifest)
(index):1 Manifest fetch from http://localhost:3000/manifest.webmanifest failed, code 404
```

and asked whether `/manifest.webmanifest` exists.

**Answer — it depends on which server, and both facts are verified:**

- **Production build and deployment: YES.** `@vite-pwa/nuxt` generates
  the manifest into `.output/public/manifest.webmanifest` during
  `nuxt build` (from the `pwa.manifest` block in `nuxt.config.ts`).
  Verified against the fresh build's server: `GET
  /manifest.webmanifest` → **200**, `Content-Type:
  application/manifest+json`, and the D33 `<link rel="manifest">` in
  the served HTML of `/` (SSR), `/settings` (client-only route) and
  `/auth/signin`.
- **`nuxt dev`: NO — by design.** pasyal keeps `devOptions` disabled
  (no service worker in dev, so the mocked Playwright suites can
  intercept every request), and with them off vite-plugin-pwa serves no
  manifest in dev either — the module's own `virtual:pwa-info` resolves
  to `pwaInfo = undefined` in dev, which is why its
  `<VitePwaManifest />` component renders no link there. The v2.6.2
  head entry was unconditional, so every dev page told the browser to
  fetch a route that only exists after `nuxt build` → the owner's
  console 404. Harmless — but it reads like a bug, so it is gone.

**The fix (D34):** gate the head entry on the build environment —

```ts
...(isDev
  ? []
  : ([{ rel: 'manifest', href: '/manifest.webmanifest' }] as const)),
```

reusing the `isDev` constant the CSP already uses. Why not the
module's `<VitePwaManifest />` component, which does this
automatically? It injects the link from client setup — on the
ssr:false routes (`/settings`, `/trips`, `/account`, where the Install
card lives) the link would appear only after hydration, weakening
D33's audited "link present in the served HTML of every route"
guarantee. Enabling `devOptions` instead was rejected outright: it
would register a dev service worker and break the mocked-E2E
interception strategy. The favicon and apple-touch-icon links stay
unconditional — they point at real static files that dev serves too.

## Current state — v2.6.2 (installability fix, 2026-11-14)

The owner tested v2.6.1 and asked two things. Both answers, and the
change they produced, are recorded here.

**Q1 — "Is the address-bar step really just an instruction, not an
automatic download or install?"**

Yes — by web-platform design, on every browser:

- The guided sheet's desktop step ("Find the install icon in the address
  bar — a screen with a down arrow, next to the bookmark star") is **text
  pointing at the browser's own UI**. A web page can never draw, summon
  or click that icon; it lives in Chrome/Edge's address bar and the
  browser alone decides when it appears.
- **A PWA install is never a download.** No file is fetched or run; the
  browser registers the web app locally (its own window, a taskbar/dock
  shortcut, the cached offline shell) after you confirm ITS dialog.
- The **most automatic path a page can get** is one tap on "Install app"
  → the app calls the browser's deferred install prompt
  (`beforeinstallprompt` → `prompt()`) → the browser's own install dialog
  appears (Chromium browsers only, and only when the browser already
  deems the site installable). There is no silent install, on any
  platform, for any web page — that is the security model, not a
  limitation of this app. On iOS Safari Apple exposes no install API at
  all, so the Share-menu instructions ARE the action (D31/D32).

**Q2 — "The icon isn't appearing in my Chrome and Edge."**

Real bug, now fixed. The step text has existed since v2.6, but the thing
it points at could never appear on ANY deployment of this app:
`@vite-pwa/nuxt` generates and serves `/manifest.webmanifest` (and the
M6 CSP even allows `manifest-src 'self'`) — but it does **not** put
`<link rel="manifest">` into the page head itself; that requires its
opt-in `<VitePwaManifest />` component or a manual head entry, and the
app had neither. Without the link, Chrome and Edge never fetch the
manifest, so the site **never passes their installability check**: no
address-bar install icon, `beforeinstallprompt` never fires, and the
Install card's "Install app" button could only ever fall through to the
guided instruction sheet — on every platform, which is exactly what the
owner observed.

**The fix (D33):** one entry in `nuxt.config.ts` → `app.head.link`:
`{ rel: 'manifest', href: '/manifest.webmanifest' }`. It is
SSR-rendered into every route (landing, sign-in, and the client-only
shells), so Chrome/Edge discover the manifest on first paint, before
any hydration. Post-fix audit in a real Chromium: ALL installability
checks pass (valid manifest, 192/512/maskable icons at their true
sizes, correct MIME, service worker with a fetch handler active and
controlling). Two notes for completeness: per Chrome's updated
installability criteria (Dec 2023) a service worker is no longer
required for menu/address-bar installation anyway (Chrome 108 mobile /
112 desktop) — ours still provides one; and Chrome suppresses the
address-bar icon when the app is already installed on that profile or
the prompt was previously dismissed — DevTools → Application →
Manifest → "Installability" should show no errors.

## Current state — v2.6.1 (owner-review actions, 2026-11-14)

The owner's review of v2.6 asked for exactly two things, and v2.6.1 is
exactly those two things.

**1. The four out-of-scope files are back at the owner's v2.5 lineage.**
v2.6 had been built on the sandbox's v2.3-restored tree (commit
d29f010), which silently dropped the two v2.4 fixes the owner's v2.5
zip carries — the owner's diff flagged exactly the four affected files.
Restored: the place-search watcher in ItineraryItemForm.vue (the
suggestion list opens the moment results arrive, scrolls into view
inside the bottom-sheet dialog on phones, `max-h-56` on the listbox);
the universal web map links (`maps.google.com/?q=…`) in
itinerary/index.vue and map.vue instead of the `geo:` URI that throws
"scheme does not have a registered handler" in browsers without an OS
map handler (the now-unused `mapsGeo()` helper is gone); and
pages.spec.ts back to the owner lineage (v2.6's two install-card specs
removed, the v2-4 fix tests restored: the geo→web-URL assertion and
the "place search results appear on the first try" spec).

**2. One install button per platform (D32).** The owner observed that
v2.6's "Install app" and "Add to Home" both opened the same guided
sheet (on iOS both paths end there). Now: **iOS** shows one button,
**"Add to Home"** — it opens the guided sheet with the Share-menu steps
(Apple exposes no install API, so the sheet IS the direct action).
**Android / desktop** show one button, **"Install app"** — it fires the
browser's native install prompt when live; otherwise opens the guided
sheet with that platform's steps. Never a dead end. The sheet keeps the
platform-aware steps and the "Got it" footer; the installed state is
unchanged ("Pasyal is installed on this device.").

## Current state — v2.6 (install-card direct actions, 2026-11-14)

Owner request: *"Instead of giving instruction, I want buttons for the
direct actions — 'Install App' to install the app and 'Add to Home' to
add to home screen."* One file changed in the app
(`app/pages/settings.vue`) plus two new mocked Playwright specs.

1. **"Install app" (primary button, download glyph)** — the most direct
   action the browser allows: when the deferred install prompt is live
   (`$pwa.showInstallPrompt`, Android/desktop Chrome), one tap calls
   `$pwa.install()` and the browser's own install dialog appears. Where
   no prompt exists (iOS Safari never fires `beforeinstallprompt`; a
   previously dismissed Chrome prompt won't re-fire), the button opened
   the guided sheet instead — it never dead-ends.
2. **"Add to Home" (outline button, tile-plus glyph)** — opened the
   guided bottom sheet (the app's standard `DialogContent`) with
   platform-aware steps: iOS Safari Share-menu steps, the Android ⋮
   menu, and the desktop address-bar step — including a one-tap "Add
   automatically" row when the prompt was live.
3. The installed line tracked the live display-mode query
   (`isInstalled || isPWAInstalled`) instead of the old static check.

Superseded by v2.6.1: with both buttons visible on every platform, the
owner's iOS device showed two buttons that both ended at the sheet —
v2.6.1 collapsed it to one button per platform (D32) and removed the
"Add automatically" row.

## Current state — v2.3 (owner-review fixes, 2026-11-14)

Three owner-reported issues, three fixes — and nothing else. v2.3 was
rebuilt directly from the delivered v2.2 tree, so a file-by-file diff
against v2.2 shows exactly two changed files:

1. **Account page — "User ID" row removed** (`app/pages/account.vue`).
   The account list now shows Email, Sign-in methods and Member since.
2. **Account page — milestone note removed** (same file): the card footer
   no longer says "Avatar photos arrive with a later milestone; expenses
   and itinerary are Milestones M2–M3."; the footer keeps only the Sign
   out button (right-aligned as before).
3. **Map tab — the "Share your location on this trip?" sheet renders
   above the map** (`app/components/map/TripMap.client.vue`, D30): the
   map wrapper gains `isolate`, which creates a stacking context so
   Leaflet's internal z-indexes (panes 200–700, control corners 800–1000)
   can never paint above the app's dialogs (z-50). Verified in a real
   browser with an elementFromPoint hit-test at the sheet's title and
   CTA — both land inside the dialog with the Leaflet map mounted behind.

> **How v2.3 was built (process note):** the first v2.3 attempt was
> mistakenly based on a stale pre-v2.2 workspace snapshot: it silently
> reverted the onboarding tour and the production text pass and deleted
> the v2.2 tour tests and migration. The owner caught it in review. v2.3
> as delivered here was rebuilt from the approved `pasyal-v2-2.zip`
> baseline, and every gate below was re-run on that tree. Lesson recorded:
> always re-extract the latest delivered zip (or read this file's
> "Last updated" line first) before touching code.

Verification (all re-run on the rebuilt tree): lint 0 · typecheck 0 ·
vitest 206 · mocked Playwright 33 · `nuxt build` green · bundle
166.1/300 KB (unchanged from v2.2 — the fixes are net-negative bytes).

## Current state — v2.2 (onboarding tour + production text pass)

### Onboarding tour (owner-requested 2026-11-13)

Auto-starts once per browser for freshly registered accounts: sign-up
sets a localStorage pending flag (`useTour`), and `AppTour.client.vue`
(mounted once in `app.vue`) starts the tour when that user lands on
`/trips` online. Finishing, skipping, starting — or navigating away
mid-tour — consumes the flag, so it never loops; Settings → "Show the
tour again" queues it for any account.

The choreography (step data in `app/lib/tour.ts`, pure and
unit-tested): welcome → Trips → Create a trip → Members → Expenses →
the real expense form page → Itinerary → the real add-item dialog →
Map → Balances → finish. Real actions, not mockups:

- "Make my first trip" calls the same `create_trip` RPC the New trip
  form uses (name "My First Trip", today → +3 days, PHP) and every
  later step runs on that real trip's real pages. The finish step
  tells the member it is theirs to rename, use or delete.
- The itinerary step asks the page (window `pasyal:tour` CustomEvent)
  to open its real add-item dialog, and the tour highlights that
  dialog.
- Visuals: a dim layer with a hole punched around the target
  (per-frame `getBoundingClientRect` tracking, so scrolling and layout
  shifts never desync), a tooltip card in the iOS style (tokens, 2xl
  radius, spring-in), progress dots, Back/Skip/Next, Esc support,
  focus management, and a graceful centered-card fallback whenever a
  target is not found within 10 s.
- Copy rule: short sentences, everyday words — a 10-year-old should
  follow the whole tour unaided (enforced by `tests/unit/tour.spec.ts`
  sentence/word-length guards).

The new E2E walkthrough (`tests/e2e/tour.spec.ts`) runs the full
sequence against mocked Supabase and caught a real bug before shipping:
Radix's body scroll lock sets `pointer-events: none` on `<body>`, so
the tour overlay — teleported to body — inherited it and its buttons
were dead taps while any dialog was open. Fixed with an explicit
`pointer-events-auto` (D28).

Note: the tour delivered in the previous session did not survive into
this workspace (only `/home/z/my-project` is preserved across
sessions, and the tour had not been committed); v2.2 re-implements it
on top of the iOS-pass tree to the owner-approved 8-topic spec.

### Production text pass (owner-requested 2026-11-13)

"This is a real app now, not a prototype" — every string on the
product surface that said otherwise is gone:

- Landing page: "Prototype · Milestone M5" badge, "investor-demo
  prototype" line, "funded Phase 2 feature" line, the SPEC roadmap
  footnote; the trips list subtitle no longer says features "arrive in
  the next milestones".
- App footer, sign-in/join footnotes ("Pasyal is a prototype"),
  archive/delete confirmations ("cannot be undone in the prototype"),
  currency helpers ("The prototype supports PHP"), the expense-form
  currency tooltip (also dropped the internal "SPEC §19.2" reference),
  and the Balances footnotes (dropped "SPEC §6.4/§6.5").
- `nuxt.config.ts` meta description + PWA manifest description,
  `package.json` description, and code comments in
  `summary.ts` / `useOfflineQueue.ts` / `useTripData.ts` /
  `server/api/places/search.get.ts`.
- Database: `save_expense`'s currency rejection message (user-reachable
  through the API) is reworded by the new migration
  `20261113000000_v22_production_text.sql`, which also refreshes the
  `currencies.enabled_for_trips` column comment. Historical migration
  files stay untouched (checksum stability for already-applied
  databases — D29); `supabase/tests/rls.sql` expectations updated.
- Docs: README, `style-guide.md`, this file, and `docs/SPEC.md` now
  describe Pasyal as the product it is (SPEC § structure, FR/NFR IDs
  and §-references unchanged, so every cross-reference in code and
  tests still resolves).

Verification: lint 0 · typecheck 0 · vitest 206 (12 new) · mocked
Playwright 33 (2 new) · build green · bundle 166.1/300 KB · tour
spotlight verified visually at 390 × 844 (dim + hole + card). No new
dependencies; +3.9 KB gzipped.

## Current state — M6 (Summary, export, polish)

### What was built (requirement IDs per SPEC §5.11 + §7 NFRs)

**Summary screen, UI-15 (FR-SUM-01):** `/trips/<id>/summary`, reached
from a full-width entry on the Balances tab. Total spent, spend by
category (proportion bars are decorative — the amounts carry the
information, NFR-UX-04) and spend per person (paid / owed), computed by
the new pure `app/lib/summary.ts` through `summarizeTrip` — the FR-SUM-01
acceptance (totals match the expense list) is enforced by fast-check
properties, not just examples. Offline, the totals reuse the M5 expenses
snapshot under the stale banner; balances and the feed say they need a
connection.

**CSV export (FR-SUM-02):** expenses and balances as client-side Blob
downloads (`pasyal-<trip>-expenses.csv` / `-balances.csv`) — RFC 4180
quoting, CRLF rows, UTF-8 BOM (Excel-safe), amounts as plain decimal
strings with the currency code in its own column. Works offline from
the snapshot. The pure half (`expensesCsv` / `balancesCsv` / `csvField`)
is property-tested with an RFC 4180 round-trip parser.

**Activity feed (FR-SUM-03):** the trip-level log on the Summary screen —
latest 50 entries, each with actor and timestamp; removed members keep
their lines ("Former member"), actor-less entries read "Pasyal". The
table + triggers exist since M1/M2 (per-expense history was already on
the detail screen); M6 adds only the feed UI — refreshed by the existing
expenses/settlements realtime events, no publication or migration
change.

**Share text (FR-SUM-04, EI-08):** `summaryShareText` renders the
chat-friendly summary (trip, total + count, per-person paid, categories);
the Share button uses the share sheet with clipboard fallback. On the
cut list as a Could, but cheap once the summary engine existed.

**Empty states + accessibility pass (NFR-UX-02/04/05/06):** shared
`EmptyState` component now backs trips, expenses (both variants),
itinerary, map ("Nothing on the map yet" with an itinerary CTA), summary
and activity. Touch targets ≥ 44×44 px on coarse pointers (buttons,
switches, form fields, Leaflet zoom, 48 px bottom-tab rows); map markers
stay visual by design. WCAG AA contrast: light-mode muted-foreground
darkened 3.4:1 → 4.74:1 (a shadcn default that failed AA); balance and
drill amounts emerald-600 3.77:1 → emerald-700 5.48:1; dark-mode pairs
verified ≥ 7:1. Lighthouse accessibility: **100/100**.

**Performance pass (NFR-PERF-01/04/06):** the NFR-PERF-04 benchmark
lives in the unit suite (20 members × 500 expenses through nets +
settle-up AND the summary aggregation — each < 20 ms against the 200 ms
target); `npm run check:budget` enforces the 300 KB gzipped initial-
route JavaScript budget (D18; currently 160.9 KB); `npm run
perf:lighthouse` runs Lighthouse (spec-approved tool, installed as a
devDependency and recorded) with mobile throttling and enforces LCP ≤
2.5 s + a11y ≥ 90 — sandbox: Perf 95, A11y 100, BP 100, LCP 0.93 s.

**Security headers (NFR-SEC-09):** CSP + nosniff + X-Frame-Options DENY
+ Referrer-Policy + COOP (same-origin-allow-popups) + Permissions-Policy
(geolocation=(self), camera/microphone/payment/usb off) on every route
via Nitro routeRules — verified present on /, /sw.js and _nuxt assets,
and emitted into `.vercel/output/config.json` by the Vercel preset (the
old `vercel.json` header block was removed as redundant). A real-browser
smoke against the built server: zero CSP violations, hydration and SW
registration intact.

### Dependencies added in M6 (flagged per SPEC §1.5 rule 2)

| Package | Kind | Rationale |
|---|---|---|
| `lighthouse` ^13.6.0 | devDependency | The §1.5 Testing row names it ("Vitest, fast-check, Playwright, Lighthouse — approved test tools only") — pre-approved by the spec, installed in the milestone that needs it; used only by `scripts/lighthouse.mjs`. |

### Dependencies added in the M6 hardening pass (2026-11-11, owner-approved)

| Package | Kind | Rationale |
|---|---|---|
| `eslint` ^10.14.0 | devDependency | NFR-MNT-03 (lint) — owner approval 2026-11-11 (D22); peer of `@nuxt/eslint`. |
| `@nuxt/eslint` ^1.17.0 | devDependency | NFR-MNT-03 — Nuxt's official ESLint integration; generates the shared flat config. |
| `vue-tsc` ^3.3.14 | devDependency | NFR-MNT-03 (type check) — powers `npm run typecheck`. |
| `typescript` ~6.0.3 (was ^7.0.2) | devDependency (version change) | One TS version must serve BOTH lint and typecheck: typescript-eslint (required by `@nuxt/eslint`) supports `typescript <6.1.0` — TS 7 is the new native-API line the lint ecosystem has not caught up with. 6.0.x satisfies vue-tsc, Nuxt and typescript-eslint simultaneously. |

GitHub Actions (`.github/workflows/ci.yml`) is likewise outside the §1.5
stack and exists by the same owner approval (D21).

### What the hardening pass changed (2026-11-11, after the owner Q&A)

- **CI (§13, D21):** minimal GitHub Actions workflow — `npm ci` → lint →
  type check → unit/property/guardrail/perf tests → production build →
  bundle budget — on every push to `main` and every PR. No secrets, no
  env, no hosted dependencies.
- **Lint + types (NFR-MNT-03, D22):** ESLint flat config via
  `@nuxt/eslint` (`eslint.config.mjs`; the shadcn-vue `ui/` components are
  exempt from `vue/require-default-prop` — generated code, cva supplies
  runtime defaults) and `nuxt typecheck` (vue-tsc). The whole M0–M6
  codebase is now **lint-clean and type-clean**; the cleanup removed
  unused imports/vars, replaced two dynamic `delete` calls with
  `Reflect.deleteProperty`, and tightened a handful of `noUncheckedIndexedAccess`
  spots with guards.
- **Real bug #1 — place search (FR-MAP-03):** the proxy handler called
  `query.trim()` instead of `query.q.trim()`, so EVERY live search would
  have thrown. Never caught before because all tests mock the endpoint
  and the sandbox has no outbound internet (E2E-06's search step
  auto-fell back to pin-drop, NFR-REL-02).
- **Real bug #2 — itinerary load order (FR-ITN):** the load query ordered
  by `created_at`, a column `itinerary_items` does not have (SPEC §8) —
  PostgREST would have rejected the request against the real database.
  The tie-break is now `(sort_order, id)` (D23), mirrored by the offline
  merge and the map marker numbering; two tests were updated to the new
  contract.
- **Schema typing hardened:** `SaveExpenseArgs` became a type ALIAS (an
  interface silently broke supabase-js's `GenericFunction` contract and
  collapsed all RPC/insert typing to `never`);
  `reorder_itinerary_items` args now match the real
  `(p_trip_id uuid, p_items jsonb)` signature; FK relationships are
  typed for the `expense_payers`/`expense_splits` embeds and the
  `updated_by_profile:profiles!itinerary_items_updated_by_fkey` embed.
- **Q-17 (D20):** the pilot runs Google sign-in only; documented in the
  README Auth section (keep "Confirm email" off; optionally disable the
  Email provider in the dashboard). FR-AUTH-10 waits for a domain.

### Post-review hotfix (2026-11-11, later the same day)

The owner's first hands-on test of the hosted project + a fresh local
clone surfaced four issues. Root causes, fixes and user actions:

| # | Observation | Root cause | Fix |
|---|---|---|---|
| 1 | Sign-up fails: `{"message":"No API key found in request"}` | The app ran without a configured `SUPABASE_KEY` (no `.env`, or the key left at the `.env.example` placeholder). The baked-in project URL let the app boot; every request hit the Supabase gateway with a placeholder/missing key (verified live: a garbage key returns the same message as a missing one) | `app/lib/authErrors.ts` (new) translates the gateway error into the `.env` setup steps on every auth screen; the supabase plugin warns precisely about the placeholder; `.env.example` + README → Setup/Troubleshooting carry the checklist |
| 2 | `{"code":"email_address_invalid"}` for a valid Gmail address | Supabase-platform: when a request would send email (sign-up with "Confirm email" on, password reset), the hosted email-validation service can reject valid addresses (supabase/discussions#51652, Oct 2026) | Documented in README → Troubleshooting (Google sign-in / keep Confirm email OFF per D20 / try another address / support ticket). The auth screens now surface a specific message instead of a generic one |
| 3 | `{"code":"42501","message":"permission denied for table currencies"}` after sign-in | **Supabase breaking change 45329**: new public tables are no longer auto-granted to `anon`/`authenticated`/`service_role` (new projects since 2026-05-30, every project since 2026-10-30). This project postdates the cutover, so ALL 13 tables were unreachable via the Data API. Our migrations never wrote GRANTs (they leaned on the retired platform defaults), and both the local stack and the sandbox harness still emulate those defaults — which is why 208/208 pgTAP passed while hosted was broken | **D24**: new migration `20261111130000_m6_hotfix_data_api_grants.sql` (explicit GRANTs, pure GRANT/REVOKE, re-runnable); `supabase/config.toml` sets `auto_expose_new_tables = false`; the sandbox harness no longer injects platform table grants; 7 new pgTAP assertions pin the matrix (208 → 215); the anon-currency pgTAP expectation updated to the new louder 42501 denial |
| 4 | `npm install` logs nine `NUXT_B3011` "Two component files resolving to the same name" warnings | Nuxt scanned shadcn-vue's barrel `index.ts` files as components, colliding with the `.vue` names (reproduced 9/9 in the sandbox) | `nuxt.config.ts` component scan restricted to `.vue` files — installs warning-free (verified) |

Also recorded: `npm audit` = 29 findings (2 low, 27 moderate), all
transitive **build/dev toolchain** (workbox-build → glob/minimatch,
nitropack → deepmerge, eslint → minimatch); every automated fix is a
semver-major downgrade (`@vite-pwa/nuxt` 1.1.1 → 1.0.7), so they are
documented (README → Troubleshooting) and watched, not forced.

### iOS UI/UX pass (2026-11-12, owner-requested)

Owner direction: mobile-first (most users are on phones), keep the emerald
palette, make it feel iOS. The full design language is documented in
**[`style-guide.md`](style-guide.md)** (new, at the repo root); this is the
change summary. Design verification used a 390 × 844 (iPhone 14) screenshot
loop against the production build with mocked data, plus an AI design
review of every screen — three rounds, with programmatic probes deciding
every disputed finding.

**Design system (tokens — `app/assets/css/tailwind.css`, D25):**

| What | Change |
|---|---|
| Surfaces | iOS grouped backgrounds: page #f5f5f5 (near-black in dark), white cards — the single biggest "iOS vibe" lever. Neutral shift only; emerald brand untouched |
| Typography | SF-first system stack (no bundled font — Apple doesn't license SF for the web); 16 px form text on phones (prevents iOS zoom); `tabular-nums` money |
| Shape | `--radius` 10→12 px; pill buttons & badges; 16 px cards; 24 px sheets |
| Motion | `--ease-ios*` curves, 0.97 press scale on all controls, 220 ms fade-rise page transitions (`app.pageTransition`), 300 ms sheet slide; `prefers-reduced-motion` collapses everything |
| Materials | `.ios-material` frosted chrome (header + tab bar): 82% surface mix + blur(20px) + saturate(180%) |
| Contrast re-check | `--muted-foreground` darkened for ≥ 4.5:1 on the gray page; landing badge became a filled capsule (text on `primary/10` tints measured 4.26:1 — now a style-guide rule); Lighthouse a11y re-verified **100/100** |

**Component restyle:** Button (pill + press + h-11 large CTA) · Input /
Textarea / selects (h-10, 12 px, focus ring) · Card (16 px, tighter gap-4) ·
Badge (pill + tabular-nums) · Switch (real UISwitch anatomy: 52×31, shadow
thumb; invisible 44 px tap area via `::after` instead of stretching the
track) · **Dialog → bottom sheet on phones** (slide up, grabber, safe-area
padding, dimmed scrim; centered zoom modal ≥ 640 px).

**Screens:** frosted sticky header with `viewport-fit=cover` +
`black-translucent` status-bar support and safe-area padding · **tab bar
rebuilt as iOS UITabBar** (frosted, five stroke icons over 11 px labels,
emerald tint = active, home-indicator safe area; the underline indicator
is gone) · trips/members/expenses lists rebuilt as **inset-grouped cards**
with chevrons and touch flash · expenses filters 2-column on phones ·
mobile account menu as a bottom sheet (the four header buttons physically
do not fit 390 px — they collided) · landing hero badge + footer
safe-area clearance.

**Two real bugs found by the pass (both verified in a real browser
against the production build — the mocked E2E suite cannot catch either):**

| # | Bug | Root cause | Fix |
|---|---|---|---|
| 1 | **Every online deep link / reload with the service worker active landed on the landing page** (D26) — invite links, shared trip links and F5 all dumped users on `/`. Latent since M5. | `navigateFallback: '/'` made the SW answer EVERY navigation — online included — with the precached landing shell (which embeds the `/` payload); the app then booted as the landing page. Never caught because all E2E runs use the dev server, which has no SW. | `navigateFallback: undefined` (explicit — its presence in the config stops @vite-pwa/nuxt from re-injecting its `/` default) + a NetworkFirst navigation runtime-cache (`pasyal-navigations-v1`): `/` stays precached (offline shell, FR-PWA-02), other routes always fetch the real page online and serve the visited-route cache offline. Verified: online reload OK, offline visited-route OK, offline `/` shell OK. D12 amended: offline deep links to never-visited routes now show the browser offline error instead of the shell |
| 2 | **Dialogs had no dimming scrim and no body scroll lock** (D27). Latent since M2 — every modal in the app. | reka-ui's `DialogOverlay` silently never mounted in this app (its render gate on the injected dialog context never fires); with it, `DialogOverlayImpl`'s scroll lock never engaged either. | Our `DialogContent` renders the scrim itself from reka's public `injectDialogRootContext()` + `useBodyScrollLock` + `pointer-events-auto` (the lock sets `pointer-events: none` on body — the sheet and scrim must opt back in). All 31 mocked Playwright tests re-verified green |

Also fixed during the review loop: an expenses-filter `col-span-2` on a
non-grid sibling collapsed the filter grid to 12 px (horizontal bleed);
date inputs verified fine after that; footer text cleared the tab bar
(`pb-[calc(4.5rem+env(safe-area-inset-bottom))]`).

---

## Decisions & interpretations log (needs owner awareness)

| # | Decision | Where | Rationale | Needs sign-off? |
|---|---|---|---|---|
| D1 | FX server route and cache NOT built in M2 | M2 | §5.5 + §19.2 defer FR-FX-02..08 while PHP-only | Noted in M2 delivery |
| D2 | §6.4 balance signs implemented debt-clearing | M2 | The printed formula makes §6.6e(3)/FR-SET-02/05 impossible | **Signed off 2026-11-11** |
| D3 | Day-sync semantics (empty days outside range deleted, kept days renumbered) | M3 | Predictable, no data loss | Review |
| D4 | Map marker numbers follow the full itinerary order | M3 | Pin numbers match the day view | Review |
| D5 | Pure reorders do not stamp `updated_by` | M3 | The indicator tracks content edits | Review |
| D6 | Tile provider: Stadia Maps free tier (owner decision) | M4 | Owner answer to Q-16 | Setup steps pending |
| D7 | Live-location transmission scope = the trip screens | M4 | FR-LOC-04 "app open in the foreground"; natural last-seen aging | Review |
| D8 | Persist cadence 45 s + 30 s server-side guard | M4 | FR-LOC-05 ≤ 2 writes/min with jitter margin | Review |
| D9 | Member self-updates column-scoped to `sharing_enabled` | M4 | §9.3's exact wording; RPCs unaffected | Review |
| D10 | Locations via direct RLS-guarded upserts + trigger rate guard | M4 | §9.2 mandates functions only for multi-table atomic writes | Review |
| D11 | Demo route = Imperial Palace loop; members Aiko/Ken/Mira | M4 | Matches the Japan Trip demo scenario | Review |
| D12 | Offline shell = prerendered landing; offline deep links boot at `/` | M5 | The installed app opens at `/` (FR-PWA-02's acceptance); a dedicated empty shell page would be extra surface for no gain | Accepted 2026-11-11 |
| D13 | Offline queue covers expense add/edit + itinerary item add/edit only; destructive/atomic actions refuse offline | M5 | FR-PWA-04's wording ("expenses, itinerary edits"); queuing deletes/reorders/settlements needs conflict rules the app does not define | Accepted 2026-11-11 |
| D14 | Sequential flush, no server idempotency key on `save_expense` | M5 | Entries apply one at a time, removed only after the server ack; the only duplicate window is a browser crash between ack and the localStorage write (milliseconds). Avoids touching the M2 financial RPC contract in M5 | Accepted 2026-11-11 |
| D15 | No runtime caching of `supabase.co` in the SW | M5 | Stale API data must never be served silently — offline reads are the explicit, UI-marked snapshots (FR-PWA-03) | Accepted 2026-11-11 |
| D16 | M4 migration never ALTERs `realtime.messages` — it asserts RLS from the catalog and uses drop-if-exists policy/trigger DDL | post-M5 hotfix (2026-11-10) | Hosted Supabase owns the table as `supabase_realtime_admin`: platform ships RLS enabled and lets `postgres` create/drop policies but not ALTER the table (Supabase KB) — the old `ALTER TABLE … enable row level security` made the whole migration fail with 42501 `must be owner of table messages` at its first statement | Accepted 2026-11-11 |
| D17 | Summary lives on its own screen reached from the Balances tab, not a sixth bottom tab | M6 | UI-05's tab inventory lists exactly five tabs; a sixth squeezes 360 px (labels like "Itinerary" wrap); Balances → Summary keeps add-expense/view-balance within NFR-UX-03's 2-tap rule and groups the money screens | Accepted 2026-11-11 |
| D18 | Bundle budget set at 300 KB gzipped for the initial route's JavaScript | M6 | NFR-PERF-06 said "set at project start, for example under 300 KB" — never formally set (M0 gap); set at first measurement (160.9 KB actual) so the budget guards growth without forcing a rewrite | Accepted 2026-11-11 |
| D19 | CSP keeps `script-src 'self' 'unsafe-inline'` (+ `style-src 'unsafe-inline'`) | M6 | Nuxt injects an inline `window.__NUXT__` runtime-config bootstrap into every page; static headers cannot nonce it and the locked stack has no CSP module (§1.5 server routes are proxies only). Every other directive is locked (connect-src Supabase-only, img-src tile providers only, object-src 'none', frame-ancestors 'none'); real-browser smoke shows zero violations with hydration + SW intact | Accepted 2026-11-11 |
| D20 | Q-17 resolved: the pilot runs **Google sign-in only**; password sign-ups (and FR-AUTH-10/Resend) wait for a verified sending domain | Hardening (2026-11-11) | Owner decision; R-15's mitigation (a `*.vercel.app` address cannot hold Resend's DNS records). Buying one domain later also settles Q-19 | Owner decision |
| D21 | CI = minimal GitHub Actions workflow (npm ci → lint → typecheck → test → build → check:budget) | Hardening (2026-11-11) | §13's PR-check list; GitHub Actions is outside §1.5 and exists by owner approval; pgTAP/hosted-E2E/Playwright/Lighthouse stay local by design | Owner approval |
| D22 | `eslint` + `@nuxt/eslint` + `vue-tsc` added as devDependencies; `typescript` pinned ~6.0.3 | Hardening (2026-11-11) | NFR-MNT-03 (lint + format + types); not in §1.5 — owner approval. typescript-eslint supports TS <6.1.0, so 6.0.x is the one version serving lint AND typecheck | Owner approval |
| D23 | Itinerary tie-break order is `(sort_order, id)` — no `created_at` on `itinerary_items` | Hardening (2026-11-11) | The M3 load query ordered by a column that does not exist (SPEC §8) — PostgREST would reject it live. Chose the client fix over adding a column: stays spec-faithful, no new migration for the hosted checklist | Review |
| D24 | Data API privileges are explicit per migration: `20261111130000_m6_hotfix_data_api_grants.sql` grants the existing surface (authenticated full CRUD with the M4 `trip_members` column narrowing re-asserted, service_role full, anon nothing, helper-function EXECUTE); every future table/view/sequence migration carries its own GRANTs; no `ALTER DEFAULT PRIVILEGES`; `supabase/config.toml` sets `auto_expose_new_tables = false` | Post-review hotfix (2026-11-11) | Supabase changelog 45329 stopped auto-granting new public tables to the API roles (new projects 2026-05-30, all projects 2026-10-30); this project postdates the cutover and was fully broken via the Data API (42501 on `currencies`). Explicit grants follow the platform's own direction and stop local-stack/harness emulation from masking gaps; the pgTAP suite now pins the matrix (215 assertions) | Review |
| D25 | **iOS design language adopted** (owner direction, 2026-11-12): grouped gray surfaces with white cards, SF-first system font stack, pill buttons, 12/16/24 px radius scale, `.ios-material` frosted chrome, iOS motion tokens + 0.97 press states + 220 ms page transitions, bottom-sheet dialogs on phones, UITabBar-style tab bar with tint-only active state, safe-area support (viewport-fit=cover + black-translucent). **Emerald brand palette unchanged** — only neutrals shifted to iOS system grays. Documented in `style-guide.md` (the binding reference for future screens). No new dependencies | iOS UI pass (2026-11-12) | Mobile-first per the owner; Apple HIG principles (Clarity/Deference/Depth) mapped onto the locked stack; every contrast pair re-verified (Lighthouse a11y 100/100, muted-foreground re-tuned for the gray page) | Owner direction |
| D26 | **Service-worker navigations are NetworkFirst** (`pasyal-navigations-v1` runtime cache) with `/` precached as the offline shell; `navigateFallback` explicitly `undefined`. Amends D12: offline deep links to previously visited routes now render that route from cache; never-visited offline deep links show the browser offline error (previously everything booted the shell) | iOS UI pass (2026-11-12) | The M5 `navigateFallback: '/'` made the SW answer EVERY navigation — online included — with the landing payload, so reloads and shared/invite links with the SW active dumped users on `/` (verified in a real browser; invisible to the dev-server E2E suite). The installed app still opens at the always-precached `/` (FR-PWA-02) | Review |
| D27 | **Dialog scrim + scroll lock rendered by our `DialogContent`** via reka-ui's public `injectDialogRootContext()` + `useBodyScrollLock()` (+ `pointer-events-auto` on scrim and sheet), instead of reka's `DialogOverlay` which silently never mounted in this app | iOS UI pass (2026-11-12) | Latent since M2: every dialog showed without dimming or scroll lock because the overlay's render gate never fired. Our scrim is provably in the DOM (verified); all 31 mocked Playwright dialog flows stay green | Review |
| D28 | **The tour overlay sets `pointer-events-auto` explicitly** — Radix's body scroll lock sets `pointer-events: none` on `<body>`, so a Teleported-to-body overlay without it becomes unclickable whenever any dialog is open | v2.2 (2026-11-13) | Found by the new tour E2E on the itinerary-dialog step (the "Next" button was a silent dead tap — pointer events landed on the dialog input underneath). Applied to the tour overlay root; the tour also never force-focuses while the Radix dialog is open (its focus trap wins there) | Review |
| D29 | **Production text pass:** every string calling the app a prototype/demo build/milestone is gone from the product surface; the one user-reachable DB message (`save_expense` currency rejection) is reworded by a NEW migration (`20261113000000_v22_production_text.sql`) instead of editing M1/M2 history; historical migration files stay untouched so already-applied databases keep stable checksums | v2.2 (2026-11-13) | Owner direction ("this is a real app now, not a prototype — I will deploy it"). The same migration refreshes the `currencies.enabled_for_trips` column comment; `supabase/tests/rls.sql` expectations updated to match | Owner direction |
| D30 | **The Leaflet map wrapper is an isolated stacking context** (`isolate` on `TripMap.client.vue`'s root): Leaflet renders its panes at z-index 200–700 and control corners at 800–1000 inside the page's root stacking context, so any app dialog at z-50 (the location-consent sheet on the Map tab) painted BEHIND the map | v2.3 (2026-11-14) | Owner-reported: the "Share your location on this trip?" sheet was invisible behind the map tiles. `isolation: isolate` confines all of Leaflet's z-indexes to the map wrapper, so the app's z-50 chrome and dialogs always win. Proven with an elementFromPoint hit-test in a real browser (map mounted, both probe points land inside the dialog) | Review |
| D31 | **The Settings install card acts, not instructs (v2.6):** "Install app" calls `$pwa.install()` when the browser's deferred prompt is live and opens the guided sheet otherwise; "Add to Home" opens a platform-aware guided sheet (iOS Share steps / Android ⋮ menu / desktop address bar, with a one-tap "Add automatically" row when the prompt is live); the installed line tracks the live display-mode query (`isInstalled \|\| isPWAInstalled`). iOS Safari cannot have a one-tap install — Apple exposes no install API to pages, so the guided sheet is the direct action there | v2.6 (2026-11-14) | Owner request ("buttons for the direct actions instead of instructions"). Platform reality: `beforeinstallprompt` + `prompt()` exist only in Chromium; iOS Safari offers no programmatic A2HS at all. Both buttons live on every platform and never dead-end; the instruction paragraph is gone. Superseded by D32 (one button per platform) | Owner direction |
| D32 | **One install button per platform + the v2.5 baseline restored (v2.6.1):** the Install card shows only "Add to Home" on iOS (the guided Share-menu sheet is the action — Apple has no install API) and only "Install app" on Android/desktop (native prompt when live, guided sheet fallback); the in-sheet "Add automatically" row is removed. The four v2.6 out-of-scope files are back at the owner's v2.5 lineage: the v2.4 place-search watcher (ItineraryItemForm) and universal web map links (itinerary page + map popups) are re-applied onto the true v2.3 base, and pages.spec.ts carries the v2-4 fix tests instead of v2.6's install-card specs | v2.6.1 (2026-11-14) | Owner review of v2.6: "the buttons show the same modal — maybe show only one button if ios or android", and the four files "are not the task I gave you". (Rebuilt after recycle #3 — see the v2.7 section; the ItineraryItemForm and settings.vue rebuilds drifted from the delivered bytes and were returned to them in v2.7.2, D36) | Owner direction |
| D33 | **The manifest is linked in the page head (v2.6.2):** `app.head.link` gains `{ rel: 'manifest', href: '/manifest.webmanifest' }` — SSR-rendered into every route. `@vite-pwa/nuxt` generates and serves the manifest but never links it into the head itself (that needs its opt-in `<VitePwaManifest />` component or a manual entry), so every prior deployment served a manifest no page referenced: Chrome/Edge never ran their installability check past discovery — no address-bar install icon, `beforeinstallprompt` never fired, and "Install app" could only open the instruction sheet on every platform. In `nuxt dev` the link 404ed (dev has no SW/manifest by design) — silenced in v2.6.3 by D34 | v2.6.2 (2026-11-14) | Owner-reported: the guided sheet's desktop step points at an icon that never appeared in their Chrome/Edge. Audit of the v2.6.1 build: every other Chrome installability criterion green (valid manifest + 192/512/maskable icons at true sizes, correct MIME, SW with fetch handler active and controlling) while the link was absent from every route — the app, not the owner's browsers, was the blocker. Post-fix audit passes all criteria; final visual confirmation (the omnibox icon) is a post-deploy owner check per the v2.6.2 section | Review |
| D34 | **The `<link rel="manifest">` is production-only (v2.6.3):** `app.head.link` spreads `...(isDev ? [] : [entry])` on the same `process.env.NODE_ENV === 'development'` signal the CSP uses — dev pages no longer reference `/manifest.webmanifest` (clean dev console), and production HTML stays byte-identical to the audited D33 build. Rejected alternative: the module's `<VitePwaManifest />` component (which renders nothing in dev via `virtual:pwa-info` → `pwaInfo = undefined`) because it injects the link from client setup, so the ssr:false routes would only get it after hydration — weaker than the audited "served HTML of every route" guarantee. Enabling `devOptions` was rejected outright (a dev service worker would break the mocked-E2E interception strategy) | v2.6.3 (2026-11-14) | Owner-reported dev-server console error: `Manifest fetch from http://localhost:3000/manifest.webmanifest failed, code 404`. Root cause: dev deliberately serves no manifest (devOptions disabled so the mocked Playwright suites keep intercepting every request; verified in the installed vite-plugin-pwa source that `virtual:pwa-info` is `undefined` in dev), while the v2.6.2 link was unconditional. The manifest DOES exist in every production build (`.output/public/manifest.webmanifest`, 200 `application/manifest+json`) | Review |
| D35 | **The landing hero CTA follows the session (v2.7):** `index.vue` renders one "My Trips" button (→ `/trips`) when signed in and the two account CTAs ("Create your account" + "Sign in") when not, inside `<ClientOnly>` with the CTAs as the `#fallback` (the prerendered `/` keeps its CTAs for SEO/no-JS and the offline shell; the Supabase session lives in the browser, so the branch is client-only exactly like the app.vue header — no hydration mismatch). Replaces the "You are signed in — open your trips" hint paragraph | v2.7 (2026-11-14) | Owner request. The hint paragraph had been the logged-in affordance since M0; the owner wanted the direct action instead | Owner direction |
| D36 | **Owner-flagged rebuild drift returned to the delivered bytes (v2.7.2):** `ItineraryItemForm.vue` and `settings.vue` — two of the files the v2.7 recycle-#3 restoration rebuilt from the decision record — are restored byte-exact from the delivered `pasyal-v2-6-3.zip` (recovered from a sandbox snapshot during that task; the `zip-archive/` copy made then was wiped by recycle #4). Nothing else in the v2.7 tree changed. Tool-only: `scripts/verify-install-card.mjs`'s wait selector widened to accept the lineage card's `add-to-home-button` testid — its assertions are behavior-based and unchanged | v2.7.2 (2026-11-14) | Owner review of v2.7: the two files "are not the task I gave you" — the rebuilds were functionally equivalent but textually different from the accepted v2-6-3 bytes, so the owner's diff showed out-of-scope churn. Lessons: after a lossy restore, check whether any delivered zip survives before rebuilding from the record; and a restoration must never touch more than the incident requires — unrequested textual drift is a delivery defect even when behavior matches | Owner direction |
| D37 | **Google sign-up on the Sign Up page (v2.8):** `/auth/signup` gains the sign-in page's Google OAuth flow verbatim — `signInWithOAuth({ provider: 'google' })` with the redirect target carried through `/auth/callback?redirect=…` (FR-AUTH-07 invite survival), an "or" divider, the outline button with the inline Google glyph, label "Sign up with Google" (the page-appropriate variant of the sign-in page's "Continue with Google"), and mutual disable with the email form while either path is in flight. Deliberate non-changes: the tour is NOT queued on the Google path (an account's freshness is unknowable at click time — parity with the sign-in page; a fresh Google account can replay the tour from Settings), and the existing `on_auth_user_created` trigger already gives OAuth accounts the email-prefix display name (Google sends `full_name`, not `display_name`; editable on the Account page) — no migration | v2.8 (2026-11-14) | Owner request: "In 'Sign Up' Page, add also the sign up using 'Google' like in the 'Sign In' Page." The sign-in page's flow was copied rather than redesigned so the two entry points stay behaviorally identical (same provider, same callback contract, same error copy pattern) | Owner direction |
| D38 | **Offline-mode audit report (v2.9):** [`offline-mode-state.md`](offline-mode-state.md) added at the repo root — the owner asked for a scan of the app's offline mode ("is the app still usable… and what will happen?"). The report answers with file-level evidence: the app is a read-mostly PWA with a queued-write path (works offline: shell, persisted session, banner-marked snapshots for trips list/trip/expenses/itinerary/summary, queued expense create+edit and itinerary add+edit with exactly-once sync, viewed tiles; does not work offline: auth, live location, place search, balances, destructive/atomic actions, uncached tiles — each with a visible message), plus both transition stories, a per-route catalog, the storage/cache inventory, the test-coverage map, nine gaps (auth pages lack offline-specific copy; balances unsnapshotted; raw error copy on unqueueable deletes; tiles capped at 300 entries; never-visited routes fall to the browser's offline page; no live-pin snapshot; the accepted queue crash edge; dev has no SW by design; `navigator.onLine` is a hint) and five recommendations. **Documentation only — no code, config, or test changes; the recommendations are listed for the owner, not implemented** | v2.9 (2026-11-15) | Owner request: "scan the project about its offline mode… create a detailed report of offline-mode-state.md." No zip name was given, so the delivery follows the naming sequence as `pasyal-v2-9.zip` | Owner direction |
| D39 | **Immersive scroll-driven landing page (v2.10):** `app/pages/index.vue` becomes a thin page over `app/components/landing/*` — a six-chapter scroll story (Hero → Plan → Money → Map → Works anywhere → Final CTA) with one sea-turtle mascot (pose groups peek/receipt/point/wave, blink, scroll-timeline pupils; the tarsier idea from the owner's first draft was discarded at their direction). Zero new dependencies: scrubbed animation is pure CSS scroll-driven (`animation-timeline: view()` on compositor, `@supports`+`prefers-reduced-motion` gated, transform/opacity only — one deliberate `stroke-dashoffset` exception for the drawing route); pre-SDA browsers get the static base layout + a single-IntersectionObserver reveal (the ONLY landing JS, `useLandingMotion`); **the four presentational chapters are Nuxt server components** (`.server.vue`, zero client JS — Hero/Final CTA stay client for the D35 session CTAs, which are preserved verbatim); landing CSS stays route-split (Option A: nothing added to `entry.css`); all copy is DOM text, every SVG aria-hidden; Money uses the SPEC §6.6 dataset with the owner-picked settle-up line "Dan pays Ana ₱5,500"; the offline chapter's copy is grounded in the v2.9 audit. Rejected on evidence: `:global()` ancestor guards in scoped chapter CSS (the toolchain strips the descendant selectors — silent breakage), `hydrate-on-visible` lazy hydration (late re-render poisoned LCP), opacity-faded hero entrances (LCP-paint delay). `?landing=static` (captured at module-eval — the prerendered route's hydration strips query strings) forces the fallback path for testing/previews | v2.10 (2026-11-15) | Owner request + the agreed plan ("zero new dependencies… CSS scroll-driven animations… a tiny IntersectionObserver fallback… everything drawn as inline SVG… sea turtle… use the numbers from your SPEC example… record the decision in project-state.md as D38" — D38 was taken by the audit, so this is D39). Budgets held: JS 171.7/300 KB, landing CSS 4.46 KB gz (≤8), SVG 16.9 KB raw (≤25), Lighthouse mobile median 95 / A11y 100 | Owner direction |
| D40 | **The Money chapter shows the complete §6.6 tally (v2.10-1):** every receipt carries its split line (₱4,800 each · all 5 / ₱1,500 each · **no Ella** / ₱3,200 each · all 5 / ₱500 each · all 5 — the dinner's 4-way split is what a naive 5-way tally misses, so the exception is spelled out on the receipt), and the settle-up card lists **all four** §6.6 payments (Ella→Ana 8,500 · Dan→Ana 5,500 · Dan→Carla 2,000 · Ben→Carla 4,000) with "Everyone lands on ₱0 — check the math." instead of one line + "plus 3 more" — every number cross-tallies (shares 10,000 / Ella 8,500 → nets summing 0 → payments zeroing everyone). The balance bars are re-read as data, not loading UI: owes get a visible warm-sand fill (`--lnd-owe`, light + dark), the track is fainter (`color-mix` over a plain `--muted` fallback for pre-color-mix engines), the fill beat starts at 46% cover (empty-pill window shortened), and equal receipt heights come from `grid-auto-rows: 1fr`. Short viewports: ≤740 px tightens the stage rhythm (verified to the pixel at 360×640); ≤600 px unpins the chapter entirely — nothing can clip, and real devices that short are almost all pre-SDA (the track's view timeline still resolves, so the beats play on entry rather than never). Rejected on evidence: a 2×2 payment grid on short viewports (the flex cells wrapped to three lines and overflowed at 320 px), `transform: scale()` compaction (visual-only — saves no layout height, so it cannot fix clipping) | v2.10-1 (2026-11-16) | Owner review of v2.10: "the computation is not tally with the expenses, also the payments of debt. i want it to be accurate as much, and also i see a skeleton component somethin, what is that for? and it seems offplace or no use?" — the "skeleton" was the balances bar row: gray-on-gray owes plus empty-until-scrubbed pills read exactly like shadcn Skeleton placeholders (confirmed by the before/after vision review) | Owner direction |
| D41 | **Map members are named person badges (v2.10-1):** the three anonymous colored dots are replaced by person glyphs (head + shoulders) in white badges with a colored live ring and the member's name beside each — SVG `<text>` with a white `paint-order: stroke` halo, decorative only (the svg stays aria-hidden; the same names are real DOM text in the legend, which gains color chips through the previously-dead `.map-key` CSS — names keep `--foreground` with the member color only on the decorative dot, because colored text on the water frame failed Lighthouse color-contrast). Resting placements repaired: Ben ends on the far island clear of the top pin (his name previously collided with the pin's tip), Carla ends back ON the southern shore where her trail ends (she previously rested in the water on her own dashed trail, reading as path decoration), and Ana/Carla are spaced so their live rings no longer touch | v2.10-1 (2026-11-16) | Owner review of v2.10: "the illustration seem confusing, maybe use a person icon instead of dot ? and maybe use a name ? and the placing is seems off. can you improve it" | Owner direction |
| D42 | **The Money chapter's settle-up beat is removed (v2.10-2):** the whole `money-settle` block goes — the decorative debt-tangle SVG (six crossing arcs that, mid-scrub, painted ACROSS the balances and settle cards), the "4 payments settle everything" card, and the receipt-pose turtle (the mascot remains in Hero/Map/Final; the `receipt` pose CSS stays in LandingTurtle for whenever a chapter wants it again). The chapter now ends on the §6.6 receipts + balances tally; the intro sentence that narrated the removed animation is rewritten; the scrub track shrinks 240→200svh with beats re-mapped to fill the pin window (receipts 33–57%, fills 57–67% — no dead scroll). The §6.6 simplified payments stay demoed where they live for real: the app's Balances tab (pages.spec asserts all four, untouched). Landing spec: absence assertions for `.money-settle`/`.money-tangle`, balances contracts instead | v2.10-2 (2026-11-16) | Owner review of v2.10-1: "can you check what is this 'money-settle' do ? i think its better to remove it." — the mid-scrub vision review confirmed the block read as a crowded, confusing extra (tangle arcs crossing the cards, clipped turtle) | Owner direction |
| D43 | **Animated travel scenery behind the whole story (v2.10-2):** a new `LandingScenery.server.vue` — a fixed z-index -1 layer (the story root gains `isolation: isolate` so it stacks behind every chapter, above the app background, and never under the header / over the footer) carrying one bottom-anchored 1600×900 panorama: two gradient-faded mountain ranges, a river (animated flow dashes — the same paint-only stroke-dashoffset exception as the Plan route) into a lake with breathing ripples, and a two-band ocean lapping along the bottom edge (periodic paths, one period per seamless loop, different speeds). `width: max(100vw, 1600/900·100vh)` keeps the full scene viewport-height from 320×568 to 1440×900; river/lake sit in the x≈548–1052 crop-safe zone. All ambient loops live under `prefers-reduced-motion: no-preference` (reduce = a static painting); SDA engines additionally sink the mountains via `animation-timeline: scroll(root)`. Palette WCAG-verified numerically BEFORE writing (scripts/check-scenery-contrast.mjs — worst text-on-shape pairing 5.0:1, both schemes; Lighthouse A11y stayed 100). Zero client JS (server component), CLS 0, +0.28 KB gz CSS / +2.7 KB raw SVG — and the total SVG budget still FELL (16.87 vs 18.2 KB) because D42 removed more than the scenery adds | v2.10-2 (2026-11-16) | Owner request: "Can you add a additional background like, mountain, lake, river, ocean and it has animation also. like scenery in travel." | Owner direction |
| D44 | **Landing dark palettes actually apply now (v2.10-2 fallout fix):** a LEADING `:global(html.dark) .x` in scoped CSS compiles to a bare `html.dark { vars }` rule — the SFC compiler drops the descendant selector (the exact toolchain behavior recorded as a D39 rejection note), and the direct light values defined on the element itself always beat the inherited dark ones. Consequence since v2.10: `--lnd-water/island/guide/dot*`, `--lnd-owe` and the scenery palette never flipped — dark mode showed a pale map frame with light legend text on it (unreadable) and light-mode islands. Fix: fully-global selectors `:global(html.dark .x)` in the three components the v2.10-2 task touches (Story, Money, Scenery) — specificity (0,2,1) beats the scoped light rules (0,2,0); verified computed-value flips in the running app. LandingTurtle deliberately keeps its old form this round (its light/dark values are visually near-identical — not part of the owner's two tasks); flagged for the next pass that touches that file | v2.10-2 (2026-11-16) | Found while wiring D43: the scenery's dark palette refused to apply, and the debug (`getComputedStyle` before/after) exposed the pre-existing breakage in the shell's palette | Engineering decision |
| D47 | **Balances gets the full offline contract (v2.11):** the owner reported the raw "TypeError: Failed to fetch" on the Balances page offline and asked for the best flow/UX, pre-approving the recommendation. Implemented: read offline from a new `balances` snapshot (`{balances, settlements, expenses}`) under the standard amber "possibly outdated" banner; `browserOffline()` fast path + `isNetworkError` fallback (no doomed fetches, no supabase-js retry backoff hang); transport errors never render raw — no snapshot shows `OFFLINE_NO_SNAPSHOT` + Try again, real server errors show friendly copy; record/confirm/delete payments stay online-only by design (money writes are NOT queued — D13's FR-PWA-04 scope) and refuse offline with `OFFLINE_BLOCKED_MESSAGE` at the entry point (the record dialog does not open); `useQueueSynced` reloads the numbers after the offline queue flushes. This closes the v2.9 audit's gap #2 and polishes its gap #3 for the balances actions | v2.11 (2026-11-19) | Owner request: "in Balances Page, it says 'TypeError: Failed to fetch' what do you think is the best flow or UX for this matter ? I will go to your recommendation." | Owner direction (pre-approved) |
| D48 | **The offline trips list renders again — and reconstructs when the list snapshot is missing (v2.11):** the owner's "i cannot see the list of my trips" was a template-chain bug present since M5: the `/trips` stale banner sat inside the loading/error `v-else-if` chain, so an offline snapshot restore rendered the banner and suppressed the list. Fix layers: (1) the banner is standalone like the expenses/summary tabs (the snapshot list renders under it — new e2e contracts assert the cards, which is why this survived five versions of green offline suites); (2) `reconstructOfflineTripList` (pure, unit-tested) rebuilds the index from the per-trip snapshots already on the device when the list snapshot is missing — my-membership filter, dedupe, newest-first, `my_net_minor: null` (server-computed) so the balance badge is hidden on rebuilt rows and the banner says "the trips you've opened on this device"; (3) `app.vue` warms the `__trips_list` snapshot once per app start when online + signed in, so deep-link-only sessions no longer go offline without it | v2.11 (2026-11-19) | Owner report: "my first encounter during my offline mode is i cannot see the list of my trips. its show the offline warning that i am offline." — reproduced in the production build before the fix | Owner report (bug) |
| D49 | **The SEO surface for pasyalph.com (v2.12):** the owner asked to make the production app findable "when they research this kind of system, app, web app, features" and for guidance on the Google/marketing side. Implemented: the landing page carries the full crawler contract in its prerendered HTML — keyword-bearing title set verbatim (page-level `titleTemplate: null` after discovering the config's function template only applies post-hydration, so raw-HTML crawlers were reading bare titles), meta description, canonical + og:url from a single-source `runtimeConfig.public.siteUrl` (default `https://pasyalph.com`, `NUXT_PUBLIC_SITE_URL` override), Open Graph + `summary_large_image` Twitter tags with a generated 1200×630 brand card (`public/images/og-card.png`, PIL generator committed, excluded from the SW precache), and WebApplication JSON-LD (TravelApplication + featureList + free offer, no aggregateRating — fake ratings are a penalty risk). New prerendered Nitro routes `/robots.txt` (landing + `/auth` crawlable; the ssr:false session shells and the API disallowed — crawlers would see empty divs there) and `/sitemap.xml` (one URL — the landing — build-date lastmod). Optional `NUXT_PUBLIC_GOOGLE_SITE_VERIFICATION`/`NUXT_PUBLIC_BING_SITE_VERIFICATION` metas as the no-DNS verification fallback. The owner's half is `docs/seo-guide.md` (GSC domain verification + sitemap + request indexing, Bing import covering DuckDuckGo/Yahoo, social debugger re-scrapes, analytics options, Product Hunt/PWABuilder/communities/blog marketing surfaces, anti-patterns, maintenance). Verified by `scripts/verify-seo-v212.mjs` (19 checks against the production build) + 2 new e2e specs | v2.12 (2026-11-21) | Owner request: "i want to improve its SEO so it can find it in the internet easily when they research this kind of system, app, web app, features, etc. guide me also what should i do in my end… domain name: pasyalph.com" | Owner request (SEO) |
| D50 | **The liquid glass material system (v2.13):** the owner asked for the iOS-26 liquid-glass look with full-page consistency and freedom on the design ("i trust you"), function untouchable. Instead of restyling pages one by one, the pass builds four shared materials in `tailwind.css` (`.glass` resting surfaces without blur — backdrop-filter on list cards would tax scroll for nothing; `.glass-blur` frosted floating surfaces at 64% over the scrim; `.glass-btn` one control material; `.ios-material` redefined as the chrome) driven by shared `--glass-*`/`--btn-sheen` tokens and ≤9% emerald canvas washes, then lets the primitives (Card/Badge/Button/Input/Switch/Dialog/EmptyState/one `.field`) propagate the language to every page. The tab bar becomes a floating capsule; the expenses toolbar becomes a stat strip (total-first, member-initial cluster — the reference's per-head figure deliberately NOT copied: it is only correct for uniform equal splits and this app has exact/percentage/shares); the trips badge moves under the meta line (reference layout). **Dark mode goes live** via a client-only plugin wiring `.dark` to `prefers-color-scheme` — until v2-13 the class was never set anywhere, so the entire contrast-verified dark theme was unreachable; `color-scheme` added for native controls. One real UX gap found and fixed during the visual pass: the Record-a-payment "To" select rendered blank on a generic open (now a "Select member" placeholder; submit guard unchanged). Zero spec edits: every DOM contract held unchanged | v2.13 (2026-11-21) | Owner request: "i want the liquid glass design on IOS 27 of latest iPhone… all the buttons, toggle, cards, and other functions and design should be consistent in all pages… focus on the design and not in the function or logic" | Owner request (UI/UX) |
| D51 | **The Expenses page owner-pass (v2.13 follow-up):** three requests, one page. (1) The stat card becomes two purposeful rows — small-caps count label + member-initial cluster up top, big tabular total + Add action below — killing the single flex-wrap line whose unpredictable wrapping was the owner's "not properly aligned" report (the reference's per-head figure still deliberately absent, D50). (2) The filters move behind a `Filter` pill into the shared glass sheet: category / member / date-range on the same reactive refs (FR-EXP-10 unchanged, live-apply), an active-count dot on the pill, Clear all + Done in the footer; the toolbar becomes search-with-magnifier + that pill (the reference layout). The owner says "member", so the aria-label becomes "Filter by member" (options "Paid by X" keep the payer semantics). (3) Every row is three columns — a 40-px category icon tile (stroked line icon per category, `role="img"` aria-label), title + ONE meta line, amount + split-type pill; the category Badge is replaced by the tile, and a new `formatDateShort` ("Nov 11", month-day, in `app/lib/trips.ts`, unit-tested) plus measured geometry (rows `px-3 py-3` `gap-2.5`, 11-px caption meta) keeps the full "Nov 11 · paid by X · N sharers" on one line at 390 px (176.7 px in 177 px; longer names wrap cleanly at a space). The e2e UI-06 contract updated to open the sheet first (labels + a real category filter + search combine) — the only test edit | v2.13 Expenses follow-up (2026-11-22) | Owner request: "the first card 'Expenses' is not properly aligned… change the filter, when the button clicked, you can filter the category, member, and date range… Make the each expenses have 3 column. icon | Information Value | Price & how it split" | Owner request (UX) |
| D52 | **Settlement purpose + pairwise who-owes-whom (v2-14-1):** `settlements.expense_id`/`note` are pure metadata — the §6.4 net formula and every RLS policy are untouched (the linked expense is validated by the existing BEFORE INSERT/UPDATE guard, redefined in place); the pairwise views are display-layer only, computed client-side from rows the page already loads — the authoritative nets still come from `member_balances` exactly as before. The pairwise allocation solves each expense as a transportation problem (shares × payments) with the §6.5 greedy matcher, dropping the self-diagonal cell — the invariant "Σ pairwise cells reconstruct paid − owed exactly" is property-proven (2 × 500 random datasets) and pinned on the §6.6/§6.6b datasets. General (unlinked) payments are deliberately NOT attributed to specific expenses for the per-expense prefill (only payments that explicitly named the expense reduce its option); the prefill is additionally capped at the pair's total remaining debt, so the two numbers can never contradict | v2-14-1 (2026-12-04) | Owner report: the three Balances-page confusions; "kindly check first if the app already have this function… If not, you can fix and improve it" | Owner request (UX/data) |
| D53 | **The v2-14-2 fix pair: conditional purpose columns + per-expense outstanding (v2-14-2):** the settlements insert sends `expense_id`/`note` ONLY when set — PostgREST validates every named column against the schema cache, so `expense_id: null` on a database without the v2-14-1 migration rejected the whole insert (the owner's 400); plain payments therefore record on ANY schema, and a purpose-linked insert that still fails surfaces the actual fix (apply the migration / `supabase db push`) instead of the raw PGRST204. The expenses-list "Record payment" button shows exactly when `expenseOutstandingForMember` > 0: the expense's pairwise allocation minus payments RECORDED AGAINST THAT EXACT EXPENSE, clamped at zero — general (unlinked) payments deliberately do not clear a specific expense's button (the same non-attribution policy as the "What's it for?" options, D52), the payer's own expense never shows a button (self-diagonal cancels), and the hand-off goes to the existing `/balances?expense=<id>` prefill rather than a new dialog — one recording flow, two entry points. The button sits as a SIBLING of the row link (a button inside the anchor is invalid interactive nesting); the trip's settlements ride along with the expenses tab under a new `settlements` snapshot kind (the same FR-PWA-03 contract, so the button's truth survives offline) | v2-14-2 (2026-12-04) | Owner report: "i found a bug … Could not find the 'expense_id' column … 400 (Bad Request); create a record button on each expenses that not yet paid; make the list per line on the balance modal not in one to make it readable" | Owner report (bug + UX) |
| D54 | **The v2-14-11 answer — improve, don't remove, but fix the geometry the button lived in:** the per-row payment entry stays (it was the owner's own v2-14-2 ask; removal buries the flow two navigations deep) but is reborn as a compact soft-tinted "Pay ₱X" chip (h-7, 11-px semibold tabular, banknote icon, bg-primary/10 — the D51 token pairing) on a trailing line right-aligned under the amount column, carrying the exact outstanding amount (the number the dialog prefills) instead of 141 px of outlined chrome; same href hand-off, attribution (D53) and offline truth, sibling placement, aria-name "Record payment for <title> — pay ₱X". The measurement that reframed the whole complaint: the expenses page root was still the v2-14-9 bare single-column grid, and the REBUILT v2-14-10 tree measured docScrollW = 473 on a 390-px phone — the page had a sideways scroll all along and the record buttons were half off-screen, so the "not appealing" verdict was as much the blowout as the button's weight; grid-cols-1 (minmax(0,1fr)) now covers the root + the filter sheet's single-column grids, and the row's middle column grew from 97–108 px truncated to 177–187 px whole. The same delivery converts the expense-detail "Pay your share" to the v2-13-3 plain-Button pattern (was the last as-child + NuxtLink anchor in that header — the anchor/button merge is what drifted in height on the owner's device); the e2e assertion follows the element (link role → button role), the v2-14-2 href-locator spec untouched | v2-14-11 (2026-12-06) | Owner report: "the 'Record Payment' button in the list is not Visually Appealing to my eyes, what is the best solution … remove … or improve the button to make it aesthetic UI/UX? 2. the 'Pay your share' button inside the Expenses Details is not same height with the other button like the edit and delete" | Owner report (UX) |

---

## Test status at v2.10-2 delivery (all gates re-run on this tree)

| Layer | Result | Notes |
|---|---|---|
| Lint (NFR-MNT-03, hardening) | ✅ 0 findings | `npm run lint` — clean on the final v2.10-2 tree (Money rewrite, the new Scenery component, the Story isolation/dark edits, the updated landing spec) |
| Type check (NFR-MNT-03, hardening) | ✅ 0 errors | `npm run typecheck` — clean (the scenery is a prop-less server component; no new client types) |
| CI (§13, hardening) | ✅ workflow added | `.github/workflows/ci.yml` — unchanged |
| Unit + property + guardrail + perf (offline) | ✅ 206 pass | `npx vitest run` — unchanged (the landing adds no unit-tested logic) |
| pgTAP (local Postgres 18) | ⏳ carried from v2.2 | v2.10-2 has no SQL changes |
| Playwright mocked | ✅ 44 pass (+10 env-gated skipped) | 54 total: pages 27, smoke 7, tour 2, landing 8 — the landing spec updated for v2.10-2 (settle/tangle absence, balances contracts incl. the five net rows and the ± endpoints, scenery presence + reduced-motion `animation-name: none`, turtle count ≥3); full suite green in 3.6 min; landing+smoke re-run green against the PRODUCTION build (15/15) |
| `nuxt build` | ✅ | Green; the five `.server.vue` landing chapters (Scenery now among them) verified absent from every client chunk; the only build log note is the known no-`.env` `SUPABASE_KEY` warning |
| Bundle budget (NFR-PERF-06) | ✅ 171.7 / 300 KB | Unchanged from v2.10 — the scenery is a server component (zero client JS) |
| Landing budgets (D39/D42/D43) | ✅ all green | Landing CSS 4.56 KB gz minified (budget 8; the same measurement on the v2.10-1 components gives 4.28 — the scenery's +0.28); inline SVG 16.87 KB raw / 10 elements in the prerendered HTML (budget 25; was 18.2/11 — the removed tangle + one turtle render more than pay for the scenery); page HTML 58.6 KB raw |
| Lighthouse mobile (NFR-PERF-01/UX-04) | ✅ 97 | v2.10-2 run on the final build: Perf **97** / A11y **100** / BP 100 / LCP 1.21 s (v2.10-1: 95/100/1.22 — the trimmed Money chapter more than covers the scenery's paint; the pre-verified palette kept A11y at 100) |
| Landing page (D39, v2.10-2 pass) | ✅ specs + visual pass | 8 e2e specs green (dev + prod); vision review of the two changes: hero/plan/money-mid/money-end/final + desktop 1440 (mountain fade) + dark hero + dark money — scenery subtle in both schemes, the settle block gone, no overflow, all text readable; scenery palette additionally verified numerically before writing (scripts/check-scenery-contrast.mjs — worst text-on-shape pairing 5.0:1) |
| Dark mode (D44) | ✅ computed-value verified | `--lnd-water` → oklch(0.31 0.04 225), `--lnd-owe` → 0.78, `--scn-far` → 0.232 with `html.dark` set — the palettes now actually flip (they silently hadn't since v2.10); map frame + islands + owes bars + scenery all render dark in the vision review |
| Install card (D31/D32) / Manifest link (D33/D34) / Hero CTA (D35) / Place search (v2.4) | ✅ carried | Untouched by v2.10-2; the smoke/pages suites that cover them re-ran green in the full pass |
| E2E-08 (M5 exit, carried) | ⏳ env-gated | Needs the hosted project |
| Real-device pass | ⏳ manual | Checklist: the landing on iPhone Safari 26 / an iOS ≤ 18 device / a mid-range Android — eyeball the two v2.10-2 changes (the Money chapter ending on the balances with no payments card; the scenery animating — waves lapping, river flowing, mountains sinking on scroll — and static under reduced motion), then the carried v2.10-1/v2.10 items |

**To run the full local verification:** `npm run lint && npm run typecheck &&
npm test && npm run build && npm run check:budget && npm run perf:lighthouse`
(plus `supabase db test` for pgTAP and `npm run test:e2e` for Playwright).
Against the deployed site: `E2E_BASE_URL=https://pasyal.vercel.app npm run
perf:lighthouse`.

---

## Test status at v2.10-1 delivery (all gates re-run on this tree)

| Layer | Result | Notes |
|---|---|---|
| Lint (NFR-MNT-03, hardening) | ✅ 0 findings | `npm run lint` — clean on the final v2.10-1 tree (four landing components + the extended landing spec) |
| Type check (NFR-MNT-03, hardening) | ✅ 0 errors | `npm run typecheck` — clean (unchanged component shapes; server-component islands type-check as before) |
| CI (§13, hardening) | ✅ workflow added | `.github/workflows/ci.yml` — npm ci → lint → typecheck → test → build → check:budget on push/PR (unchanged) |
| Unit + property + guardrail + perf (offline) | ✅ 206 pass | `npm test` — unchanged (the landing adds no unit-tested logic; all 206 re-run green) |
| pgTAP (local Postgres 18) | ⏳ carried from v2.2 | v2.10 has no SQL changes; run `supabase db test` before the hosted push |
| Playwright mocked | ✅ 44 pass (+10 env-gated skipped) | 54 total: pages 27, smoke 7, tour 2, landing 8 — the 390×844 content spec extended with the v2.10-1 contracts (split lines incl. "no Ella", all four payment rows, plan time lines, `.map-member` count, legend chip texts); full suite green, landing+smoke also re-run green against the PRODUCTION build |
| `nuxt build` | ✅ | Green; the four `.server.vue` chapters verified absent from every client chunk; the only build log note is the known no-`.env` `SUPABASE_KEY` warning |
| Bundle budget (NFR-PERF-06) | ✅ 171.7 / 300 KB | +5.8 KB over v2.9 (island runtime + the client-side story/hero/finale/turtle/composable); check:budget green |
| Landing budgets (D39/D40/D41) | ✅ all green | Landing CSS 5.05 KB gzipped (budget 8; 4.46 at v2.10 — the fix round's rules; still route-split, zero landing CSS in `entry.css`); inline SVG 18.2 KB raw / 11 elements (budget 25; person badges + name labels); page HTML 58.2 KB raw / 11.2 KB gz |
| Lighthouse mobile (NFR-PERF-01/UX-04) | ✅ 95 | v2.10-1 run on the final build: Perf 95 / A11y **100** / BP 100 / LCP 1.22 s (the legend-chip recolor — colored text on the water frame failed color-contrast at 95 — was the fix back to 100). v2.10 reference: median 95 over 9 runs (89–97), same LCP band |
| Landing page (D39, v2.10-1 pass) | ✅ specs + visual pass | 8 e2e specs green (dev + prod); v2.10-1: before/after vision review of all four fixes (hero hint, plan cards, money rest+mid+dark, map light+dark) and a new 6-viewport pinned-stage fit harness (320×568 / 360×640 / 390×844 / 414×896 / 768×1024 / 1440×900 — settle card, receipts, plan cards, map frame all inside their stages, zero horizontal overflow, hint centered ≥640 px and clear of the turtle); real-device Safari 26 / iOS ≤ 18 / Android spot-check listed for the owner |
| Install card (D31/D32, v2-6-3 lineage bytes since v2.7.2) | ✅ carried | Untouched by v2.10 (settings page unchanged); re-verify on the next pass that touches it |
| Manifest link (D33/D34) | ✅ carried | `nuxt.config.ts` untouched by v2.10; behavior unchanged |
| Hero CTA (D35, v2.7) | ✅ spec green | Preserved verbatim in the new hero AND extended to the finale (both tested signed-out and signed-in); the smoke assertion updated to `.first()` because the story carries the CTAs in two chapters |
| Place search first try + maps links (v2.4) | ✅ carried | Untouched by v2.10 (pages.spec untouched); assertion counts unchanged in the run |
| E2E-08 (M5 exit, carried) | ⏳ env-gated | Needs the hosted project |
| Real-device pass | ⏳ manual | Checklist: the landing story on iPhone Safari 26 (scrubbed chapters pin and scrub; the turtle blinks and its pupils drift) and on an iOS ≤ 18 device (the static fallback: every chapter readable, nothing pinned) plus a mid-range Android — eyeball the four v2.10-1 fixes there (hint placement, consistent day cards, the money tally, the named map badges); then the Account page without the User ID row, the consent sheet over the map on a phone (D30), the single install button per platform (D32), the address-bar install icon on desktop Chrome/Edge (D33), the hero/finale CTAs following the session (v2.7/v2.10), and the "Sign up with Google" button on the Sign Up page starting Google's consent screen (v2.8) |

**To run the full local verification:** `npm run lint && npm run typecheck &&
npm test && npm run build && npm run check:budget && npm run perf:lighthouse`
(plus `supabase db test` for pgTAP and `npm run test:e2e` for Playwright).
Against the deployed site: `E2E_BASE_URL=https://pasyal.vercel.app npm run
perf:lighthouse`.

---

## Open items (owner)

Resolved by the owner's 2026-11-11 review: D2 signed off; D12–D19
accepted; Q-17 → Google-only pilot (D20); CI approved and shipped (D21);
lint/type tooling approved and shipped (D22); FR-EXP-08 stays deferred.
Later the same day: the **post-review hotfix** landed (D24 grants
migration, auth error surfacing, NUXT_B3011 fix) — review it alongside
M6 + hardening before M7.

1. **Deploy v2.10 (owner):** the landing page is now the six-chapter
   scroll story (D39) — no migration, no dashboard change, nothing to
   configure (the Google sign-up button and offline audit from v2.9 ride
   along). After deploying, check on a phone: scroll the landing — the
   route draws itself and the day cards stack (Plan), the receipts drop
   and the debts collapse into "Dan pays Ana ₱5,500" (Money), the pins
   and member dots move (Map), the turtle blinks and watches your scroll
   throughout; check an iPhone on iOS ≤ 18 too — the chapters read as a
   plain stacked page there (the fallback), all content visible; with
   Reduce Motion on, the same static layout shows on every device. Then
   the standing checks: "Sign up with Google" on `/auth/signup`; the
   landing signed in (one "My Trips" button → Trips page — now in BOTH
   the hero and the finale) and signed out (both account CTAs); the
   install card on Android and iPhone; the address-bar install icon on
   desktop Chrome/Edge. Offline behavior follows `offline-mode-state.md`
   §8 (production build only — dev serves no service worker).
2. **Review the M6 + hardening + hotfix + iOS-pass + v2.2 + v2.3 +
   v2.6.x + v2.7.x + v2.8 + v2.9 + v2.10 delivery**: the summary/export/activity screens, the
   CI workflow, the lint/type cleanup, the hardening bug fixes (D23),
   the hotfix (D24) — the iOS UI pass (`style-guide.md`, the restyled
   screens, decisions D25–D27) — v2.2 (the tour, decisions D28/D29) —
   v2.3 (decision D30) — v2.6/v2.6.1 (the install-card direct actions
   and one-button-per-platform, decisions D31/D32) — v2.6.2/v2.6.3
   (the manifest-link installability fix and its dev-only gate,
   decisions D33/D34) — v2.7 (the hero CTA, decision D35, plus the
   recycle #3 restoration documented in its section) — v2.7.2 (the
   two flagged files returned to the delivered bytes, decision D36) —
   and v2.8 (Google sign-up on the Sign Up page, decision D37, plus
   the recycle #4 restoration documented in its section). Then M7 can
   start.
3. **Apply the grants hotfix migration to the hosted project FIRST** —
   without it every table query through supabase-js fails with `42501
   permission denied` (your `currencies` error): paste
   `supabase/migrations/20261111130000_m6_hotfix_data_api_grants.sql`
   into the Supabase SQL editor (or `supabase db push`). Pure
   GRANT/REVOKE, safe to re-run. See README → Troubleshooting.
4. **Re-apply the fixed M4 migration to the hosted project** (SQL-editor
   route, per your decision): paste
   `supabase/migrations/20261108150000_m4_live_location.sql` into the
   Supabase SQL editor — the DDL is drop-if-exists guarded, so the re-run
   is safe; the failed run applied nothing. Then run E2E-07/09.
5. **Local `.env` check (from your review):** the sign-up failure with
   "No API key found in request" means `SUPABASE_KEY` was missing or left
   at the placeholder — `cp .env.example .env`, paste the publishable
   key (Dashboard → Settings → API), restart `npm run dev`. For email
   sign-up tests keep "Confirm email" OFF (D20); with it ON, Supabase's
   hosted email validator can reject valid addresses
   (`email_address_invalid`, your `ej@gmail.com` case) — Google sign-in
   is the pilot path anyway.
6. **Run the hosted E2E suite** (carried): fill `.env`, then
   `npm run test:e2e` — E2E-08 (offline add → queue → reconnect → sync →
   exactly one expense) plus E2E-02/04/05/06/07/09/11/12/13 from M2–M4.
   E2E-04/05/06 now also exercise the fixed itinerary order and the
   fixed place-search proxy against the real project.
7. **Run the perf checks after your next deploy** —
   `E2E_BASE_URL=https://pasyal.vercel.app npm run perf:lighthouse` — a
   real-network LCP run is the better NFR-PERF-01 evidence than the
   localhost lab number.
8. **Real-device install/offline pass** (FR-PWA-01/02, §12.2) — Android
   Chrome install + airplane mode, iOS Safari A2HS, queue survival across
   an app restart, the update banner after a redeploy, plus the field
   checks for NFR-PERF-01/02/03/05 (LCP, add-expense time, location
   latency, map panning).
9. **Before the pilot (M7)**: production tile key (Stadia →
   `MAP_TILE_URL`/`MAP_TILE_ATTRIBUTION` in Vercel), the Google provider
   setup in the Supabase dashboard, Q-18 (trademark/logo) and Q-19
   (permanent domain — one domain also unblocks FR-AUTH-10/Resend).
10. **Watch, decide later**: `npm audit` — 29 transitive build/dev
   findings (2 low, 27 moderate), every automated fix a semver-major
   downgrade (README → Troubleshooting); repo-wide file-mode
   normalization (755 → 644, cosmetic, predates M6) — say the word and it
   lands as one separate chore commit.

Deferred by design (§14.3 cut list or milestone boundaries): FR-ITN-07,
FR-ITN-10 (→ M5 done), FR-MAP-07, FR-EXP-08/11/13/14, FR-FX-02..08,
FR-AUTH-06; offline expense-detail reading and offline destructive
actions (D13); bulk map region downloads (Phase 2, §17). FR-SUM-04 was
implemented in M6 despite the cut list (cheap once the engine existed).

---

## How to work on the next milestone (M7 — Demo and pilot readiness)

Read SPEC §5.12 (DEMO), §5.14 (LEG), §2.2 (success criteria), §12.2's
real-device matrix and §14.2's M7 line first. Scope: seed data +
"Demo trip" generation (FR-DEMO-01/02 — one action creates the Japan
Trip scenario: members, itinerary, expenses, settlements; reset restores
it under 10 s), demo isolation (FR-DEMO-03 — flagged records and a
separate demo account), the optional presenter checklist (FR-DEMO-04,
Could), the privacy policy + terms pages (FR-LEGAL-01 — AI-drafted draft
is acceptable for the owner-and-friends tier per NFR-PRIV-05) and the
location-consent versioning (FR-LEGAL-02 — timestamp + policy version
per user and trip; needs a small migration, so the Supabase CLI
migrations rule applies), then rehearsals toward SC-01 and §12.4's
release criteria. The demo data should reuse the §6.6 dataset (already
pinned by tests) and the M4 demo route/members (D11). No new stack items
are mandated for M7. Definition of done now includes the hardening gates:
`npm run lint` and `npm run typecheck` clean, CI green on GitHub, and —
since D24 — every new table/view/sequence migration carries its own
explicit Data API GRANTs (the pgTAP grant assertions will catch a miss).
Remember: the hosted grants + M4 migration re-applies (open items 2–3)
must happen before E2E-07/09 can pass.
