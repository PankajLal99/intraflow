---
name: saas-conversion-optimization
description: Honest, product-led SaaS conversion and CTA integrity for IntraFlow. Use when placing CTAs, structuring pricing comparisons, or designing the signup/demo/tutorial conversion funnel without fake urgency or inaccurate claims.
---

# SaaS Conversion Optimization (IntraFlow)

## Purpose
Convert visitors into IntraFlow workspace creators by clearly demonstrating the product's value—**see, test, and control WhatsApp workflows**—while preserving every existing CTA destination, pricing truth, and product boundary.

## CTA Hierarchy & Funnel Integrity
1. **Primary CTA**: Create workspace / Start free (`/signup` or `/onboarding` — verify exact existing destination in `frontend/src/app/`).
2. **Secondary CTA**: Try interactive demo (`/demo`).
3. **Tertiary CTA**: Read tutorial (`/tutorial`).
4. **Auth & Post-Registration Flows**:
   - Sign in (`/login`).
   - Connect ChatGPT / Gemini via OAuth 2.1 PKCE MCP (`/oauth/authorize`, **only after registration**).
   - India launch pricing (`/whatsapp-automation-pricing-india`).

## Workflow
1. **Audit Before Editing**: Record every existing CTA label, destination URL, and auth requirement before modifying a page.
2. **Lead with Product Proof**: Show a real WhatsApp conversation + workflow trace before asking the user to sign up.
3. **Handle Objections Honestly**:
   - Emphasize `Draft → Test → Approve → Activate` (users never risk untested replies going live).
   - Explain OpenWA Linked Devices pairing and consent/anti-spam safety clearly.
   - Keep India pricing and plan allowances transparent and sourced from `PricingUsageView.tsx` / backend data.
4. **Eliminate Friction**: Keep `/demo` usable without registration and `/tutorial` copyable (MCP server URL & prompt controls).

## Implementation Rules
- **NEVER** change a CTA's destination URL or semantic action to simplify a layout.
- **NEVER** invent customer logos, testimonials, live user counters, fake scarcity timers, or unverified security certifications.
- **NEVER** imply that an unregistered visitor can authorize ChatGPT/Gemini MCP in one click without registering first.
- **NEVER** use inert or fake buttons—every visible control must perform its stated action.

## Examples

### Typed CTA Config Preserving Route Integrity
```tsx
export const INTRAFLOW_CTAS = {
  createWorkspace: { label: 'Create workspace', href: '/signup' },
  tryDemo: { label: 'Try interactive demo', href: '/demo' },
  readTutorial: { label: 'Read tutorial', href: '/tutorial' },
  signIn: { label: 'Sign in', href: '/login' },
  viewPricing: { label: 'View India pricing', href: '/whatsapp-automation-pricing-india' },
} as const
```

## Technical References
- Existing Pricing Component: `frontend/src/components/PricingUsageView.tsx`
- Public Routes: `frontend/src/app/page.tsx`, `demo/page.tsx`, `tutorial/page.tsx`, `whatsapp-automation-pricing-india/page.tsx`, `signup/page.tsx`, `login/page.tsx`
- Website Brief: `intraflow_motion_first_website_brief.md` (Sections 2, 7, 11)
