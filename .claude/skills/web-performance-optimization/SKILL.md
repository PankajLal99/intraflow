---
name: web-performance-optimization
description: Core Web Vitals, bundle discipline, CLS prevention, and GPU-composited motion rules for IntraFlow's Next.js 14 frontend. Use when optimizing page load, lazy-loading below-the-fold scenes, or profiling mobile smoothness.
---

# Web Performance Optimization (IntraFlow)

## Purpose
Keep IntraFlow's motion-first website fast on mid-range Android devices and slower networks—hitting strong Core Web Vitals (LCP, INP, CLS) without shipping bloated animation bundles or blocking main-thread hydration.

## Workflow
1. **Reserve Layout Space (CLS = 0)**: Give hero conversation stages, workflow canvases, and media containers explicit `min-height` or `aspect-ratio` so animations and lazy hydration never shift page content.
2. **Code-Split Heavy Motion**: Dynamically import GSAP/ScrollTrigger scenes (`next/dynamic` with `{ ssr: false }` or lazy viewport loading) for below-the-fold sections so the initial `/` bundle stays small.
3. **Optimize Assets**:
   - Use `next/image` with explicit dimensions and `priority` only on the above-the-fold hero visual.
   - Lazy-load below-the-fold screenshots and illustrations.
   - Keep `Inter` font loading via `next/font/google` (`frontend/src/app/layout.tsx`).
4. **Profile Main-Thread & GPU Cost**:
   - Animate only `transform` and `opacity` (plus SVG `stroke-dashoffset`).
   - Limit simultaneous moving elements on mobile (`< 1024px`).

## Implementation Rules
- **DO NOT** import all animation libraries (`gsap`, `motion`, `@svgdotjs/svg.js`, `react-flow-renderer`) into the root layout or above-the-fold critical path.
- **DO NOT** animate `width`, `height`, `top`, `left`, `box-shadow`, or `filter: blur()` continuously during scroll.
- **DO NOT** use `will-change` on dozens of elements permanently; apply only during active transitions or via lightweight reveal wrappers.
- **DO** ensure above-the-fold hero copy and primary CTAs render immediately in SSR HTML without waiting for client animation state.

## Examples

### Dynamic Import for Below-the-Fold Scroll Stage
```tsx
import dynamic from 'next/dynamic'

const WorkflowScrollStage = dynamic(
  () => import('@/components/motion/WorkflowScrollStage').then((m) => m.WorkflowScrollStage),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-[420px] rounded-2xl border border-slate-200 bg-white/60" aria-hidden="true" />
    ),
  }
)
```

## Technical References
- Next.js Layout & Fonts: `frontend/src/app/layout.tsx`
- Existing Reveal Component: `frontend/src/components/MotionReveal.tsx`
- Website Brief: `intraflow_motion_first_website_brief.md` (Sections 6, 9, 14)
