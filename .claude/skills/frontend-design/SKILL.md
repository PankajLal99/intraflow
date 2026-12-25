---
name: frontend-design
description: Art-directed, product-led frontend design for IntraFlow's Next.js 14 + Tailwind CSS public website. Use when designing or building any public page, section, or UI component to avoid generic AI templates and maintain editorial, high-contrast SaaS craft.
---

# Frontend Design (IntraFlow)

## Purpose
Ensure every public-facing page on IntraFlow (`/`, `/demo`, `/tutorial`, `/openwa-whatsapp-automation`, `/whatsapp-automation-pricing-india`, and legal pages) looks like a cohesive, human-art-directed SaaS product launch rather than a generic AI-generated landing page.

## Project Context & Existing Architecture
- **Framework**: Next.js 14.0.4 (App Router) in `frontend/src/app/`, React 18, TypeScript 5.3, Tailwind CSS 3.4.
- **Root Layout & Fonts**: `frontend/src/app/layout.tsx` (`Inter` font, `metadataBase: https://intraflow.in`).
- **Styling**: `frontend/src/app/globals.css`, `frontend/tailwind.config.js`.
- **Existing Shared Components**: `frontend/src/components/` (`MotionReveal.tsx`, `LegalShell.tsx`, `PricingUsageView.tsx`, `AiBrandLogos.tsx`, `CommandBar.tsx`).
- **Product Core**: OpenWA WhatsApp automation + ChatGPT & Gemini OAuth 2.1 PKCE MCP connectivity.

## Workflow
1. **Audit Before Designing**: Inspect the target route in `frontend/src/app/` and its existing CTAs, forms, and copy. Never remove working functionality or alter CTA destinations.
2. **Select Composition Pattern**: Vary section layouts across the page—combine full-bleed product stages, asymmetric split layouts, narrow editorial reading columns, and compact comparison tables.
3. **Anchor in Real Product UI**: Use realistic WhatsApp conversation windows, workflow node graphs, and execution traces with fictional sample data (never real customer phone numbers).
4. **Verify Honesty & Accuracy**:
   - Registration is required before OAuth MCP authorization for ChatGPT/Gemini.
   - Workflows follow `Draft → Test → Approve → Activate` (never auto-live).
   - No fabricated logos, testimonials, uptime SLAs, or security certifications.
5. **Check Responsive & Reduced Motion**: Validate at `360px`, `375px`, `390px`, `430px`, tablet, and desktop before finalizing.

## Implementation Rules
- **DO NOT** use repetitive 3-column card grids down the page.
- **DO NOT** apply generic purple/blue AI gradients, floating decorative blobs, neon glows, or excessive glassmorphism.
- **DO NOT** use oversized rounded cards everywhere or fake live counters.
- **DO** use a restrained base palette (`#f8fafc` / `#0f172a` or evolved design-system tokens) with one crisp, purposeful accent colour.
- **DO** keep legal pages (`/privacy-policy`, `/data-policy`, `/terms`, `/security`) editorial, narrow-column, and high-legibility without distracting animations.
- **DO** preserve all existing routes (`/` , `/demo`, `/tutorial`, `/openwa-whatsapp-automation`, `/whatsapp-automation-pricing-india`, `/login`, `/signup`, `/onboarding`, `/oauth/authorize`, `/dashboard/*`).

## Examples

### Anti-Pattern vs. IntraFlow Pattern
```tsx
// ❌ Avoid: Generic 3-card AI feature grid with purple glow
<div className="grid grid-cols-3 gap-6">
  <div className="rounded-3xl bg-gradient-to-br from-purple-500/20 to-blue-500/20 p-8 shadow-2xl border border-white/20">
    <h3>AI Magic</h3>
    <p>Automatically replies to everything.</p>
  </div>
</div>

// ✅ Prefer: Asymmetric product stage with real workflow context
<section className="grid items-center gap-10 lg:grid-cols-12">
  <div className="lg:col-span-5 space-y-4">
    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
      Draft → Test → Activate
    </p>
    <h2 className="text-3xl font-semibold tracking-tight text-slate-950">
      Test every branch before a single customer sees it
    </h2>
    <p className="text-base leading-relaxed text-slate-600">
      Send a sample WhatsApp message, inspect each reached node in the execution trace,
      and activate only when the reply matches your guardrails.
    </p>
  </div>
  <div className="lg:col-span-7">
    {/* Realistic ProductWindow showing WhatsAppConversation + ExecutionTrace */}
  </div>
</section>
```

## Technical References
- Website Brief: `intraflow_motion_first_website_brief.md` (Sections 1, 2, 4, 7, 11)
- Next.js App Router: `frontend/src/app/layout.tsx`, `frontend/tailwind.config.js`
- Shared Components: `frontend/src/components/LegalShell.tsx`, `frontend/src/components/PricingUsageView.tsx`
