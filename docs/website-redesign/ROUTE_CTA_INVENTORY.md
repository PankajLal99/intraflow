# Route & CTA Inventory (`ROUTE_CTA_INVENTORY.md`)

**Rule:** Every existing CTA destination, label intent, auth requirement, and copy accuracy rule is preserved across the redesign.

---

## 1. Global Navigation & Footer Links

| Component | Visible Label | Destination | Auth Required | Target |
|---|---|---|---|---|
| `SiteHeader` | IntraFlow (Logo) | `/` | No | Same tab |
| `SiteHeader` | Demo | `/demo` | No | Same tab |
| `SiteHeader` | Tutorial | `/tutorial` | No | Same tab |
| `SiteHeader` | OpenWA | `/openwa-whatsapp-automation` | No | Same tab |
| `SiteHeader` | Pricing | `/whatsapp-automation-pricing-india` (or `/#pricing` on home) | No | Same tab |
| `SiteHeader` | Sign in | `/login` | No | Same tab |
| `SiteHeader` | Create workspace (Primary) | `/signup?plan=starter` | No | Same tab |
| `SiteFooter` | Product links | `/#features`, `/#pricing`, `/tutorial`, `/demo`, `/openwa-whatsapp-automation`, `/whatsapp-automation-pricing-india` | No | Same tab |
| `SiteFooter` | Account links | `/login`, `/signup?plan=starter` | No | Same tab |
| `SiteFooter` | Legal links | `/privacy-policy`, `/data-policy`, `/terms`, `/security` | No | Same tab |

---

## 2. Page-by-Page CTA Inventory

### Homepage (`/`)
| Section | Visible Label | Destination / Action | Auth Required |
|---|---|---|---|
| Hero (Primary) | Create OpenWA workspace | `/signup?plan=starter` | No |
| Hero (Secondary) | Try interactive demo | `/demo` | No |
| Hero (Interactive control) | Play walkthrough / Replay | Replays Scene 1 WhatsApp → Trace animation | No |
| MCP OAuth Section (Copy) | Copy | Copies `https://mcp.intraflow.in/mcp` to clipboard | No |
| MCP OAuth Section (Primary) | Register to Connect MCP | `/signup?plan=starter` | No |
| MCP OAuth Section (Secondary) | Try Interactive AI Builder Demo | `/demo` | No |
| Pricing — Starter | Start with Starter | `/signup?plan=starter` | No |
| Pricing — Professional | Get Started | `/signup?plan=professional` | No |
| Final CTA (Primary) | Start free | `/signup?plan=starter` | No |
| Final CTA (Secondary) | Read the tutorial | `/tutorial` | No |

### Interactive Demo (`/demo`)
| Section | Visible Label | Destination / Action | Auth Required |
|---|---|---|---|
| Header | Register Free | `/signup?plan=starter` | No |
| Simulator | Scenario buttons (3) | Switches active scenario & animates trace | No |
| Simulator | Replay trace | Replays step-by-step message + workflow trace | No |
| MCP Builder | Client toggle (`ChatGPT` / `Gemini`) | Switches client context | No |
| MCP Builder | Preset buttons (2) | Switches MCP tool execution trace | No |
| MCP Builder | Copy | Copies `https://mcp.intraflow.in/mcp` | No |
| MCP Builder (Primary) | Register to Connect ChatGPT / Gemini | `/signup?plan=starter` | No |
| MCP Builder (Secondary) | Open Workspace Settings | `/dashboard/settings` | Yes (redirects to login if unauthenticated) |
| Bottom CTA | Read tutorial | `/tutorial` | No |
| Bottom CTA | Start free | `/signup?plan=starter` | No |

### Tutorial (`/tutorial`)
| Section | Visible Label | Destination / Action | Auth Required |
|---|---|---|---|
| Step 01 | Create workspace | `/signup?plan=starter` | No |
| Step 02 | Try AI demo | `/demo` | No |
| Step 03 | Open workspace | `/login` | No |
| MCP Guide | Copy URL | Copies `https://mcp.intraflow.in/mcp` | No |
| MCP Guide | Copy Prompt | Copies sample AI builder prompt | No |

### OpenWA Product Page (`/openwa-whatsapp-automation`)
| Section | Visible Label | Destination / Action | Auth Required |
|---|---|---|---|
| Header / Hero (Primary) | Start free during launch / Start with Starter | `/signup?plan=starter` | No |
| Hero (Secondary) | View the demo | `/demo` | No |
| Cost link | View India launch pricing | `/whatsapp-automation-pricing-india` | No |

### India Pricing Page (`/whatsapp-automation-pricing-india`)
| Section | Visible Label | Destination / Action | Auth Required |
|---|---|---|---|
| Plan: Starter | Choose Starter | `/signup?plan=starter` | No |
| Plan: Professional | Choose Professional | `/signup?plan=professional` | No |
| Header / Secondary | See demo | `/demo` | No |

### Legal Pages (`/privacy-policy`, `/data-policy`, `/terms`, `/security`)
| Section | Visible Label | Destination / Action | Auth Required |
|---|---|---|---|
| Header | Home / Sign in | `/` and `/login` | No |
| Contact | `info@intratechnosolutions.com` | `mailto:info@intratechnosolutions.com` | No |
