/**
 * v2-14-15 visual review — the owner's new app icon everywhere it lives:
 *   • the header mark (turtle/compass glyph in the bg-primary tile),
 *   • the SVG favicon link (served alongside the 64px PNG fallback),
 *   • the regenerated PWA icon set + apple-touch + OG card (checked in
 *     the asset generation step; this pass pins what the SERVER does).
 *
 * Production build (node .output; port 4176). Light + dark, desktop
 * 1280×800 and phone 390×844, plus a 4× zoom of the header logo.
 *
 * Objective checks printed to stdout:
 *   - logo tile geometry (28×28, radius) and computed bg (the app accent),
 *   - the glyph's seven mark paths, rendered at 20px,
 *   - the head's icon link ORDER (PNG then SVG — Chromium keeps the last),
 *   - /icons/icon.svg + the manifest's icon entries + the SW precache
 *     all resolve (200) in production.
 *
 * Run: node scripts/visual-v21415.mjs   (build first; server on 4176)
 * OUT_DIR=/tmp/v21415-shots to override.
 */
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const PORT = 4176
const BASE = `http://localhost:${PORT}`
const OUT = process.env.OUT_DIR ?? '/tmp/v21415-shots'
mkdirSync(OUT, { recursive: true })

// Production server for this pass (the manifest/SW surface is prod-only).
const server = spawn('node', ['.output/server/index.mjs'], {
  env: { ...process.env, PORT: String(PORT), NITRO_PORT: String(PORT) },
  stdio: 'ignore',
})
await sleep(2500)

const browser = await chromium.launch()
const results = []
const check = (name, ok, detail = '') => {
  results.push([ok, name, detail])
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`)
}

try {
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({
      colorScheme: scheme,
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 2,
    })
    const page = await ctx.newPage()
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })

    if (scheme === 'light') {
      // ── Objective: the header mark ─────────────────────────────────
      const tile = page.locator('header span.bg-primary').first()
      const box = await tile.boundingBox()
      check('logo tile 28×28', Math.round(box.width) === 28 && Math.round(box.height) === 28,
        `${Math.round(box.width)}×${Math.round(box.height)}`)
      const styles = await tile.evaluate((el) => {
        const cs = getComputedStyle(el)
        return { bg: cs.backgroundColor, radius: cs.borderRadius }
      })
      // Light scheme check (dark is pinned by the dark screenshots below):
      // --primary is emerald-700 oklch(0.508 0.118 165.612) in light.
      check('logo tile bg is the app accent (oklch emerald-700)',
        styles.bg.includes('oklch(0.508 0.118 165.612)'), styles.bg)
      check('logo tile rounded-lg', parseFloat(styles.radius) >= 7, styles.radius)
      const glyph = tile.locator('svg')
      const gbox = await glyph.boundingBox()
      check('glyph renders at 20px', Math.round(gbox.width) === 20, `${Math.round(gbox.width)}px`)
      // Rendered centering, from the live geometry: the union of every
      // mark path's client rect (fill + stroke, as painted) vs the svg
      // element's own rect — both in page pixels. (getBBox() is NOT used:
      // it reports unclipped path geometry outside the viewBox.)
      const centering = await glyph.evaluate((el) => {
        const paths = [...el.querySelectorAll('path')]
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
        for (const p of paths) {
          const r = p.getBoundingClientRect()
          x0 = Math.min(x0, r.left); x1 = Math.max(x1, r.right)
          y0 = Math.min(y0, r.top); y1 = Math.max(y1, r.bottom)
        }
        const s = el.getBoundingClientRect()
        return {
          markCx: (x0 + x1) / 2, markCy: (y0 + y1) / 2,
          svgCx: (s.left + s.right) / 2, svgCy: (s.top + s.bottom) / 2,
          svgW: s.width,
        }
      })
      check('rendered mark centered in its box',
        Math.abs(centering.markCx - centering.svgCx) < centering.svgW * 0.04 &&
        Math.abs(centering.markCy - centering.svgCy) < centering.svgW * 0.04,
        `mark center (${centering.markCx.toFixed(1)}, ${centering.markCy.toFixed(1)}) vs box center (${centering.svgCx.toFixed(1)}, ${centering.svgCy.toFixed(1)})`)
      const paths = await tile.locator('svg path').count()
      check('mark paths present (7)', paths === 7, `${paths}`)
      const wordmark = await page.locator('header a').first().innerText()
      check('wordmark "Pasyal" beside the mark', wordmark.trim().endsWith('Pasyal'), wordmark.trim())

      // ── Objective: the head's favicon links, in order ─────────────
      const links = await page.evaluate(() =>
        [...document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]')]
          .map((l) => `${l.getAttribute('rel')}:${l.getAttribute('href')}:${l.getAttribute('type') ?? ''}`))
      check('icon link order = PNG → SVG → apple-touch',
        links[0].includes('icon-64.png') && links[1].includes('icon.svg') && links[2].includes('apple-touch'),
        links.join(' | '))

      // ── Objective: production icon surfaces answer ────────────────
      const svgIcon = await page.request.get(`${BASE}/icons/icon.svg`)
      check('/icons/icon.svg 200 + image/svg+xml', svgIcon.ok() && svgIcon.headers()['content-type'].includes('svg'),
        svgIcon.headers()['content-type'])
      const manifest = await (await page.request.get(`${BASE}/manifest.webmanifest`)).json()
      const icons = manifest.icons.map((i) => `${i.src.split('/').pop()}(${i.purpose ?? 'any'})`).join(', ')
      check('manifest keeps 192/512/maskable', icons === 'icon-192.png(any), icon-512.png(any), maskable-512.png(maskable)', icons)
      const sw = await (await page.request.get(`${BASE}/sw.js`)).text()
      check('SW precaches icon.svg + icons', sw.includes('icon.svg') && sw.includes('icon-512.png') && sw.includes('apple-touch-icon.png'))
    }

    await page.screenshot({ path: `${OUT}/header-${scheme}-desktop.png`, clip: { x: 0, y: 0, width: 1280, height: 320 } })
    await page.close()
    await ctx.close()

    // Phone pass
    const pctx = await browser.newContext({
      colorScheme: scheme,
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    })
    const ppage = await pctx.newPage()
    await ppage.goto(`${BASE}/`, { waitUntil: 'networkidle' })
    await ppage.screenshot({ path: `${OUT}/header-${scheme}-phone.png`, clip: { x: 0, y: 0, width: 390, height: 240 } })
    await ppage.close()
    await pctx.close()

    // 8× zoom of the logo link for the legibility + centering review.
    const zctx = await browser.newContext({ colorScheme: scheme, viewport: { width: 1280, height: 800 }, deviceScaleFactor: 8 })
    const zpage = await zctx.newPage()
    await zpage.goto(`${BASE}/`, { waitUntil: 'networkidle' })
    await zpage.locator('header a').first().screenshot({ path: `${OUT}/logo-zoom8-${scheme}.png`, scale: 'device' })
    await zpage.close()
    await zctx.close()
  }
} finally {
  await browser.close()
  server.kill()
}

const failed = results.filter(([ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} objective checks passed`)
process.exit(failed.length ? 1 : 0)
