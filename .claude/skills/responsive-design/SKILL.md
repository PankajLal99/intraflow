---
name: responsive-design
description: Mobile-first responsive layout rules for IntraFlow across 360px, 375px, 390px, 430px, tablet, and desktop viewports. Use when building pages, navigation, pricing tables, or converting desktop workflow canvases into compact mobile sequences.
---

# Responsive Design (IntraFlow)

## Purpose
Ensure IntraFlow's public website is genuinely designed for mobile first (`360px`, `375px`, `390px`, `430px`) as well as tablet and desktop—not a desktop layout squeezed onto a phone.

## Target Breakpoints & Viewports
- **Mobile QA widths**: `360px`, `375px`, `390px`, `430px`
- **Tailwind breakpoints**: `sm` (`640px`), `md` (`768px`), `lg` (`1024px`), `xl` (`1280px`)
- **Max content container**: Deliberate max-width grid (`max-w-6xl` / `max-w-7xl`) with generous horizontal padding (`px-4 sm:px-6 lg:px-8`).

## Workflow
1. **Design Mobile Stack First**: Build the single-column reading and product-story flow for `360px–430px` before adding `lg:` split or sticky stages.
2. **Convert Sticky Stages on Mobile**: Replace desktop sticky workflow canvases (Scene 5) with compact, vertical step cards on `< 1024px`.
3. **Reflow Product Previews & Tables**:
   - Inbox & WhatsApp previews stack vertically on mobile.
   - Pricing comparisons (`/whatsapp-automation-pricing-india`) render as readable stacked plan cards on mobile and structured comparison tables on desktop.
4. **Verify Touch & Navigation**: Ensure mobile navigation drawer/menu is keyboard- and touch-friendly, with minimum `44×44px` tap targets.

## Implementation Rules
- **NO horizontal page overflow** (`scrollWidth <= innerWidth`) at any target width.
- **NO desktop-sized sticky canvas** forced onto mobile viewports.
- **NO clipped headings or CTA labels** (`text-balance` / responsive type scale).
- **NO hover-only interactions** (tooltips, branch details, or copy buttons must work on tap).
- **NO tiny unreadable workflow node text** (`>= 12px` minimum on mobile diagrams).
- **NO excessive fixed-position UI** covering mobile reading content.

## Examples

### Responsive Stage Switch (Desktop Sticky vs. Mobile Vertical Sequence)
```tsx
export function WorkflowStoryStage({ steps }: { steps: WorkflowStep[] }) {
  return (
    <section aria-labelledby="workflow-stage-heading">
      {/* Mobile & Tablet (< lg): Compact vertical sequence */}
      <div className="space-y-4 lg:hidden">
        {steps.map((step, i) => (
          <article key={step.id} className="rounded-xl border border-slate-200 bg-white p-4">
            <span className="text-xs font-medium text-slate-500">Step {i + 1}</span>
            <h3 className="mt-1 text-base font-semibold text-slate-950">{step.title}</h3>
            <p className="mt-1 text-sm text-slate-600">{step.description}</p>
          </article>
        ))}
      </div>

      {/* Desktop (>= lg): Split sticky visual stage */}
      <div className="hidden lg:grid lg:grid-cols-12 lg:gap-12">
        <div className="col-span-5 space-y-24 py-8">{/* Narrative steps */}</div>
        <div className="col-span-7">
          <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-6">
            {/* Synchronized workflow diagram */}
          </div>
        </div>
      </div>
    </section>
  )
}
```

## Technical References
- Website Brief: `intraflow_motion_first_website_brief.md` (Sections 5, 6, 10)
- Tailwind Config: `frontend/tailwind.config.js`
