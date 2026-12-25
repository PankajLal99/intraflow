import Link from 'next/link'
import {
  ArrowRight,
  BarChart3,
  CalendarCheck,
  CheckCircle2,
  MessageSquare,
  Shield,
  ShieldCheck,
  Users,
  Workflow,
} from 'lucide-react'
import { ChatGPTLogo, GeminiLogo } from '@/components/AiBrandLogos'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { SectionShell } from '@/components/layout/SectionShell'
import { PageContainer } from '@/components/layout/PageContainer'
import { MotionPreference } from '@/components/motion/MotionPreference'
import { SideLogPeek } from '@/components/motion/SideLogPeek'
import { HeroWalkthrough } from '@/components/product/HeroWalkthrough'
import { WorkflowRoutingStory } from '@/components/product/WorkflowRoutingStory'
import {
  DecisionBranchScene,
  GuardrailsScene,
  McpOAuthScene,
  TestAndInboxScene,
} from '@/components/product/HomeStorySections'
import { PricingTable } from '@/components/marketing/PricingTable'
import { LaunchCountdown } from '@/components/marketing/LaunchCountdown'
import { FAQAccordion, type FAQItemData } from '@/components/marketing/FAQAccordion'

const FAQ_ITEMS: FAQItemData[] = [
  {
    question: 'How do I connect ChatGPT or Gemini to IntraFlow MCP?',
    answer:
      'Register an IntraFlow workspace first, then add https://mcp.intraflow.in/mcp in ChatGPT Connectors or Gemini MCP. Complete OAuth 2.1 PKCE consent using a matching email or your IntraFlow login ID and password.',
  },
  {
    question: 'Can ChatGPT or Gemini configure my OpenWA workflows and business guardrails?',
    answer:
      'Yes. Once authorized, ChatGPT and Gemini can check workspace progress, update business context and blocked keywords, pair OpenWA sessions, create multi-turn workflows, and run safe tests.',
  },
  {
    question: 'Do workflows go live automatically after testing?',
    answer:
      'No. New and AI-generated workflows remain in Draft while you run sample messages and inspect the execution trace. You choose when to activate a workflow.',
  },
  {
    question: 'Is OpenWA WhatsApp automation free during launch?',
    answer:
      'Yes. Starter and Professional plans are ₹0 during launch with 50 included live messages plus 100 extra messages per month. Test and simulator runs do not count.',
  },
]

const CAPABILITY_PILLARS = [
  { icon: Workflow, label: 'Visual Builder', value: 'No-code flows' },
  { icon: Shield, label: 'Parent Guardrails', value: 'Built-in scope' },
  { icon: Users, label: 'Workspace Isolation', value: 'Multi-tenant' },
  { icon: BarChart3, label: 'Execution Traces', value: 'Step by step' },
]

export default function HomePage() {
  const productSchema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'IntraFlow',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    description:
      'OpenWA WhatsApp automation with ChatGPT & Gemini MCP OAuth auto-connect, visual AI workflows, branch testing, and delivery traces.',
    url: 'https://intraflow.in',
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'INR',
      priceSpecification: { '@type': 'UnitPriceSpecification', unitText: 'month' },
    },
  }

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ_ITEMS.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  }

  return (
    <MotionPreference>
      <div className="min-h-screen bg-zinc-950 text-slate-950">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
        />

        <SiteHeader variant="dark" />

        <main>
          {/* Scene 1 — High-contrast Dark Presentation Hero + Live Switchable Walkthrough */}
          <section className="relative overflow-x-clip bg-zinc-950 pt-8 pb-20 text-white sm:pt-10 sm:pb-24">
            <SideLogPeek
              side="left"
              tag="Sample · Inbound"
              title="ORD-4821 received"
              detail="session: main · 12ms"
              tone="emerald"
              dark
              className="top-[32%]"
            />
            <SideLogPeek
              side="right"
              tag="Sample · Trace"
              title="Branch: YES → 200ms"
              detail="reply_verified: true"
              tone="blue"
              dark
              className="top-[38%]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_at_top,_rgba(16,185,129,0.18),_transparent_65%)]"
            />
            <PageContainer className="relative">
              <div className="mx-auto max-w-3xl text-center">
                <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3.5 py-1 text-xs font-medium text-emerald-200">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
                  <span>OpenWA WhatsApp Automation</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-white">
                    <ChatGPTLogo className="h-3.5 w-3.5 text-emerald-300" /> ChatGPT
                  </span>
                  <span>&amp;</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-white">
                    <GeminiLogo className="h-3.5 w-3.5" /> Gemini MCP
                  </span>
                </div>

                <h1 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-5xl lg:text-[3.25rem] lg:leading-[1.08]">
                  Turn WhatsApp conversations into workflows you can{' '}
                  <span className="text-emerald-400">see, test, and control.</span>
                </h1>

                <p className="mx-auto mt-3.5 max-w-2xl text-base leading-relaxed text-slate-300">
                  Pair your business WhatsApp with OpenWA, connect ChatGPT or Gemini via OAuth MCP after registration, test every Yes/No branch on sample messages, and inspect every execution trace before going live.
                </p>

                <div className="mt-4 flex justify-center">
                  <LaunchCountdown compact />
                </div>

                <div className="mt-5 flex flex-col items-center justify-center gap-3 sm:flex-row">
                  <Link
                    href="/signup?plan=starter"
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-emerald-500 px-6 text-sm font-semibold text-zinc-950 shadow-sm transition-colors hover:bg-emerald-400 sm:w-auto"
                  >
                    Create OpenWA workspace
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/demo"
                    className="inline-flex min-h-[44px] w-full items-center justify-center whitespace-nowrap rounded-xl border border-white/20 bg-white/5 px-6 text-sm font-semibold text-white transition-colors hover:bg-white/10 sm:w-auto"
                  >
                    Try interactive demo
                  </Link>
                </div>
              </div>

              <div className="mx-auto mt-7 max-w-5xl">
                <HeroWalkthrough />
              </div>

              {/* Capability Strip */}
              <div className="mx-auto mt-8 grid max-w-5xl grid-cols-2 gap-3 sm:grid-cols-4">
                {CAPABILITY_PILLARS.map((item) => {
                  const Icon = item.icon
                  return (
                    <div
                      key={item.label}
                      className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-left"
                    >
                      <div className="flex items-center gap-2 text-emerald-400">
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="text-xs font-medium text-slate-300">{item.label}</span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-white">{item.value}</p>
                    </div>
                  )
                })}
              </div>
            </PageContainer>
          </section>

          {/* Scene 2 — A message becomes a decision */}
          <SectionShell id="story" surface="elevated" layered>
            <SideLogPeek
              side="left"
              tag="Router · Condition"
              title="regex /\bORD-\d+\b/"
              detail="branch: yes (highlighted)"
              tone="emerald"
              dark={false}
            />
            <DecisionBranchScene />
          </SectionShell>

          {/* Scene 3 — Business context and guardrails */}
          <SectionShell surface="muted">
            <SideLogPeek
              side="right"
              tag="Parent Guard"
              title="Scope & keywords ok"
              detail="handoff: ready on escalation"
              tone="amber"
              dark={false}
            />
            <GuardrailsScene />
          </SectionShell>

          {/* Scene 4 — AI and MCP tools (OAuth 2.1 PKCE after registration) */}
          <SectionShell id="mcp-connect" surface="dark" layered>
            <SideLogPeek
              side="left"
              tag="MCP · OAuth 2.1"
              title="create_workflow(draft)"
              detail="PKCE S256 · post-signup"
              tone="emerald"
              dark
            />
            <McpOAuthScene />
          </SectionShell>

          {/* Scene 5 — The workflow builder (Dark sticky stage on desktop + Mobile vertical stack) */}
          <SectionShell id="features" surface="elevated" layered>
            <SideLogPeek
              side="right"
              tag="Visual Builder"
              title="5-step execution graph"
              detail="sticky trace · live sync"
              tone="emerald"
              dark={false}
            />
            <div className="mb-10 max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
                03 · Visual workflow builder
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
                Watch how one message moves from trigger to verified reply.
              </h2>
            </div>
            <WorkflowRoutingStory />
          </SectionShell>

          {/* Real-Life Use Case Presentation Spotlight (Dental Clinic) */}
          <SectionShell surface="dark" layered className="py-16 sm:py-20">
            <SideLogPeek
              side="right"
              tag="Clinic · Sample"
              title="Slot 3:30 PM confirmed"
              detail="clinical_questions → staff"
              tone="blue"
              dark
            />
            <div className="grid items-center gap-8 rounded-2xl border border-emerald-400/25 bg-gradient-to-br from-slate-900 to-zinc-950 p-6 sm:p-10 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-7">
                <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                  <CalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Real-life workflow presentation
                </span>
                <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  See a Dental Clinic run bookings, reminders &amp; staff hand-offs on WhatsApp.
                </h2>
                <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
                  Walk through a complete 7-stage patient journey—from “Can I book a cleaning?” to clinic-calendar slot confirmation, visit check-in, and approved follow-up—without pretending to be an AI doctor.
                </p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row lg:col-span-5 lg:justify-end">
                <Link
                  href="/dental-clinic-whatsapp-automation"
                  className="inline-flex min-h-[46px] shrink-0 whitespace-nowrap items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400"
                >
                  Watch Dental Clinic Journey
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </SectionShell>

          {/* Scene 6 & 7 — Test before going live + Inbox & operations */}
          <SectionShell id="screenshots" surface="canvas" layered>
            <SideLogPeek
              side="left"
              tag="Test Mode"
              title="0 live units consumed"
              detail="draft_status: Test passed"
              tone="emerald"
              dark={false}
            />
            <div className="mb-10 max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
                Observability &amp; safety
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
                Draft, test, approve—then monitor every conversation.
              </h2>
            </div>
            <TestAndInboxScene />
          </SectionShell>

          {/* Three-step OpenWA onboarding */}
          <SectionShell surface="elevated">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
                  OpenWA onboarding
                </p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
                  Three steps from blank workspace to live replies
                </h2>
              </div>
              <div className="flex flex-wrap gap-4">
                <Link
                  href="/openwa-whatsapp-automation"
                  className="text-sm font-semibold text-emerald-700 hover:text-emerald-800"
                >
                  Read OpenWA safety &amp; pairing guide →
                </Link>
                <Link
                  href="/tutorial"
                  className="text-sm font-semibold text-slate-700 hover:text-slate-950"
                >
                  Step-by-step tutorial →
                </Link>
              </div>
            </div>

            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {[
                {
                  step: '01',
                  icon: MessageSquare,
                  title: 'Pair an existing WhatsApp',
                  body: 'Scan an OpenWA QR code from WhatsApp Linked Devices using your established business number.',
                },
                {
                  step: '02',
                  icon: Workflow,
                  title: 'Build and test branches',
                  body: 'Draft rules in the visual builder or via ChatGPT/Gemini MCP, then run sample messages safely.',
                },
                {
                  step: '03',
                  icon: ShieldCheck,
                  title: 'Approve and monitor',
                  body: 'Activate only after the trace passes, then track deliveries, unread chats, and handoffs.',
                },
              ].map((item) => {
                const Icon = item.icon
                return (
                  <div
                    key={item.step}
                    className="rounded-2xl border border-slate-200 bg-slate-50 p-6"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-emerald-700">
                        STEP {item.step}
                      </span>
                      <Icon className="h-4 w-4 text-slate-500" aria-hidden="true" />
                    </div>
                    <h3 className="mt-3 text-lg font-semibold text-slate-950">{item.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.body}</p>
                  </div>
                )
              })}
            </div>
          </SectionShell>

          {/* Scene 8 — Plans and conversion (Dark contrast stage) */}
          <SectionShell id="pricing" surface="dark" layered>
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-300">
                Launch pricing
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                Choose the right workspace
              </h2>
              <p className="mt-3 text-base text-slate-300">
                Free during the launch period. Test and simulator runs do not count against your monthly live message allowance.
              </p>
              <div className="mt-5 flex justify-center">
                <LaunchCountdown />
              </div>
            </div>

            <div className="mx-auto mt-10 max-w-4xl">
              <PricingTable dark />
            </div>

            <div className="mt-6 text-center">
              <Link
                href="/whatsapp-automation-pricing-india"
                className="text-sm font-semibold text-emerald-300 underline decoration-emerald-400/40 underline-offset-4 hover:text-emerald-200"
              >
                See full India launch pricing &amp; allowance breakdown
              </Link>
            </div>
          </SectionShell>

          {/* Scene 9 — FAQ & Final CTA */}
          <SectionShell id="faq" surface="canvas" layered narrow>
            <div className="mb-8 text-center">
              <h2 className="text-3xl font-semibold tracking-tight text-slate-950">
                Frequently asked questions
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                OpenWA pairing, ChatGPT &amp; Gemini OAuth MCP, and launch allowances.
              </p>
            </div>
            <FAQAccordion items={FAQ_ITEMS} />
          </SectionShell>

          <SectionShell surface="dark" layered className="py-16 sm:py-20">
            <div className="flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
              <div className="max-w-2xl">
                <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Message → Workflow → Tested Reply
                </p>
                <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
                  Pair one OpenWA session and test your first route today.
                </h2>
                <p className="mt-3 text-base text-slate-300">
                  Start free during launch, test every branch in draft mode, and stay in control of what goes live.
                </p>
              </div>
              <div className="flex w-full shrink-0 flex-col gap-3 sm:w-auto sm:flex-row">
                <Link
                  href="/signup?plan=starter"
                  className="inline-flex min-h-[48px] shrink-0 whitespace-nowrap items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 text-sm font-semibold text-zinc-950 hover:bg-emerald-400"
                >
                  Create workspace
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/tutorial"
                  className="inline-flex min-h-[48px] shrink-0 whitespace-nowrap items-center justify-center rounded-xl border border-white/20 px-6 text-sm font-semibold text-white hover:bg-white/10"
                >
                  Read tutorial
                </Link>
              </div>
            </div>
          </SectionShell>
        </main>

        <SiteFooter />
      </div>
    </MotionPreference>
  )
}
