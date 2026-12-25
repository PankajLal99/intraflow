---
name: web-accessibility
description: WCAG 2.2 AA accessibility standards for IntraFlow, covering keyboard navigation, focus states, reduced motion, contrast, ARIA accordions/dialogs, and screen-reader alternatives for animated product scenes.
---

# Web Accessibility (IntraFlow)

## Purpose
Ensure every visitor—including keyboard-only users, screen-reader users, and users with vestibular sensitivities (`prefers-reduced-motion`)—can understand IntraFlow's story, operate the `/demo` simulator, copy MCP setup commands in `/tutorial`, and navigate all routes at **WCAG 2.2 AA** compliance.

## Workflow
1. **Semantic Structure**: One `<h1>` per page, logical `<h2>`/`<h3>` hierarchy, `<header>`, `<nav>`, `<main>`, `<footer>`, and `<button>` vs `<a href>` used strictly for actions vs navigation.
2. **Keyboard & Focus**:
   - Every interactive control (scenario tabs, replay buttons, FAQ accordions, copy MCP URL buttons, mobile menu drawer) must be reachable via `Tab` and operable with `Enter` / `Space`.
   - Visible focus rings (`focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600`).
3. **Reduced Motion**:
   - Respect `@media (prefers-reduced-motion: reduce)` in CSS and `reducedMotion="user"` in `MotionConfig` + `gsap.matchMedia()`.
   - When reduced motion is active, render the complete final state of each scene without hiding content.
4. **Non-Visual Equivalents**:
   - Never convey workflow status or branch selection *only* by colour or movement—include clear text labels (`Test passed`, `Branch: Yes`, `Human handoff`).
   - Use `aria-live="polite"` sparingly for demo status updates (e.g., `"Scenario completed: Order tracking"`).

## Implementation Rules
- **DO NOT** use clickable `<div>` or `<span>` elements for buttons or links.
- **DO NOT** trap keyboard focus outside an open modal/mobile drawer; trap focus *inside* an open modal/drawer and restore focus on close (`Escape` closes).
- **DO NOT** rely on `hover` to reveal essential information.
- **DO** enforce `>= 4.5:1` contrast for normal text and `>= 3:1` for large text and UI controls.

## Examples

### Accessible FAQ Accordion Item
```tsx
'use client'

import { useId, useState } from 'react'

export function FAQItem({ question, answer }: { question: string; answer: string }) {
  const [open, setOpen] = useState(false)
  const panelId = useId()

  return (
    <div className="border-b border-slate-200 py-4">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((prev) => !prev)}
          className="flex w-full items-center justify-between text-left text-base font-medium text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          <span>{question}</span>
          <span aria-hidden="true">{open ? '−' : '+'}</span>
        </button>
      </h3>
      <div id={panelId} hidden={!open} className="mt-2 text-sm leading-relaxed text-slate-600">
        {answer}
      </div>
    </div>
  )
}
```

## Technical References
- Website Brief: `intraflow_motion_first_website_brief.md` (Sections 5, 6, 9, 14)
- Existing Reduced-Motion Support: `frontend/src/app/globals.css`, `frontend/src/components/MotionReveal.tsx`
