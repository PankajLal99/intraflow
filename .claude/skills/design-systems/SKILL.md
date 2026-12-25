---
name: design-systems
description: Design tokens, typography, colour palette, elevation, and reusable component architecture for IntraFlow. Use when defining CSS variables, Tailwind tokens, shared layout shells, or typed product UI primitives.
---

# Design Systems (IntraFlow)

## Purpose
Maintain a single, coherent visual and motion system across all IntraFlow public pages, evolving the existing `Inter` + `#0f172a` / `#f8fafc` + `primary` blue (`frontend/tailwind.config.js`, `frontend/src/app/globals.css`) into disciplined tokens and reusable typed components.

## Workflow
1. **Centralize Tokens**: Define colour, typography, spacing, radius, shadow, and motion duration/easing tokens in `styles/tokens.css` & `styles/motion.css` (or `frontend/src/app/globals.css` + `frontend/tailwind.config.js`).
2. **Use Semantic Naming**: Map surface, text, border, accent, and status tokens (`--surface-canvas`, `--surface-elevated`, `--text-primary`, `--accent-primary`, `--status-passed`, `--status-handoff`) rather than ad-hoc hex values.
3. **Compose Reusable Primitives**:
   - `layout/`: `SiteHeader`, `MobileNavigation`, `SiteFooter`, `PageContainer`, `SectionShell`
   - `motion/`: `Reveal`, `ScrollScene`, `MotionPreference`, `MessageSequence`, `WorkflowPath`, `TraceSequence`
   - `product/`: `WhatsAppConversation`, `InboxPreview`, `WorkflowBuilderPreview`, `WorkflowNode`, `ExecutionTrace`, `MCPConnectionFlow`, `OpenWAOnboarding`, `ProductWindow`
   - `marketing/`: `Hero`, `FeatureStory`, `PricingTable`, `FAQAccordion`, `FinalCTA`
4. **Enforce Component Boundaries**: Keep page-specific copy out of generic layout components; use typed data props (`clsx` + `tailwind-merge` via `cn()`).

## Implementation Rules
- **DO** use one display typeface + one readable UI/body typeface (`Inter` is currently configured in `frontend/src/app/layout.tsx`).
- **DO** preserve high contrast (WCAG 2.2 AA: `>= 4.5:1` for body text, `>= 3:1` for large text and UI boundaries).
- **DO** reuse existing shared components where appropriate (`LegalShell.tsx`, `PricingUsageView.tsx`, `AiBrandLogos.tsx`, `MotionReveal.tsx`).
- **DO NOT** duplicate pricing numbers or plan limits across multiple components—source them from shared typed data or existing backend data.

## Examples

### Token & `cn()` Utility Pattern
```css
/* frontend/src/styles/tokens.css */
:root {
  --surface-canvas: #f8fafc;
  --surface-elevated: #ffffff;
  --text-primary: #0f172a;
  --text-secondary: #475569;
  --border-subtle: #e2e8f0;
  --accent-primary: #2563eb;
  --status-whatsapp: #16a34a;
  --motion-ease-out: cubic-bezier(0.22, 1, 0.36, 1);
  --motion-duration-ui: 220ms;
  --motion-duration-reveal: 420ms;
}
```

```ts
// frontend/src/lib/cn.ts
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
```

## Technical References
- Existing Styles: `frontend/src/app/globals.css`, `frontend/tailwind.config.js`
- Existing Components: `frontend/src/components/LegalShell.tsx`, `frontend/src/components/PricingUsageView.tsx`
- Website Brief: `intraflow_motion_first_website_brief.md` (Sections 4, 8)
