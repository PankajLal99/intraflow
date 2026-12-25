---
name: playwright-testing
description: End-to-end, responsive, reduced-motion, CTA, and console-error verification for IntraFlow using @playwright/test (^1.66.1). Use to validate all public routes across desktop and mobile viewports after each phase.
---

# Playwright Testing (IntraFlow)

## Purpose
Verify that every public route, interactive demo scenario, tutorial copy control, CTA destination, responsive layout (`360px`, `375px`, `390px`, `430px`, `1280px`), and `prefers-reduced-motion` state works with zero console or network errors.

## Project Test Environment
- **Test Runner**: `@playwright/test` `^1.66.1` (installed at repo root with Chromium).
- **Frontend Server**: `cd frontend && npm run dev` (or `npm run build && npm run start`) on `http://localhost:3000`.
- **Public Routes to Smoke-Test**:
  - `/`
  - `/demo`
  - `/tutorial`
  - `/openwa-whatsapp-automation`
  - `/whatsapp-automation-pricing-india`
  - `/privacy-policy`
  - `/data-policy`
  - `/terms`
  - `/security`
  - `/login`, `/signup` (render & form presence checks)

## Workflow
1. **Route & Console Smoke Check**: Visit every public route, assert HTTP `200`, `<h1>` visibility, and zero `console.error` / `pageerror` / failed 5xx network requests.
2. **Responsive Overflow Check**: Test at `360x800`, `375x812`, `390x844`, `430x932`, and `1280x800`. Assert `document.documentElement.scrollWidth <= window.innerWidth`.
3. **Interactive Behaviour Checks**:
   - Homepage Hero: Play/replay walkthrough updates conversation & trace state.
   - `/demo`: Switching scenarios (`order-tracking`, `low-rating`, `human-handoff`), replaying, and verifying `Test/Demo` mode label.
   - `/tutorial`: Step navigation and copy-to-clipboard controls work.
   - FAQ accordions: Toggle via click and keyboard (`Enter`/`Space`).
4. **Reduced-Motion Check**: Emulate `reducedMotion: 'reduce'` via `page.emulateMedia({ reducedMotion: 'reduce' })` and verify all core sections are visible (`opacity: 1`).
5. **CTA Destination Check**: Verify every primary/secondary/tertiary CTA `href` resolves to the expected route.

## Examples

### Playwright Route, Overflow & Reduced-Motion Test
```ts
import { expect, test } from '@playwright/test'

const PUBLIC_ROUTES = [
  '/',
  '/demo',
  '/tutorial',
  '/openwa-whatsapp-automation',
  '/whatsapp-automation-pricing-india',
  '/privacy-policy',
  '/data-policy',
  '/terms',
  '/security',
]

const MOBILE_WIDTHS = [360, 375, 390, 430]

for (const route of PUBLIC_ROUTES) {
  test(`route ${route} loads cleanly with no console errors`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })

    const res = await page.goto(`http://localhost:3000${route}`)
    expect(res?.status()).toBe(200)
    await expect(page.locator('h1').first()).toBeVisible()
    expect(errors).toEqual([])
  })
}

test('homepage has no horizontal overflow on mobile widths', async ({ page }) => {
  for (const width of MOBILE_WIDTHS) {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('http://localhost:3000/')
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    )
    expect(hasOverflow, `Horizontal overflow detected at ${width}px`).toBe(false)
  }
})

test('homepage remains readable with prefers-reduced-motion: reduce', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('http://localhost:3000/')
  await expect(page.locator('h1').first()).toBeVisible()
})
```

## Technical References
- Package: `@playwright/test` `^1.66.1`
- Website Brief: `intraflow_motion_first_website_brief.md` (Sections 10, 13, 14)
