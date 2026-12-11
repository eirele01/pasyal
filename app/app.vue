<script setup lang="ts">
import { saveSnapshot, snapshotKey } from '~/lib/offline'

const user = useSupabaseUser()
const supabase = useSupabase()

// v2.11 (FR-PWA-03): warm the trips-list snapshot once per app start
// when online and signed in. The list screen snapshots itself whenever
// it loads, but a session that only opens a trip (deep link, invite,
// landing "My Trips") would otherwise leave the trips index without a
// snapshot — and the owner's first offline encounter was exactly that:
// offline, /trips, and no list. Fire-and-forget: a failed warm never
// blocks or breaks the app (the /trips screen still snapshots itself).
async function warmTripsSnapshot() {
  if (!user.value || !navigator.onLine) return
  try {
    const { data: rows } = await supabase.rpc('my_trips_summary')
    if (rows && import.meta.client) {
      saveSnapshot(
        window.localStorage,
        snapshotKey('expenses', '__trips_list'),
        rows,
        Date.now(),
      )
    }
  } catch {
    // Offline mid-warm or storage quota — the /trips screen re-snapshots
    // on its own successful load; never surface a background failure.
  }
}

onMounted(warmTripsSnapshot)

// iOS pass (2026-11-12): on phones the signed-in header nav (Trips /
// Settings / Account / Sign out) collided with the logo — the four
// buttons never fit 390 px. Mobile now shows a single account icon that
// opens an iOS-style bottom-sheet menu; the full nav stays on ≥ sm.
const menuOpen = ref(false)

async function signOut() {
  menuOpen.value = false
  await supabase.auth.signOut()
  await navigateTo('/', { replace: true })
}
</script>

<template>
  <div class="bg-background text-foreground flex min-h-svh flex-col">
    <NuxtLoadingIndicator color="var(--color-primary)" />

    <!-- iOS pass (2026-11-12): frosted, saturating material; sticky under
         the (translucent, when installed) status bar — the safe-area
         padding drops to 0 in regular browsers.
         v2.13-2 (owner): the header's drop shadow is gone — the frosted
         chrome and the specular top edge stay, the floating shadow does
         not (a scoped override on this element only; the tab bar keeps
         its shadow). -->
    <header
      class="ios-material sticky top-0 z-50 border-b border-border/60 [box-shadow:inset_0_1px_0_0_var(--glass-highlight)]"
    >
      <div class="pt-[env(safe-area-inset-top)]">
        <div class="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-3 px-4">
        <div class="flex min-w-0 items-center gap-3">
          <NuxtLink to="/" class="flex items-center gap-2 font-semibold tracking-tight">
            <!-- v2-14-15: the header mark is the owner's new app icon — the
                 turtle/compass glyph from the master SVG (public/icons/icon.svg),
                 scaled into a 24-unit viewBox (512 → 24, optical 1.25× + a
                 compensating translate so the mark's center sits at the box
                 center, exactly the master icon's placement). The tile stays
                 the app's ONE accent (bg-primary) in both schemes, so the
                 in-app mark reads as a small cut of the home-screen icon. -->
            <span
              class="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-lg shadow-[inset_0_1px_0_0_var(--btn-sheen)]"
            >
              <svg viewBox="0 0 24 24" fill="none" class="size-5" aria-hidden="true">
                <g
                  transform="translate(-2.88 -3.06) scale(0.05859375) rotate(45 256 256) translate(0 -22)"
                  fill="currentColor"
                >
                  <path
                    d="M 256 92 C 276 92, 286 108, 282 128 C 278 142, 268 149, 256 149 C 244 149, 234 142, 230 128 C 226 108, 236 92, 256 92 Z"
                  />
                  <path
                    d="M 202 160 C 162 158, 122 192, 118 242 C 116 262, 122 276, 130 276 C 140 274, 146 244, 158 208 C 170 182, 206 172, 206 164 C 206 161, 204 160, 202 160 Z"
                  />
                  <path
                    d="M 310 160 C 350 158, 390 192, 394 242 C 396 262, 390 276, 382 276 C 372 274, 366 244, 354 208 C 342 182, 306 172, 306 164 C 306 161, 308 160, 310 160 Z"
                  />
                  <path
                    d="M 172 342 C 160 358, 156 380, 160 392 C 164 400, 178 398, 194 384 C 202 376, 198 368, 186 356 C 178 348, 176 338, 172 342 Z"
                  />
                  <path
                    d="M 340 342 C 352 358, 356 380, 352 392 C 348 400, 334 398, 318 384 C 310 376, 314 368, 326 356 C 334 348, 336 338, 340 342 Z"
                  />
                  <path
                    d="M 178 252 A 78 74 0 1 1 334 252 C 334 306, 276 374, 256 374 C 236 374, 178 306, 178 252 Z"
                    stroke="currentColor"
                    stroke-width="34"
                    stroke-linejoin="round"
                    fill="none"
                  />
                  <path
                    fill-rule="evenodd"
                    d="M 256 208 L 292 274 L 256 340 L 220 274 Z M 256 263 A 11 11 0 1 0 256 285 A 11 11 0 1 0 256 263 Z"
                  />
                </g>
              </svg>
            </span>
            Pasyal
          </NuxtLink>

          <!-- M5: network + sync status + PWA update prompt (FR-PWA-04/05/06). -->
          <NetStatus />
        </div>

        <!-- The Supabase session lives in the browser, so the account area is
             rendered client-side only to avoid hydration mismatches. -->
        <ClientOnly>
          <!-- ≥ sm: the full nav. v2-14-17: Explore joins the app links
               (the discovery surface; signed-in only, like every app
               page — plan §1.2). -->
          <nav v-if="user" class="hidden items-center gap-1.5 sm:flex" aria-label="Account">
            <Button variant="ghost" size="sm" as-child>
              <NuxtLink to="/trips">Trips</NuxtLink>
            </Button>
            <Button variant="ghost" size="sm" as-child>
              <NuxtLink to="/explore">Explore</NuxtLink>
            </Button>
            <Button variant="ghost" size="sm" as-child>
              <NuxtLink to="/settings">Settings</NuxtLink>
            </Button>
            <Button variant="ghost" size="sm" as-child>
              <NuxtLink to="/account">Account</NuxtLink>
            </Button>
            <Button variant="outline" size="sm" @click="signOut">Sign out</Button>
          </nav>
          <!-- < sm: one account icon → iOS menu sheet. -->
          <Button
            v-if="user"
            variant="ghost"
            size="icon"
            class="sm:hidden"
            aria-label="Open account menu"
            @click="menuOpen = true"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              class="size-6"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8.5v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1"
              />
            </svg>
          </Button>
          <nav v-else class="flex items-center gap-1.5" aria-label="Account">
            <Button variant="ghost" size="sm" as-child>
              <NuxtLink to="/auth/signin">Sign in</NuxtLink>
            </Button>
            <Button size="sm" as-child>
              <NuxtLink to="/auth/signup">Sign up</NuxtLink>
            </Button>
          </nav>
          <template #fallback>
            <div class="size-20" aria-hidden="true" />
          </template>
        </ClientOnly>
        </div>
      </div>
    </header>

    <main class="flex-1">
      <NuxtPage />
    </main>

    <!-- v2.13-7 (owner): the global footer is REMOVED. On medium-to-large
         screens it was structurally invisible on every trip screen — the
         fixed docked tab bar (v2.13-2, visible at every width) covers the
         last 68 px of the document, and the footer's sm:pb-5 clearing
         padding (20 px) was never enough to lift its text above it; even
         fully scrolled it sat entirely behind the glass. Making it clear
         the bar would have meant either a global ~80 px dead gap on the
         many screens with NO tab bar (trips list, settings, account,
         auth, join) or coupling this global shell to per-page chrome.
         Nothing of substance is lost: the brand line lives in the sticky
         header on every screen, and the "opt-in, off by default" privacy
         line is already stated verbatim in more relevant places — the
         landing hero, the landing map section, the sign-in and join
         screens, and the location consent sheet. The docked tab bar is
         the app's bottom chrome; a document footer behind it was a
         website pattern this PWA does not need. -->

    <!-- ── Mobile account menu (iOS pass, 2026-11-12) ───────────────────
         Phone-width replacement for the header nav: an inset-grouped list
         in the shared bottom sheet. -->
    <Dialog v-model:open="menuOpen">
      <DialogContent class="max-w-md">
        <DialogHeader>
          <DialogTitle class="text-base">Account</DialogTitle>
          <DialogDescription class="truncate">{{ user?.email }}</DialogDescription>
        </DialogHeader>
        <nav
          aria-label="Account menu"
          class="rounded-xl border border-border/70 bg-card/40 shadow-[inset_0_1px_0_0_var(--glass-highlight)]"
        >
          <NuxtLink
            to="/trips"
            class="hover:bg-accent/50 flex items-center justify-between border-b border-border/70 px-4 py-3.5 text-sm font-medium active:bg-accent/60"
            @click="menuOpen = false"
          >
            Trips
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" class="text-muted-foreground/50 size-5" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="m9 18 6-6-6-6" />
            </svg>
          </NuxtLink>
          <NuxtLink
            to="/explore"
            class="hover:bg-accent/50 flex items-center justify-between border-b border-border/70 px-4 py-3.5 text-sm font-medium active:bg-accent/60"
            @click="menuOpen = false"
          >
            Explore
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" class="text-muted-foreground/50 size-5" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="m9 18 6-6-6-6" />
            </svg>
          </NuxtLink>
          <NuxtLink
            to="/settings"
            class="hover:bg-accent/50 flex items-center justify-between border-b border-border/70 px-4 py-3.5 text-sm font-medium active:bg-accent/60"
            @click="menuOpen = false"
          >
            Settings
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" class="text-muted-foreground/50 size-5" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="m9 18 6-6-6-6" />
            </svg>
          </NuxtLink>
          <NuxtLink
            to="/account"
            class="hover:bg-accent/50 flex items-center justify-between px-4 py-3.5 text-sm font-medium active:bg-accent/60"
            @click="menuOpen = false"
          >
            Account
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" class="text-muted-foreground/50 size-5" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="m9 18 6-6-6-6" />
            </svg>
          </NuxtLink>
        </nav>
        <Button variant="outline" class="text-destructive w-full" @click="signOut">
          Sign out
        </Button>
      </DialogContent>
    </Dialog>

    <!-- Onboarding tour overlay (owner-requested, 2026-11-13): auto-starts
         for fresh accounts on /trips; replayable from Settings. -->
    <AppTour />
  </div>
</template>
