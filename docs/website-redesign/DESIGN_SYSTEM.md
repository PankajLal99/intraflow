# IntraFlow Design System (`DESIGN_SYSTEM.md`)

## 1. Creative Direction
- **Character:** Editorial SaaS product launch meets practical, inspectable engineering tool.
- **Core Principle:** Product UI is the hero. Every section demonstrates a concrete IntraFlow capability (WhatsApp message arrival, Yes/No routing, guardrails, OAuth MCP, draft-to-test lifecycle, inbox telemetry) rather than decorative gradients or repeated 3-card grids.

---

## 2. Colour Tokens

| Token | Value | Usage |
|---|---|---|
| `--surface-canvas` | `#fafaf9` | Primary light editorial background |
| `--surface-elevated` | `#ffffff` | Product windows, cards, tables, sticky header |
| `--surface-muted` | `#f1f5f9` | Subtle inset panels, code chips, secondary surfaces |
| `--surface-dark` | `#09090b` | High-contrast technical stages (MCP OAuth, Demo) |
| `--surface-whatsapp` | `#efeae2` | Authentic WhatsApp chat canvas |
| `--bubble-outgoing` | `#d9fdd3` | Outgoing automated WhatsApp reply bubble |
| `--text-primary` | `#0f172a` | Headings and primary body copy |
| `--text-secondary` | `#475569` | Supporting descriptions and metadata |
| `--text-muted` | `#64748b` | Captions, timestamps, table headers |
| `--border-subtle` | `#e2e8f0` | Hairline structural borders |
| `--border-strong` | `#cbd5e1` | Interactive control borders |
| `--accent-primary` | `#059669` | Primary brand/OpenWA emerald (`hover: #047857`) |
| `--accent-soft` | `#ecfdf5` | Status pills, active route highlight, passed state |
| `--accent-ink` | `#065f46` | Accessible text on `--accent-soft` (`>= 4.5:1`) |
| `--status-info` | `#2563eb` | Execution trace / workflow node indicator |
| `--status-warn` | `#b45309` | Safety notices and human-handoff indicators |

---

## 3. Typography
- **Font Family:** `Inter` (`next/font/google` in `frontend/src/app/layout.tsx`) for crisp UI legibility + monospace (`ui-monospace, SFMono-Regular, Menlo, monospace`) for MCP URLs, regex conditions, and trace timings.
- **Type Scale:**
  - Hero Display (`h1`): `text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight leading-[1.08]`
  - Section Heading (`h2`): `text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.15]`
  - Card / Step Heading (`h3`): `text-lg sm:text-xl font-semibold tracking-tight`
  - Body Lead: `text-base sm:text-lg leading-relaxed text-slate-600`
  - Body / UI: `text-sm sm:text-base leading-relaxed`
  - Technical Micro-label: `text-xs font-semibold uppercase tracking-[0.14em]`

---

## 4. Layout, Spacing & Elevation
- **Max Container Width:** `max-w-6xl` (`1152px`) for editorial & product stages; `max-w-3xl` (`768px`) for legal reading columns.
- **Breakpoints:** Mobile QA at `360px`, `375px`, `390px`, `430px`; Tailwind `sm: 640px`, `md: 768px`, `lg: 1024px`, `xl: 1280px`.
- **Radii:** `rounded-lg` (`8px`) for buttons/inputs, `rounded-xl` (`12px`) for chat bubbles/trace rows, `rounded-2xl` (`16px`) for product windows.
- **Elevation:** Crisp `1px` borders (`border-slate-200`) paired with restrained shadows (`shadow-sm`, `shadow-lg` on primary product stages only). No neon glows or heavy glassmorphism.

---

## 5. Motion Principles
- **Curves:** Natural deceleration `cubic-bezier(0.22, 1, 0.36, 1)`.
- **Timings:** Micro-interactions `140ms`, UI transitions `220ms`, WhatsApp message arrivals `300ms`, section reveals `420ms`.
- **Accessibility:** All animations honour `prefers-reduced-motion: reduce` (`MotionConfig reducedMotion="user"`, `gsap.matchMedia()`, CSS media query).
- **Mobile Discipline:** No sticky desktop workflow canvases below `1024px`; compact vertical sequences instead.
