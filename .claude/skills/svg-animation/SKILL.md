---
name: svg-animation
description: Lightweight SVG path drawing and workflow connector animations for IntraFlow using native SVG stroke-dashoffset, Motion, or @svgdotjs/svg.js. Use for workflow branches, node connectors, and execution-path highlights.
---

# SVG Animation (IntraFlow)

## Purpose
Render crisp, lightweight workflow diagrams—trigger nodes, Yes/No condition branches, MCP tool calls, and human handoff paths—using scalable vector paths rather than heavy `<canvas>` effects or large raster images.

## Workflow
1. **Model Nodes & Paths Declaratively**: Define workflow nodes and edges in TypeScript so desktop and mobile views share the same source of truth.
2. **Animate Connectors via `stroke-dasharray` / `stroke-dashoffset` (or `pathLength`)**:
   - Draw the selected branch progressively when a message routes through it.
   - Keep unselected branches visible at reduced opacity (`opacity-35`) so the logic remains clear.
3. **Use `@svgdotjs/svg.js` (`^3.2.12`) Only When Imperative Vector Manipulation Is Needed**: For standard React SVG connector drawing, prefer `motion.path` (`pathLength`) or CSS/GSAP `strokeDashoffset` for minimal bundle size and clean SSR.
4. **Provide Accessible Semantics**: Add `aria-hidden="true"` on purely decorative connector lines, and pair visual diagrams with readable step text or `aria-label` summaries.

## Implementation Rules
- **DO NOT** use heavy WebGL/Canvas particle effects for workflow diagrams.
- **DO** ensure SVG viewBoxes scale cleanly without clipping labels.
- **DO** show the completed path immediately when `prefers-reduced-motion: reduce` is active (`pathLength: 1` / `strokeDashoffset: 0`).
- **DO** keep node text crisp HTML overlaid or cleanly sized (`>= 12px`) so screen readers and mobile users can read it easily.

## Examples

### Progressive Branch Path with `motion.path`
```tsx
'use client'

import { motion } from 'motion/react'

export function WorkflowBranchPath({
  d,
  active,
}: {
  d: string
  active: boolean
}) {
  return (
    <svg viewBox="0 0 240 80" className="h-20 w-60 overflow-visible" aria-hidden="true">
      {/* Base subdued track */}
      <path d={d} fill="none" stroke="#cbd5e1" strokeWidth={2} strokeDasharray="4 4" />
      {/* Active animated connector */}
      <motion.path
        d={d}
        fill="none"
        stroke={active ? '#2563eb' : '#94a3b8'}
        strokeWidth={2.5}
        strokeLinecap="round"
        initial={{ pathLength: 0, opacity: 0.3 }}
        animate={{ pathLength: active ? 1 : 0, opacity: active ? 1 : 0.3 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      />
    </svg>
  )
}
```

## Technical References
- Package: `@svgdotjs/svg.js` `^3.2.12`, `motion` `^15.0.3`
- Existing Dashboard Workflow Library: `react-flow-renderer` (`frontend/package.json`) — keep marketing diagrams lightweight and separate from the dashboard editor.
- Website Brief: `intraflow_motion_first_website_brief.md` (Sections 5, 6, 9)
