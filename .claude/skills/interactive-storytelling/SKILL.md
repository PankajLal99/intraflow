---
name: interactive-storytelling
description: Scroll-driven and interactive product storytelling for IntraFlow. Use when building the 9-scene homepage narrative, the /demo simulator, or step-by-step product walkthroughs that show a WhatsApp message traveling through IntraFlow.
---

# Interactive Storytelling (IntraFlow)

## Purpose
Explain IntraFlow by letting visitors *watch* a WhatsApp message travel through the product:
**Customer sends WhatsApp message → IntraFlow receives it → Workflow evaluates conditions & guardrails → Action/MCP tool runs → Tested reply is delivered → Operator inspects execution trace.**

## Workflow
1. **Map Scene to Product Concept**: Every animated scene must teach one concrete product capability (no decorative motion).
2. **Structure the 9-Scene Homepage Narrative**:
   - **Scene 1 — Opening Statement (Hero)**: WhatsApp message arrives → typing indicator → reply delivered → mini execution trace + "Play walkthrough" replay control.
   - **Scene 2 — Message Becomes a Decision**: Trigger node → Condition/Router node → Yes/No SVG branches draw progressively → selected branch highlights.
   - **Scene 3 — Business Context & Guardrails**: Order inquiry checked against business context; blocked keywords or human-handoff route shown as explicit product controls.
   - **Scene 4 — AI & MCP Tools**: Workspace registration first → OAuth 2.1 PKCE consent step → workflow draft created → tested → user-controlled activation.
   - **Scene 5 — Workflow Builder Stage**: Trigger, Condition, Message/Action, MCP/API tool, Human handoff, and Execution trace. Sticky stage on desktop; stacked compact cards on mobile.
   - **Scene 6 — Test Before Going Live**: Draft state → sample message → trace highlights reached nodes → "Test passed" badge → Activate button unlocks (never auto-activates).
   - **Scene 7 — Inbox & Operations**: New conversation arrives → unread badge updates → reply & delivery state change → linked execution trace.
   - **Scene 8 — Plans & Conversion**: Data-driven plan comparison with clear CTA hierarchy (`Create workspace` → `Try interactive demo` → `Read tutorial`).
   - **Scene 9 — FAQ & Final CTA**: Accessible accordions + calm closing visual resolving the message → workflow → tested reply loop.
3. **Design Mobile Equivalents**: Never force a desktop sticky canvas onto narrow viewports (`360px–430px`). Convert sticky stages into compact vertical step sequences.
4. **Support Replay & Reduced Motion**: Provide a replay control on key scenes and ensure every scene is 100% understandable with animations disabled.

## Implementation Rules
- **NO scroll-jacking** or forced horizontal scrolling.
- **Trigger once by default** on viewport entry; allow explicit user replay.
- **Keep animation state separate** from business/auth state.
- **Use fictional sample data** (names, numbers, order IDs like `ORD-4821`) in all demos and walkthroughs.
- **Label `/demo` clearly** as Demo / Test Mode with scenario presets (Order tracking, Low service rating, Human handoff) and a Reset/Replay button.

## Examples

### Scene State Machine Pattern (TypeScript)
```tsx
export type WalkthroughStep =
  | 'idle'
  | 'incoming_message'
  | 'evaluating_trigger'
  | 'branch_selected'
  | 'reply_delivered'
  | 'trace_ready'

export interface DemoScenario {
  id: 'order-tracking' | 'low-rating' | 'human-handoff'
  label: string
  customerName: string
  incomingText: string
  matchedBranch: 'Yes' | 'No' | 'Handoff'
  replyText: string
  traceSteps: Array<{ node: string; status: 'passed' | 'handoff'; durationMs: number }>
}
```

## Technical References
- Website Brief: `intraflow_motion_first_website_brief.md` (Sections 5, 7A, 7B, 7C)
- Existing Demo & Tutorial Routes: `frontend/src/app/demo/page.tsx`, `frontend/src/app/tutorial/page.tsx`
