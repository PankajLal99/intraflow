# IntraFlow Motion Specification (`MOTION_SPEC.md`)

## 1. Motion Architecture
- **Component & State Motion:** `motion` (`^15.0.3`) wrapped in `MotionPreference` (`<MotionConfig reducedMotion="user">`).
- **Scroll Storytelling (Desktop `>= 1024px` only):** `gsap` + `ScrollTrigger` (`^3.15.1`) scoped with `gsap.matchMedia('(min-width: 1024px) and (prefers-reduced-motion: no-preference)')` inside `WorkflowRoutingStory.tsx`.
- **SVG Branch Drawing:** `WorkflowPath.tsx` using `motion.path` `pathLength` over a subdued dashed base track.
- **CSS Micro-Motion:** `typing-dot` keyframe in `frontend/src/styles/motion.css` with `@media (prefers-reduced-motion: reduce)` override.

---

## 2. Timing & Easing Scale

| Interaction | Duration | Curve | Component |
|---|---|---|---|
| Typing indicator | `1100ms` loop | `ease-in-out` | `WhatsAppConversation` |
| WhatsApp message arrival | `280ms` | `[0.22, 1, 0.36, 1]` | `WhatsAppConversation` |
| Execution trace step reveal | `240ms` (`260ms–280ms` stagger) | `[0.22, 1, 0.36, 1]` | `TraceSequence`, `InteractiveDemoSimulator` |
| SVG branch path draw | `500ms` | `[0.22, 1, 0.36, 1]` | `WorkflowPath`, `DecisionBranchScene` |
| Hero walkthrough sequence | `~1.95s` total (replayable) | Deterministic timers | `HeroWalkthrough` |

---

## 3. Mobile & Accessibility Rules
- No scroll-jacking or forced horizontal scrolling.
- Below `1024px`, `WorkflowRoutingStory` renders as a compact vertical sequence instead of a sticky canvas.
- Under `prefers-reduced-motion: reduce`, `HeroWalkthrough` and `InteractiveDemoSimulator` jump immediately to their complete readable states, and GSAP `ScrollTrigger` does not attach.
