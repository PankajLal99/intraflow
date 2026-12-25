import { expect, test } from '@playwright/test'

const BASE_URL = process.env.BASE_URL || 'http://localhost:3100'

const PUBLIC_ROUTES = [
  '/',
  '/demo',
  '/tutorial',
  '/openwa-whatsapp-automation',
  '/dental-clinic-whatsapp-automation',
  '/whatsapp-automation-pricing-india',
  '/privacy-policy',
  '/data-policy',
  '/terms',
  '/security',
]

const MOBILE_WIDTHS = [360, 375, 390, 430]

for (const route of PUBLIC_ROUTES) {
  test(`route ${route} loads with HTTP 200, visible H1, and no console errors`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })

    const res = await page.goto(`${BASE_URL}${route}`)
    expect(res?.status()).toBe(200)
    await expect(page.locator('h1').first()).toBeVisible()
    expect(errors).toEqual([])
  })
}

test('no horizontal overflow across mobile target widths on key public pages', async ({ page }) => {
  for (const route of ['/', '/demo', '/tutorial', '/openwa-whatsapp-automation', '/dental-clinic-whatsapp-automation', '/whatsapp-automation-pricing-india']) {
    for (const width of MOBILE_WIDTHS) {
      await page.setViewportSize({ width, height: 844 })
      await page.goto(`${BASE_URL}${route}`)
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      )
      expect(overflow, `Horizontal overflow at ${width}px on ${route}`).toBe(false)
    }
  }
})

test('homepage hero walkthrough, branch switcher, FAQ accordion, and CTAs work', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(`${BASE_URL}/`)

  // Hero CTAs & 34-day launch countdown
  await expect(page.getByText(/Limited-time free launch:/i)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Create OpenWA workspace' })).toHaveAttribute(
    'href',
    '/signup?plan=starter'
  )
  await expect(page.getByRole('link', { name: 'Try interactive demo' })).toHaveAttribute(
    'href',
    '/demo'
  )

  // Hero replay button
  const replayBtn = page.getByRole('button', { name: /Play walkthrough|Playing/i })
  await expect(replayBtn).toBeVisible()
  await replayBtn.click()

  // Branch simulator
  await page.getByRole('button', { name: 'Simulate: Needs specialist (No)' }).click()
  await expect(page.getByText('Branch: NO')).toBeVisible()

  // FAQ accordion toggle
  const secondFaq = page.getByRole('button', { name: /Can ChatGPT or Gemini configure/i })
  await secondFaq.click()
  await expect(secondFaq).toHaveAttribute('aria-expanded', 'true')
})

test('/demo interactive scenarios, custom message, step inspector, and replay work', async ({ page }) => {
  await page.goto(`${BASE_URL}/demo`)
  await expect(page.getByText('Test mode', { exact: true })).toBeVisible()

  await page.getByRole('tab', { name: 'Order tracking inquiry' }).click()
  await expect(page.getByText('Where is my order ORD-1001?')).toBeVisible()

  await page.getByRole('button', { name: 'Replay trace' }).click()
  await expect(page.getByText('Order ORD-1001 is packed and leaves the warehouse today.')).toBeVisible({
    timeout: 4000,
  })

  // Click trace step to inspect
  await page.getByRole('button', { name: /Parent Guard review/i }).click()
  await expect(page.getByText('Inspector · Parent Guard review')).toBeVisible()

  // Approve draft toggle
  await page.getByRole('button', { name: 'Approve draft' }).click()
  await expect(page.getByRole('button', { name: 'Approved (Demo)' })).toBeVisible()

  // Send custom WhatsApp test message
  await page.getByLabel('Send a custom test WhatsApp message').fill('Where is ORD-9021?')
  await page.getByRole('button', { name: 'Send test' }).click()
  await expect(page.getByText('Order ORD-9021 is packed and scheduled for dispatch today (sample response).')).toBeVisible({
    timeout: 4000,
  })

  // Run MCP preset
  await page.getByRole('button', { name: 'Interactive Menu & Lead Capture' }).click()
  await expect(page.getByText('3/3 tools executed')).toBeVisible({ timeout: 4000 })
})

test('/tutorial step tabs and copy controls work', async ({ page }) => {
  await page.goto(`${BASE_URL}/tutorial`)
  await page.getByRole('tab', { name: /Step 02:/i }).click()
  await expect(page.getByRole('button', { name: 'Copy URL' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Copy Prompt' })).toBeVisible()
})

test('/dental-clinic-whatsapp-automation interactive story and replay work', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(`${BASE_URL}/dental-clinic-whatsapp-automation`)
  await expect(page.getByText('Illustrative real-life workflow · Fictional clinic')).toBeVisible()
  await page.getByRole('button', { name: /Replay journey/i }).click()
  await expect(page.getByRole('button', { name: /The incoming message/i })).toBeVisible()
})

test('reduced-motion mode renders homepage cleanly', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(`${BASE_URL}/`)
  await expect(page.locator('h1').first()).toBeVisible()
  await expect(page.getByText('Trace verified · 200ms')).toBeVisible()
})

test('all public routes have SEO metadata, canonical URL, OpenGraph tags, and crawl endpoints', async ({ page, request }) => {
  for (const route of PUBLIC_ROUTES) {
    await page.goto(`${BASE_URL}${route}`)
    const title = await page.title()
    expect(title.length, `Empty <title> on ${route}`).toBeGreaterThan(5)

    const description = await page.locator('meta[name="description"]').getAttribute('content')
    expect(description?.length ?? 0, `Missing meta description on ${route}`).toBeGreaterThan(20)

    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href')
    expect(canonical, `Missing canonical on ${route}`).toBeTruthy()

    const ogTitle = await page.locator('meta[property="og:title"]').getAttribute('content')
    expect(ogTitle, `Missing og:title on ${route}`).toBeTruthy()
  }

  for (const endpoint of ['/robots.txt', '/sitemap.xml', '/llms.txt', '/llms-full.txt', '/manifest.webmanifest']) {
    const res = await request.get(`${BASE_URL}${endpoint}`)
    expect(res.status(), `${endpoint} did not return 200`).toBe(200)
  }
})
