# IntraFlow — Motion-First Website Redesign Brief
**Implementation brief for Claude Code, Cursor, Antigravity, or another AI coding agent**

Reference website: https://intraflow.in/  
Product: IntraFlow / OpenWA WhatsApp automation  
Primary outcome: turn the existing website into a distinctive, premium, responsive product experience that explains the product through motion and interactive storytelling.

---

## 1. Your role and mission

Act as a senior product designer, creative director, motion designer, UX engineer, accessibility specialist, and frontend architect.

Audit the existing IntraFlow website before changing code. Inspect every publicly linked product, demo, tutorial, pricing, and legal page. Understand the current routes, content, CTA destinations, registration/login flow, and existing design system.

Then redesign the complete public-facing website—not just the homepage.

The result must feel like a carefully art-directed SaaS product website made by a strong human design team. It must **not** look like a generic AI-generated landing page or a template assembled from repeated cards.

I am not a UI designer. Make sensible design decisions independently. Do not ask me to choose every colour, animation, font, spacing value, or component. Explain only decisions that materially affect product behaviour or scope.

### Non-negotiable goals

1. Strong visual identity and editorial-quality typography.
2. Motion-led storytelling: every major scroll section should demonstrate a product idea.
3. Realistic, believable WhatsApp conversations and workflow animations.
4. Excellent mobile experience—not a desktop page squeezed into a phone.
5. Fast loading, accessible interactions, reduced-motion support, and stable layout.
6. Preserve actual product functionality, copy accuracy, routes, authentication, and CTA destinations.
7. Consistent design and motion language across **all** public pages.
8. Use real product screenshots/assets where available. Do not fabricate product capabilities.

---

## 2. Product understanding — preserve these facts

The current website presents IntraFlow as a WhatsApp automation product using OpenWA, with ChatGPT and Gemini MCP connectivity.

Core product journey:

1. Create an IntraFlow workspace.
2. Connect ChatGPT or Gemini through the OAuth 2.1 PKCE-protected MCP flow, after registration.
3. Pair an existing business WhatsApp account through OpenWA / Linked Devices.
4. Build a workflow using triggers, conditions, messages, actions, and API/MCP tools.
5. Test each branch and inspect the execution trace.
6. Activate the workflow and monitor conversations, deliveries, and traces.

Important product concepts to demonstrate visually:

- WhatsApp inbox and incoming customer messages.
- AI-assisted routing and Yes/No conditions.
- Visual workflow builder.
- Business context, guardrails, and blocked keywords.
- Human handoff.
- MCP tools and external API calls.
- ChatGPT and Gemini connection via OAuth.
- Workspace/tenant isolation.
- Execution traces, analytics, delivery state, and agent inspection.
- Draft → test → approve → activate lifecycle.

### Accuracy rules

- Do not imply that an unregistered visitor can authorize ChatGPT/Gemini. Registration is required first.
- Do not imply that a workflow goes live automatically. The user tests and activates it.
- Do not invent integrations, security certifications, uptime guarantees, customer logos, testimonials, usage statistics, or product features.
- Preserve current plan allowances and launch pricing exactly as verified in the live application. Do not hardcode old pricing into a new design.
- Keep safety guidance around OpenWA, linked devices, consent, and avoiding unsolicited/bulk messaging.
- Never use real customer phone numbers or private conversations in demo animations. Use fictional sample data.

---

## 3. First task: complete website audit

Before implementation, crawl and inspect the current website and create `WEBSITE_AUDIT.md`.

At minimum inspect these known public routes (verify each route and discover any additional links):

| Page | Current URL | Audit requirements |
|---|---|---|
| Homepage | `/` | Hero, product explanation, features, MCP story, onboarding, previews, pricing, FAQ, footer |
| Interactive demo | `/demo` | Simulator, sample messages, workflow trace, MCP flow, CTAs |
| Tutorial | `/tutorial` | Workspace setup, assistant connection, OpenWA pairing, launch checklist |
| OpenWA product page | `/openwa-whatsapp-automation` | Product explanation, pairing, testing, safety notes, FAQs |
| India pricing | `/whatsapp-automation-pricing-india` | Plan allowances, pricing claims, CTA destinations |
| Privacy | `/privacy-policy` | Existing legal copy and navigation |
| Data policy | `/data-policy` | Tenant isolation, access, retention and deletion copy |
| Terms | `/terms` | Preserve legal content and links |
| Security | `/security` | Preserve only claims that the current page actually supports |

Also inspect all linked login, registration, guided-demo, product-preview, feature, screenshot, and dashboard destinations that are publicly accessible. If a route requires authentication, record that fact; do not bypass authentication.

For every page record:
- Current URL and page purpose.
- Existing content sections and their order.
- Primary and secondary CTA labels and exact destinations.
- Forms, links, interactive controls, and behaviours.
- Shared header/footer requirements.
- Mobile-specific problems.
- Existing assets worth retaining.
- Content that is outdated, duplicated, unclear, or unsupported.

Do not delete content just because it is difficult to animate. Improve its presentation while preserving its meaning.

---

## 4. Creative direction

### Desired feeling

Think: premium product launch film meets a practical SaaS product walkthrough.

The website should feel:
- Precise, confident, modern, and technical.
- Human-designed rather than procedurally generated.
- Editorial, with deliberate whitespace and varied composition.
- Product-led, with actual interfaces as the visual hero.
- Energetic through motion, not through visual noise.

### Avoid

- Generic purple/blue AI gradients on every section.
- The same three-card layout repeated down the page.
- Excessive glassmorphism and floating blobs.
- Random animated particles with no product meaning.
- Huge rounded cards everywhere.
- Fake dashboards that do not resemble the real application.
- Excessive glowing borders, neon effects, and unnecessary shadows.
- Scroll hijacking, forced horizontal scrolling, or animations that block reading.
- Animations that make mobile scrolling laggy.
- Fake live counters or fake customer activity presented as real.

### Visual system

Create a considered design system after inspecting the existing brand and product UI.

Use:
- A restrained base palette with one recognisable accent colour.
- Strong contrast and a clear type scale.
- One display typeface and one highly readable UI/body typeface.
- Consistent spacing, grid, border, radius, and elevation tokens.
- A mix of full-bleed moments, split layouts, narrow editorial text columns, and product-stage compositions.
- Realistic UI chrome, subtle texture, and purposeful depth.

Do not blindly replace the existing brand identity. Evolve it into a coherent system.

Deliver `DESIGN_SYSTEM.md` containing colour tokens, typography, spacing, layout widths, radii, shadows, breakpoints, icon rules, and motion principles.

---

## 5. Signature experience: scroll-driven product storytelling

The central creative idea is to make the visitor understand IntraFlow by watching a WhatsApp message travel through the product.

Use a sequence of connected scenes. The visitor scrolls naturally; the page progressively reveals the story.

### Suggested homepage narrative

#### Scene 1 — The opening statement

A strong, minimal hero with a clear value proposition.

Visual:
- A realistic WhatsApp-style conversation window.
- An incoming customer message appears.
- The message gently moves into an IntraFlow workflow representation.
- A small status indicator shows the workflow is being evaluated.
- The CTA remains clear and visible.

Copy direction:
“Turn WhatsApp conversations into workflows that you can see, test, and control.”

Keep the existing product positioning accurate. Do not replace it with vague AI hype.

Interaction:
- A message arrives with a subtle slide/fade.
- Typing indicator appears briefly.
- A reply is composed and delivered.
- A small workflow trace becomes visible.
- User can click/tap a “Play walkthrough” control to replay the scene.

#### Scene 2 — A message becomes a decision

As the visitor scrolls:
- The incoming message moves into a trigger node.
- A condition/router node appears.
- The Yes and No branches draw progressively.
- The selected branch is highlighted.
- The unselected branch remains visible but subdued.
- The next node becomes active.

Use SVG paths or a motion library for the connecting lines. Avoid heavy canvas effects.

#### Scene 3 — Business context and guardrails

Show a sample customer message being checked against business context:
- Customer asks about an order.
- Workflow checks the configured business context.
- A safe, relevant route is selected.
- If the request needs a person, show a human-handoff route.

Make it clear that guardrails are a product control, not a magical guarantee.

#### Scene 4 — AI and MCP tools

Show ChatGPT or Gemini as an assistant connected through the MCP flow:
- Workspace registration is shown first.
- OAuth consent is shown as a distinct step.
- A workflow draft is created.
- The draft is tested.
- The user remains in control of activation.

Do not show a one-click connection before registration.

#### Scene 5 — The workflow builder

Present a large, interactive product-stage visual:
- Trigger node.
- Condition node.
- Message/action node.
- MCP/API tool node.
- Human handoff node.
- Test state and execution trace.

As the user scrolls, nodes should enter in sequence and connector lines should draw between them. On desktop, a sticky visual stage may remain in view while the accompanying explanatory text changes. On mobile, convert this into stacked, compact scenes; do not force a sticky desktop canvas onto a narrow viewport.

#### Scene 6 — Test before going live

Tell the product's most important trust story:
- Workflow begins in Draft.
- A sample message is sent.
- The execution trace highlights each reached node.
- The reply is inspected.
- A clear “Test passed” state appears.
- The activation control becomes available in the illustration.

The animation must not imply that a test automatically activates a live workflow.

#### Scene 7 — Inbox and operations

Animate a realistic inbox:
- New conversation appears.
- Unread indicator updates.
- A reply arrives.
- Delivery state changes.
- Execution trace is linked to the conversation.

Use fictional names, messages, timestamps, and business examples.

#### Scene 8 — Plans and conversion

Present plans in a clean, easy-to-compare layout. Pricing must be sourced from the current application/data, not duplicated as stale text in multiple components.

CTA hierarchy:
- Primary: Create workspace / Start free.
- Secondary: Try interactive demo.
- Tertiary: Read tutorial.

#### Scene 9 — FAQ and final CTA

Use accessible accordions. End with a memorable, calm product visual that resolves the opening story: message → workflow → tested reply.

### Scroll behaviour requirements

- Use IntersectionObserver or the chosen animation library's viewport APIs.
- Trigger each scene once by default; allow replay where it adds value.
- Keep normal browser scrolling.
- Do not use scroll-jacking.
- Use progress indicators only when they genuinely help.
- Avoid triggering complex animations repeatedly when the user scrolls up and down.
- Ensure sticky sections release correctly.
- Avoid layout shifts: reserve space for media and animation stages.
- Use transforms and opacity for animation wherever possible.
- Keep the content understandable when animation is disabled.

---

## 6. Motion design language

Create a motion system instead of adding unrelated animations.

### Motion categories

| Motion | Purpose | Behaviour |
|---|---|---|
| Entrance | Reveal content | Short fade + small translate |
| Message arrival | Demonstrate WhatsApp | Message slides in, then settles |
| Typing | Humanise conversation | Brief typing indicator |
| Workflow routing | Explain logic | Connector draws; active node highlights |
| Branch selection | Explain decisions | Selected path gains emphasis |
| Data/trace reveal | Explain observability | Trace rows appear in execution order |
| CTA emphasis | Encourage action | Subtle hover/press response |
| Page transition | Preserve continuity | Fast, restrained transition |

### Timing guidance

Use a consistent timing scale:
- Micro-interactions: 120–200 ms.
- Small UI transitions: 180–280 ms.
- Message arrivals: 250–450 ms.
- Section reveals: 350–650 ms.
- Complex storytelling sequences: staggered, but never unnecessarily slow.

Use easing curves with natural deceleration. Avoid spring effects on every element.

### Animation implementation

Prefer:
- **Motion for React** (formerly Framer Motion) for component transitions and gestures.
- **GSAP + ScrollTrigger** only for complex, carefully scoped scroll narratives.
- CSS transitions and keyframes for simple UI details.
- SVG for workflow nodes, paths, and connector-line drawing.
- Lottie only if there is a genuine, optimised animation asset.

Do not install all animation libraries by default. Inspect the existing stack and choose the smallest reliable combination.

### Mobile motion

- Reduce the number of simultaneous moving elements.
- Replace large desktop workflow canvases with compact vertical sequences.
- Do not animate large full-screen elements on every scroll.
- Keep touch targets large enough.
- Avoid hover-only interactions.
- Respect `prefers-reduced-motion`.
- On low-powered devices, simplify or disable expensive sequences.

---

## 7. Page-by-page design requirements

### A. Homepage `/`

Purpose: explain the value quickly, show the product, establish trust, and convert.

Must include:
- Motion-led hero.
- Product journey: message → trigger → condition → action → reply.
- Core capabilities.
- ChatGPT/Gemini MCP explanation.
- Three-step OpenWA onboarding.
- Product previews for inbox, workflow builder, and execution traces.
- Pricing summary.
- FAQ.
- Strong final CTA.

Do not bury the actual product under abstract marketing language.

### B. Interactive demo `/demo`

Purpose: let visitors experience the product without registering.

Improve it into a polished interactive product simulator:
- Preset scenarios such as order tracking, low service rating, and human handoff.
- User can select a scenario.
- Incoming message appears.
- Workflow trace animates step-by-step.
- Selected route is highlighted.
- Reply appears in a realistic conversation view.
- Clearly label the simulator as demo/test mode.
- Keep the current no-WhatsApp-account-needed demo behaviour if it is supported.
- Add a reset/replay control.
- Add a CTA to create a workspace and a link to the tutorial.

The demo should remain genuinely interactive; do not replace it with a decorative video.

### C. Tutorial `/tutorial`

Purpose: teach the onboarding journey.

Use a clear step-based tutorial:
1. Create and shape workspace.
2. Connect ChatGPT or Gemini via OAuth MCP.
3. Pair OpenWA.
4. Test workflows.
5. Activate and monitor.

Design:
- Step navigation with active state.
- A persistent progress indicator on desktop if useful.
- Mobile-friendly vertical steps.
- Small animated product illustrations for each step.
- Copyable MCP server URL and prompt controls must continue to work.
- Keep technical setup instructions readable and selectable.
- Include links to relevant dashboard settings and demo.

### D. OpenWA page `/openwa-whatsapp-automation`

Purpose: explain OpenWA-specific automation and safety.

Include:
- Existing number / Linked Devices pairing explanation.
- Incoming message → rule → guard review → reply/trace.
- Test every branch before activation.
- Cost/usage information, linked to the live pricing page.
- OpenWA safety guidance and FAQ.

Use a focused product narrative, not a duplicate of the homepage.

### E. India pricing `/whatsapp-automation-pricing-india`

Purpose: make the current offer transparent.

Include:
- Clear plan comparison.
- Allowances and workflow limits.
- Launch-period conditions.
- What counts as a live message versus a test/simulator run, if still accurate.
- CTA per plan.
- Link to the demo and relevant terms.

Keep prices and plan limits data-driven wherever the current backend supports it.

### F. Legal pages

Routes:
- `/privacy-policy`
- `/data-policy`
- `/terms`
- `/security`

Requirements:
- Prioritise legibility over dramatic animation.
- Use a narrow reading column, clear headings, anchor navigation where useful, and visible last-updated dates.
- Preserve legal wording unless a separately approved content change is requested.
- Use a restrained shared header/footer.
- No scroll effects that interfere with reading.
- Never invent security certifications or compliance claims.

### G. Additional public pages

For every other publicly linked route discovered during the audit:
- Keep its route working.
- Apply the same design system.
- Give the page a purpose-specific layout.
- Preserve every existing functional action.
- Add it to the route and QA checklist.

---

## 8. Reusable components to build

Create reusable, typed components instead of implementing each page independently.

Suggested component architecture (adapt to the existing repository):

```text
src/
  components/
    layout/
      SiteHeader
      MobileNavigation
      SiteFooter
      PageContainer
      SectionShell
    motion/
      Reveal
      ScrollScene
      MotionPreference
      MessageSequence
      WorkflowPath
      TraceSequence
    product/
      WhatsAppConversation
      InboxPreview
      WorkflowBuilderPreview
      WorkflowNode
      ExecutionTrace
      MCPConnectionFlow
      OpenWAOnboarding
      ProductWindow
    marketing/
      Hero
      FeatureStory
      PricingTable
      FAQAccordion
      FinalCTA
  pages/
    HomePage
    DemoPage
    TutorialPage
    OpenWAPage
    IndiaPricingPage
    PrivacyPage
    DataPolicyPage
    TermsPage
    SecurityPage
  styles/
    tokens.css
    motion.css
```

This is a suggested structure, not a mandate to rewrite a working application. Follow the repository's current framework and conventions.

### Component rules

- Components must have clear responsibilities.
- Use data-driven variants for repeated product stories.
- Keep page-specific content out of generic layout components.
- Avoid giant components with many unrelated state variables.
- Use semantic HTML.
- Use TypeScript types for props and scenario data.
- Keep animation state separate from business/authentication state.
- Ensure the same CTA component can accept the correct route/action without changing its meaning.

---

## 9. Required technical skills and implementation standards

The coding agent should apply the following skills where relevant.

### Product design and UX
- SaaS product storytelling.
- Information architecture and content hierarchy.
- Responsive interaction design.
- Conversion-focused CTA placement.
- Accessibility and inclusive interaction patterns.
- Design tokens and component systems.

### Frontend engineering
- Existing framework first; do not migrate frameworks without a compelling reason.
- React and TypeScript if already used by the project.
- Semantic HTML and modern CSS.
- Responsive CSS Grid and Flexbox.
- Reusable components and typed data models.
- Correct routing and link semantics.
- Form validation and clear error states.

### Motion engineering
- Motion for React for component animation.
- GSAP ScrollTrigger only for complex scroll sequences.
- IntersectionObserver for simple viewport triggers.
- SVG path drawing for workflow connectors.
- CSS transforms and opacity for performant transitions.
- `prefers-reduced-motion` support.
- Cleanup of observers, timelines, and event listeners.

### Performance
- Core Web Vitals awareness.
- Lazy-load below-the-fold media.
- Optimise images and use responsive image sizes.
- Avoid unnecessary JavaScript and animation dependencies.
- Prevent cumulative layout shift.
- Avoid long main-thread tasks.
- Avoid animating layout-heavy properties such as width, height, top, and left when transforms can do the job.
- Test on mid-range Android devices and slower networks.

### Accessibility
- WCAG 2.2 AA as the target.
- Keyboard navigation for all interactive controls.
- Visible focus states.
- Sufficient colour contrast.
- Accessible accordion and dialog semantics.
- Captions or text alternatives for meaningful visual-only information.
- Reduced-motion alternative.
- No essential information conveyed only through colour or movement.

### Quality engineering
- Linting and type checks.
- Component and interaction tests.
- Route smoke tests.
- Responsive visual QA.
- CTA destination verification.
- Browser console and network error checks.
- Regression testing of authentication and demo flows.

---

## 10. Responsive behaviour

Design mobile intentionally at 360px, 375px, 390px, and 430px widths, then tablet and desktop.

### Mobile requirements

- No horizontal page overflow.
- No clipped headings or CTA labels.
- No tiny workflow text.
- No desktop-sized sticky canvas.
- Navigation becomes a usable mobile menu.
- Buttons are comfortable to tap.
- Product previews reflow into vertical layouts.
- Tables become readable stacked comparisons or controlled horizontal tables where appropriate.
- Motion remains smooth and restrained.
- Primary CTA remains easy to find.
- No hover-dependent content.
- Avoid excessive fixed-position UI that covers content.

### Desktop requirements

- Use a deliberate max-width grid.
- Give product visuals enough room to breathe.
- Sticky storytelling is allowed when it improves comprehension.
- Maintain readable line lengths.
- Avoid oversized empty sections that only exist to create scroll distance.

---

## 11. Content and CTA integrity

Create a central route/CTA inventory before coding.

For every CTA record:
- Page and section.
- Visible label.
- Destination URL or action.
- Whether it requires authentication.
- Whether it opens in the same tab.
- Expected behaviour.

Preserve the distinction between:
- Create/register workspace.
- Sign in.
- Try demo.
- Read tutorial.
- View pricing.
- Connect MCP after registration.
- Open dashboard/workspace settings.

Do not change a CTA to a different destination just to make the design easier.

Do not use fake buttons. Every visible control must work.

Copy can be edited for clarity, but:
- Keep the product facts correct.
- Do not promise guaranteed AI accuracy.
- Do not suggest automatic activation without approval.
- Do not claim WhatsApp or Meta endorsement.
- Do not invent testimonials or customer logos.
- Keep legal claims aligned with the actual legal pages.

---

## 12. SEO and discoverability

- Preserve existing URLs unless there is a strong reason and a redirect plan.
- Preserve or improve page titles and meta descriptions.
- Use one meaningful H1 per page.
- Use semantic headings in logical order.
- Add Open Graph metadata.
- Add canonical URLs where appropriate.
- Keep important page content available to crawlers.
- Use descriptive internal links.
- Add structured data only when accurate and appropriate.
- Do not hide core content exclusively inside client-only animations.

---

## 13. Suggested delivery phases

### Phase 1 — Audit and baseline
- Inspect repository, framework, dependencies, and routing.
- Crawl public website pages.
- Record page sections, assets, routes, CTAs, and current functionality.
- Capture desktop and mobile baselines.
- Deliver `WEBSITE_AUDIT.md` and route/CTA inventory.

### Phase 2 — Design system
- Establish visual direction and motion principles.
- Build tokens and shared layout.
- Build header, footer, typography, buttons, and responsive navigation.
- Deliver `DESIGN_SYSTEM.md`.

### Phase 3 — Motion prototypes
Build and test three high-value prototypes before applying motion everywhere:
1. Hero conversation animation.
2. Scroll-driven workflow routing.
3. Interactive demo trace.

Validate mobile performance and reduced-motion behaviour before continuing.

### Phase 4 — Page implementation
Implement all public pages using the shared system. Keep legal pages restrained and product pages story-led.

### Phase 5 — Functional regression
Test all existing links, forms, CTAs, registration/login routes, demo interactions, tutorial copy controls, and navigation.

### Phase 6 — Performance and accessibility
Run responsive QA, keyboard testing, reduced-motion testing, performance checks, and browser error checks.

### Phase 7 — Handover
Deliver:
- `WEBSITE_AUDIT.md`
- `DESIGN_SYSTEM.md`
- `MOTION_SPEC.md`
- `ROUTE_CTA_INVENTORY.md`
- `QA_REPORT.md`
- Short summary of changed files and any remaining limitations.

---

## 14. Acceptance criteria

The work is not complete until all of the following are true.

### Design
- [ ] Website looks distinctive and professionally art-directed.
- [ ] No repetitive generic AI landing-page layout.
- [ ] Real product UI is central to the story.
- [ ] Typography and spacing are consistent.
- [ ] All public pages use a coherent design system.

### Motion
- [ ] Hero conversation animation works.
- [ ] Scroll scenes explain actual product steps.
- [ ] Workflow connector paths animate correctly.
- [ ] Demo trace is interactive and replayable.
- [ ] No scroll hijacking.
- [ ] Reduced-motion mode remains fully usable.
- [ ] Mobile animations are simplified appropriately.

### Functionality
- [ ] Every CTA has the correct destination.
- [ ] Registration and login still work.
- [ ] Demo scenarios work.
- [ ] Tutorial copy controls work.
- [ ] All known public routes work.
- [ ] No fake or inert buttons.
- [ ] No product claims have been invented.

### Responsive and accessibility
- [ ] No horizontal overflow at target mobile widths.
- [ ] All interactions work with keyboard.
- [ ] Focus states are visible.
- [ ] Text contrast is sufficient.
- [ ] Motion preference is respected.
- [ ] Product visuals remain readable on mobile.

### Performance
- [ ] No major layout shifts.
- [ ] Images are optimised and lazy-loaded appropriately.
- [ ] No unnecessary animation libraries.
- [ ] No obvious jank on a mid-range mobile device.
- [ ] No console errors or broken network requests introduced.

---

## 15. Working instructions for the coding agent

1. Start by inspecting the repository. Do not assume the framework or folder structure.
2. Audit the live website and all public pages before implementation.
3. Do not stop after creating a beautiful homepage. The whole public website is in scope.
4. Do not replace working product functionality with static mockups.
5. Reuse actual assets and components wherever appropriate.
6. Do not fabricate data, testimonials, product features, or security claims.
7. Implement in small phases and keep the application runnable.
8. After each phase, run the relevant checks and fix regressions.
9. If a product behaviour is unclear, inspect the existing implementation before changing it.
10. Make design decisions independently; do not ask me to act as the UI designer.
11. Prioritise a small number of memorable, high-quality motion sequences over dozens of distracting animations.
12. Do not finish until every public route, CTA, and responsive layout has been checked.

### Final instruction

Make IntraFlow feel like a product visitors can understand by watching it work.

The most important visual story is:

**A customer sends a WhatsApp message → IntraFlow receives it → a workflow evaluates it → the right action is selected → a reply is delivered → the operator can inspect exactly what happened.**

Build the website around that story, while keeping the product honest, the experience fast, and every page usable on mobile.
