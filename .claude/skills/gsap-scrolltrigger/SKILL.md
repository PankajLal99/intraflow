---
name: gsap-scrolltrigger
description: Scoped GSAP 3.15 + ScrollTrigger implementation for complex scroll-driven narratives on IntraFlow. Use only when IntersectionObserver or Motion for React cannot cleanly coordinate multi-step SVG path drawing or desktop sticky-stage scrubbing.
---

# GSAP + ScrollTrigger (IntraFlow)

## Purpose
Use `gsap` (`^3.15.1` in root `package.json`) and `ScrollTrigger` selectively for complex, multi-step scroll narratives—such as Scene 2 (branching decision) and Scene 5 (desktop sticky workflow builder stage)—while keeping normal browser scrolling intact.

## When to Use vs. Not Use
- **Use GSAP + ScrollTrigger**: Desktop sticky-stage timelines, synchronized SVG connector drawing + node activation across scroll progress.
- **Do NOT use GSAP**: Simple fade/slide reveals (use `MotionReveal` / `IntersectionObserver` or `motion/react`), button hover states (use CSS), or mobile viewports where sticky stages are disabled.

## Workflow
1. **Register Safely in Client Components**: Mark component `'use client'` and register `ScrollTrigger` inside a guarded client effect or module check (`typeof window !== 'undefined'`).
2. **Respect `prefers-reduced-motion`**: Use `gsap.matchMedia()` so scroll-scrubbed timelines only run on `(min-width: 1024px) and (prefers-reduced-motion: no-preference)`.
3. **Scope & Clean Up**: Wrap all animations in `gsap.context(() => { ... }, containerRef)` or `gsap.matchMedia()` and return `() => mm.revert()` in `useEffect` cleanup to prevent React 18 StrictMode double-mount leaks.
4. **Animate GPU Properties Only**: Animate `transform` (`x`, `y`, `scale`), `opacity`, and SVG `strokeDashoffset`. Never animate `width`, `height`, `top`, `left`, or `margin`.

## Implementation Rules
- **NEVER hijack scroll** or trap the user in a pinned container without natural scroll release.
- **NEVER pin on mobile** (`< 1024px`). Fall back to static/compact stacked scenes.
- **Reserve container height** to prevent Cumulative Layout Shift (CLS) before ScrollTrigger initializes.
- **Call `ScrollTrigger.refresh()`** only if dynamic content changes height above the trigger.

## Examples

### React 18 StrictMode-Safe ScrollTrigger with `matchMedia`
```tsx
'use client'

import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger)
}

export function WorkflowScrollStage() {
  const stageRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!stageRef.current) return

    const mm = gsap.matchMedia()

    mm.add(
      '(min-width: 1024px) and (prefers-reduced-motion: no-preference)',
      () => {
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: stageRef.current,
            start: 'top 75%',
            end: 'bottom 45%',
            once: true, // Trigger once by default per brief
          },
        })

        tl.fromTo(
          '[data-node="trigger"]',
          { opacity: 0, y: 12 },
          { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out' }
        )
          .fromTo(
            '[data-path="yes-branch"]',
            { strokeDashoffset: 160 },
            { strokeDashoffset: 0, duration: 0.45, ease: 'power2.out' },
            '-=0.1'
          )
          .fromTo(
            '[data-node="action"]',
            { opacity: 0, y: 12 },
            { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out' },
            '-=0.15'
          )
      },
      stageRef
    )

    return () => mm.revert()
  }, [])

  return <div ref={stageRef}>{/* SVG paths and workflow nodes */}</div>
}
```

## Technical References
- Package: `gsap` `^3.15.1` (ensure `gsap` is available in `frontend/package.json` if imported in `frontend/src/`)
- Brief: `intraflow_motion_first_website_brief.md` (Sections 5, 6, 9)
