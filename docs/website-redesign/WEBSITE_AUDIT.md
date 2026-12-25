# IntraFlow Website Audit (`WEBSITE_AUDIT.md`)

**Date:** December 25, 2026  
**Scope:** Public-facing website (`frontend/src/app/`) and supporting components (`frontend/src/components/`).

---

## 1. Repository & Stack Baseline

- **Framework:** Next.js `14.0.4` (App Router) in `frontend/`
- **React / TypeScript:** React `^18.2.0`, TypeScript `^5.3.3`
- **Styling:** Tailwind CSS `^3.4.0` (`frontend/tailwind.config.js`, `frontend/src/app/globals.css`), `clsx`, `tailwind-merge`
- **Icons:** `lucide-react` (`^0.294.0` in `frontend/`, `^1.96.0` at repo root)
- **Motion / SVG / Testing packages (installed at repo root):** `motion` `^15.0.3`, `gsap` `^3.15.1`, `@svgdotjs/svg.js` `^3.2.12`, `@playwright/test` `^1.66.1`
  - *Note:* `frontend/Dockerfile` builds from `frontend/`. Any runtime animation package (`motion`, `gsap`) imported by `frontend/src/` must also be listed in `frontend/package.json` so `frontend` builds cleanly in isolation.
- **Dashboard / App dependencies (preserve untouched):** `react-flow-renderer`, `zustand`, `@tanstack/react-query`, `axios`.

---

## 2. Public Route Audit

| Route | File | Rendering | Current Purpose & Sections | Key Issues / Opportunities |
|---|---|---|---|---|
| `/` | `frontend/src/app/page.tsx` | Client (`'use client'`) | Hero, stats strip, 7-card features grid, ChatGPT/Gemini MCP OAuth section, 3-step OpenWA onboarding, 3 static product preview mockups, 2-card pricing, 3 static FAQ cards, gradient CTA, 4-col footer | Heavy generic blue-purple gradients & floating blur blobs; static 3-card grids; hero has no interactive WhatsApp-to-workflow animation; `'use client'` on entire page hurts SSR/SEO; lacks shared `SiteHeader`/`SiteFooter` |
| `/demo` | `frontend/src/app/demo/page.tsx` | Client (`'use client'`) | Scenario switcher (3 presets), WhatsApp simulator, 4-step static trace list, ChatGPT/Gemini MCP OAuth preview with copyable `https://mcp.intraflow.in/mcp`, bottom CTA | Trace steps appear all at once instead of animating step-by-step; no Replay button; dark-only header differs from `/` and `/tutorial` |
| `/tutorial` | `frontend/src/app/tutorial/page.tsx` | Client (`'use client'`) | 3-phase launch path, ChatGPT & Gemini OAuth 2.1 PKCE setup instructions, copyable MCP URL & sample prompt, 3-card deep-dive checklist | Clean and functional, but lacks step progress indicator, interactive visual illustrations per step, and shared header/footer |
| `/openwa-whatsapp-automation` | `frontend/src/app/openwa-whatsapp-automation/page.tsx` | Server | Product explanation, 4-step execution preview, 3 value cards, OpenWA safety callout, `<details>` FAQ accordion + `FAQPage` JSON-LD | Good copy & safety notice; standalone minimal header, no footer, static execution card |
| `/whatsapp-automation-pricing-india` | `frontend/src/app/whatsapp-automation-pricing-india/page.tsx` | Server | Launch pricing header, 2-card Starter/Professional comparison (`₹0/month`, `50 included + 100 extra`), launch allowance note | Minimal header, no footer, no link to `/tutorial` or FAQ, missing clear test-vs-live distinction in a comparison table |
| `/privacy-policy` | `frontend/src/app/privacy-policy/page.tsx` | Server (`LegalShell`) | Privacy policy + honest pricing allocation | Uses `LegalShell` (good editorial base); keep legal copy intact |
| `/data-policy` | `frontend/src/app/data-policy/page.tsx` | Server (`LegalShell`) | Multi-tenant isolation, Client MCP short-lived HS256 tokens, media handling, deletion instructions | Uses `LegalShell`; keep legal copy intact |
| `/terms` | `frontend/src/app/terms/page.tsx` | Server (`LegalShell`) | Acceptance, acceptable use/opt-in compliance, liability, contact | Uses `LegalShell`; keep legal copy intact |
| `/security` | `frontend/src/app/security/page.tsx` | Server (`LegalShell`) | TLS 1.3 via Cloudflare Zero Trust Tunnels, Parent Agent 5-stage guardrails, confirmation-bound writes | Uses `LegalShell`; keep claims strictly aligned with existing text |

### Auth & Authenticated Routes (Preserve Untouched)
- Public auth/entry routes: `/login`, `/signup`, `/choose-plan`, `/onboarding`, `/oauth/authorize`
- Authenticated routes: `/dashboard/*`, `/admin/*`
- Crawl config: `frontend/src/app/robots.ts` and `frontend/src/app/sitemap.ts` (already list all 9 public routes).

---

## 3. Shared Chrome, Mobile & Design Observations

1. **Inconsistent Header & Footer:** Each public page currently implements its own `<header>` (white on `/`, dark `slate-950` on `/demo` and `/whatsapp-automation-pricing-india`, minimal on `/openwa-whatsapp-automation`, `LegalShell` on legal pages). Only `/` has a full `<footer>`, and `LegalShell` has a legal-only footer.
2. **Generic AI Visual Patterns on `/`:** Purple-to-blue gradients on buttons, headings, and CTA banners; 7-card gradient-icon grid; `hover:scale-105` on pricing cards; blurred gradient orb in hero.
3. **Motion Baseline:** Currently only `MotionReveal.tsx` (basic `IntersectionObserver` fade+translate) and 3 CSS keyframes (`floatSlow`, `gradientShift`, `pulseRing`) in `globals.css`. No scroll-driven product story, no SVG connector path animation, and no step-by-step interactive demo trace.
4. **Assets Worth Retaining:**
   - `frontend/src/components/AiBrandLogos.tsx` (`ChatGPTLogo`, `GeminiLogo`)
   - `frontend/src/components/MotionReveal.tsx`
   - `frontend/src/components/LegalShell.tsx` (can wrap/share the unified header/footer tokens)
   - `frontend/src/app/icon.svg` & `frontend/public/favicon.ico` & `frontend/public/llms.txt`
   - All existing JSON-LD schemas (`SoftwareApplication`, `FAQPage`) and `Metadata` exports.

---

## 4. Redesign Strategy Summary

- Replace generic purple/blue AI gradients with a **restrained, high-contrast editorial system**: crisp light canvas (`#fafaf9` / `#f8fafc`), deep ink (`#0f172a`), WhatsApp/OpenWA emerald accent (`#059669` / `#10b981`), and technical slate borders.
- Refactor `/` into **9 motion-led storytelling scenes** where a WhatsApp message visibly travels through trigger → Yes/No SVG router → business guardrails → ChatGPT/Gemini OAuth MCP → visual builder → draft/test/approve lifecycle → live inbox → launch pricing → FAQ & closing loop.
- Upgrade `/demo` with animated step-by-step trace playback, replay/reset controls, and scenario switching.
- Upgrade `/tutorial` with interactive step progress, animated mini-diagrams, and preserved copyable MCP URL + prompt controls.
- Unify `/openwa-whatsapp-automation`, `/whatsapp-automation-pricing-india`, and legal pages under shared `SiteHeader` and `SiteFooter` while keeping legal pages calm and readable.
