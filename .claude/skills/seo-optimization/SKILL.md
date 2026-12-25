---
name: seo-optimization
description: Technical SEO, Next.js Metadata API, semantic heading hierarchy, canonical URLs, and crawlable content rules for IntraFlow. Use when creating or updating public pages, metadata, sitemaps, or structured data.
---

# SEO Optimization (IntraFlow)

## Purpose
Ensure IntraFlow's redesigned public pages preserve existing search equity, expose all core product copy to crawlers (never hidden exclusively behind client-only animations), and maintain accurate Next.js 14 metadata.

## Existing SEO Setup
- **Root Metadata**: `frontend/src/app/layout.tsx` (`metadataBase: new URL('https://intraflow.in')`, title template `%s | IntraFlow`, OpenGraph `en_IN`, Twitter card, robots `index: true, follow: true`).
- **Route Metadata Layouts**: `frontend/src/app/demo/layout.tsx`, `tutorial/layout.tsx`, `login/layout.tsx`, `signup/layout.tsx`.
- **Crawl Files**: `frontend/src/app/robots.ts`, `frontend/src/app/sitemap.ts`.

## Workflow
1. **Preserve URLs**: Keep all existing public routes intact (`/`, `/demo`, `/tutorial`, `/openwa-whatsapp-automation`, `/whatsapp-automation-pricing-india`, `/privacy-policy`, `/data-policy`, `/terms`, `/security`).
2. **One `<h1>` & Logical Headings**: Every public page must have exactly one descriptive `<h1>` and sequential `<h2>` → `<h3>` headings.
3. **Server-Render Core Copy**: Render headings, value propositions, FAQs, and pricing text in Server Components (or initial HTML) so crawlers never see blank screens or `opacity: 0`-locked text.
4. **Per-Route Metadata**: Export `metadata` (title, description, `alternates.canonical`, `openGraph`) on every public route or its `layout.tsx`.
5. **Descriptive Internal Links**: Link naturally between `/`, `/demo`, `/tutorial`, `/openwa-whatsapp-automation`, and `/whatsapp-automation-pricing-india`.

## Implementation Rules
- **DO NOT** hide core text content exclusively inside client-only state or unrendered animation branches.
- **DO NOT** add inaccurate `AggregateRating`, fake reviews, or unverified compliance claims in JSON-LD structured data.
- **DO NOT** break `sitemap.ts` or `robots.ts` when adding or refactoring routes.
- **DO** keep `title` concise (`~50–60` chars) and `description` informative (`~140–160` chars).

## Examples

### Next.js 14 Route Metadata Pattern
```tsx
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Interactive WhatsApp Workflow Demo',
  description:
    'Test IntraFlow WhatsApp automation scenarios—order tracking, low rating alerts, and human handoff—with step-by-step execution traces.',
  alternates: {
    canonical: '/demo',
  },
  openGraph: {
    title: 'Interactive WhatsApp Workflow Demo | IntraFlow',
    description:
      'Watch a WhatsApp message route through triggers, conditions, guardrails, and execution traces in test mode.',
    url: '/demo',
  },
}
```

## Technical References
- Root Metadata: `frontend/src/app/layout.tsx`
- Sitemap & Robots: `frontend/src/app/sitemap.ts`, `frontend/src/app/robots.ts`
- Website Brief: `intraflow_motion_first_website_brief.md` (Section 12)
