---
name: motion-react-animation
description: Motion for React (motion ^15.0.3) patterns for IntraFlow component transitions, WhatsApp message sequences, execution trace reveals, and reduced-motion compliance. Use for interactive UI state transitions and viewport reveals.
---

# Motion for React Animation (IntraFlow)

## Purpose
Implement IntraFlow's component-level motion language using `motion/react` (`motion ^15.0.3`) and lightweight `IntersectionObserver` helpers (`frontend/src/components/MotionReveal.tsx`) with disciplined timing, natural deceleration, and strict `prefers-reduced-motion` support.

## IntraFlow Timing & Easing Scale
| Motion Category | Duration | Curve / Behaviour |
|---|---|---|
| Micro-interactions (hover/press) | `120–200ms` | Natural deceleration `[0.22, 1, 0.36, 1]` |
| Small UI transitions | `180–280ms` | Crisp opacity + small translate |
| Message arrivals (WhatsApp) | `250–450ms` | Slide in `8–12px`, then settle |
| Section reveals | `350–650ms` | Short fade + small `y` translate |
| Execution trace rows | Staggered `60–90ms` | Sequential reveal in execution order |

## Workflow
1. **Wrap App or Story Roots with `MotionConfig`**: Set `reducedMotion="user"` so Motion automatically respects OS reduced-motion preferences.
2. **Keep Bundle Lean**: Prefer `LazyMotion` with `domAnimation` for marketing pages, or reuse `MotionReveal.tsx` for simple viewport reveals.
3. **Animate Statefully**: Drive WhatsApp message arrival, typing indicators, and trace rows from deterministic state (`AnimatePresence` + `layout` only where safe).
4. **Avoid Over-Springing**: Use smooth cubic-bezier easing (`[0.22, 1, 0.36, 1]`) for most UI; reserve subtle springs for tactile interactive controls.

## Implementation Rules
- **DO NOT** animate layout-thrashing properties (`width`, `height`, `top`, `left`). Use `transform` and `opacity`.
- **DO NOT** re-trigger entrance animations every time the user scrolls up and down (`viewport={{ once: true, amount: 0.2 }}`).
- **DO NOT** hide critical SEO/body content behind `opacity: 0` if JS fails or before hydration on above-the-fold hero text.
- **DO** provide a manual replay trigger for interactive sequences (Hero walkthrough, `/demo` trace).

## Examples

### WhatsApp Message Sequence with `MotionConfig`
```tsx
'use client'

import { AnimatePresence, MotionConfig, motion } from 'motion/react'

const EASE_OUT_QUINT = [0.22, 1, 0.36, 1] as const

export function MessageSequence({
  messages,
}: {
  messages: Array<{ id: string; sender: 'customer' | 'bot'; text: string; time: string }>
}) {
  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-3">
        <AnimatePresence initial={false}>
          {messages.map((msg) => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3, ease: EASE_OUT_QUINT }}
              className={msg.sender === 'customer' ? 'mr-auto max-w-[82%]' : 'ml-auto max-w-[82%]'}
            >
              <div className="rounded-xl px-3.5 py-2.5 text-sm shadow-sm">
                <p>{msg.text}</p>
                <span className="mt-1 block text-[11px] opacity-65">{msg.time}</span>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </MotionConfig>
  )
}
```

## Technical References
- Package: `motion` `^15.0.3`
- Existing Reveal Helper: `frontend/src/components/MotionReveal.tsx`
- Website Brief: `intraflow_motion_first_website_brief.md` (Section 6)
