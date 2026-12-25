'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  LayoutDashboard,
  Lock,
  MessageSquare,
  Play,
  PlugZap,
  Workflow,
} from 'lucide-react'
import { ChatGPTLogo, GeminiLogo } from '@/components/AiBrandLogos'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { PageContainer } from '@/components/layout/PageContainer'
import { MCP_SAMPLE_PROMPT, MCP_SERVER_URL } from '@/data/plans'
import { cn } from '@/lib/cn'

const PHASES = [
  {
    number: '01',
    title: 'Create and shape the workspace',
    summary: 'Create an account, choose a plan, and select a preset or Custom AI Builder use case.',
    checks: [
      'Choose Starter or Professional.',
      'Pick a use case or Custom AI Builder.',
      'Optionally connect ChatGPT or Gemini via OAuth MCP.',
    ],
    href: '/signup?plan=starter',
    cta: 'Create workspace',
  },
  {
    number: '02',
    title: 'Connect ChatGPT or Gemini & test',
    summary: 'Link your AI assistant via OAuth MCP to configure business context, guardrails, and workflows.',
    checks: [
      'Add https://mcp.intraflow.in/mcp in ChatGPT or Gemini.',
      'Authorize with matching email or IntraFlow login.',
      'Run test_workflow & simulate_whatsapp safely.',
    ],
    href: '/demo',
    cta: 'Try AI demo',
  },
  {
    number: '03',
    title: 'Pair OpenWA & go live',
    summary: 'Scan the OpenWA WhatsApp QR only when your tested workflow behaves as expected.',
    checks: [
      'Open Settings and scan the OpenWA WhatsApp QR.',
      'Activate the approved workflow.',
      'Monitor messages, deliveries, and flagged turns.',
    ],
    href: '/login',
    cta: 'Open workspace',
  },
]

const DEEP_DIVE = [
  {
    icon: LayoutDashboard,
    title: 'Daily dashboard',
    items: ['Connection status first', 'Short setup checklist', 'Direct links to chats, groups, and settings'],
  },
  {
    icon: Workflow,
    title: 'Workflow builder',
    items: ['Trigger one incoming event', 'Route by condition', 'Test every branch before activation'],
  },
  {
    icon: MessageSquare,
    title: 'Customer conversations',
    items: ['Review replies in the inbox', 'Separate automated tests from live messages', 'Keep human handoff available'],
  },
]

export default function TutorialPage() {
  const [activePhase, setActivePhase] = useState(0)
  const [copiedUrl, setCopiedUrl] = useState(false)
  const [copiedPrompt, setCopiedPrompt] = useState(false)

  const copyUrl = () => {
    navigator.clipboard?.writeText(MCP_SERVER_URL)
    setCopiedUrl(true)
    window.setTimeout(() => setCopiedUrl(false), 1800)
  }

  const copyPrompt = () => {
    navigator.clipboard?.writeText(MCP_SAMPLE_PROMPT)
    setCopiedPrompt(true)
    window.setTimeout(() => setCopiedPrompt(false), 1800)
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#fafaf9] text-slate-950">
      <SiteHeader variant="light" />

      <main className="flex-1 py-12 sm:py-16">
        <PageContainer>
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              Product &amp; AI MCP Tutorial
            </div>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight text-slate-950 sm:text-5xl">
              From blank workspace to an AI-powered OpenWA flow.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
              Follow the 3-step launch path below, then connect ChatGPT or Gemini to manage workflows, business context, and OpenWA automatically.
            </p>
            <div className="mt-5 flex flex-wrap gap-2 text-xs text-slate-700">
              <span className="rounded-full border border-slate-300 bg-white px-3 py-1.5">
                OpenWA is the primary provider
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-1.5">
                <ChatGPTLogo className="h-3.5 w-3.5 text-slate-900" /> ChatGPT MCP
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-1.5">
                <GeminiLogo className="h-3.5 w-3.5" /> Gemini MCP
              </span>
              <span className="rounded-full border border-slate-300 bg-white px-3 py-1.5">
                Free during launch
              </span>
            </div>
          </div>

          {/* Step progress bar */}
          <div className="mt-8 flex flex-wrap gap-2" role="tablist" aria-label="Onboarding steps">
            {PHASES.map((phase, idx) => (
              <button
                key={phase.number}
                type="button"
                role="tab"
                aria-selected={activePhase === idx}
                onClick={() => setActivePhase(idx)}
                className={cn(
                  'min-h-[40px] rounded-xl border px-4 text-xs font-semibold transition-colors',
                  activePhase === idx
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                )}
              >
                Step {phase.number}: {phase.title}
              </button>
            ))}
          </div>

          <div className="mt-6 space-y-4">
            {PHASES.map((phase, idx) => (
              <section
                key={phase.number}
                className={cn(
                  'grid gap-5 rounded-2xl border bg-white p-5 transition-all sm:grid-cols-[64px_1fr_auto] sm:items-start sm:p-6',
                  activePhase === idx
                    ? 'border-emerald-500 shadow-md'
                    : 'border-slate-200 shadow-xs'
                )}
              >
                <span className="font-mono text-2xl font-bold text-emerald-700">{phase.number}</span>
                <div>
                  <h2 className="text-xl font-semibold text-slate-950">{phase.title}</h2>
                  <p className="mt-1 text-sm text-slate-600">{phase.summary}</p>
                  <ul className="mt-4 grid gap-2 sm:grid-cols-3">
                    {phase.checks.map((check) => (
                      <li key={check} className="flex gap-2 text-sm text-slate-700">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                        <span>{check}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <Link
                  href={phase.href}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-900 hover:bg-slate-50"
                >
                  {phase.cta}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </section>
            ))}
          </div>

          {/* Connect ChatGPT & Gemini Active Guide */}
          <section className="mt-10 space-y-6 rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  <PlugZap className="h-4 w-4" aria-hidden="true" />
                  Connect Your AI Assistant (OAuth 2.1 PKCE)
                </div>
                <h2 className="mt-1 text-2xl font-semibold text-slate-950">
                  How to connect ChatGPT or Gemini to make IntraFlow active
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Register your IntraFlow account first. Your ChatGPT / Gemini email should match your IntraFlow email, or sign in with your IntraFlow login ID &amp; password during OAuth consent.
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900">
                  <ChatGPTLogo className="h-4 w-4 text-slate-900" /> ChatGPT
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900">
                  <GeminiLogo className="h-4 w-4" /> Gemini
                </span>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-5">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <ChatGPTLogo className="h-5 w-5 text-slate-900" />
                  Connect in ChatGPT
                </div>
                <ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-700">
                  <li>
                    Open <strong>ChatGPT → Settings → Connectors / Apps</strong> and add a new MCP server.
                  </li>
                  <li>
                    Paste <code className="rounded border bg-white px-1.5 py-0.5 font-mono text-xs">{MCP_SERVER_URL}</code> as the Server URL.
                  </li>
                  <li>
                    Complete the IntraFlow OAuth consent screen using your registered IntraFlow email &amp; password.
                  </li>
                </ol>
              </div>

              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-5">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <GeminiLogo className="h-5 w-5" />
                  Connect in Gemini
                </div>
                <ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-700">
                  <li>
                    Open <strong>Gemini / Google AI Studio / Antigravity MCP</strong> settings and add an HTTP MCP connector.
                  </li>
                  <li>
                    Use <code className="rounded border bg-white px-1.5 py-0.5 font-mono text-xs">{MCP_SERVER_URL}</code> (or your 1-click key from Dashboard → Settings).
                  </li>
                  <li>
                    Approve OAuth access — your Gemini email should match or enter your IntraFlow login credentials.
                  </li>
                </ol>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <Lock className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" /> OAuth MCP Server URL
                  </span>
                  <button
                    type="button"
                    onClick={copyUrl}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-slate-950 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedUrl ? 'Copied' : 'Copy URL'}
                  </button>
                </div>
                <p className="select-all rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900">
                  {MCP_SERVER_URL}
                </p>
              </div>

              <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-emerald-950">
                    First prompt to activate your AI Builder
                  </span>
                  <button
                    type="button"
                    onClick={copyPrompt}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    {copiedPrompt ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedPrompt ? 'Copied' : 'Copy Prompt'}
                  </button>
                </div>
                <p className="select-all rounded-lg border border-emerald-200 bg-white px-3 py-2 font-mono text-xs text-slate-800">
                  &ldquo;{MCP_SAMPLE_PROMPT}&rdquo;
                </p>
              </div>
            </div>
          </section>

          <section className="mt-12 rounded-2xl bg-zinc-950 p-6 text-white sm:p-8">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-emerald-300">
              <Play className="h-4 w-4" aria-hidden="true" />
              Deep-dive operating plan
            </div>
            <h2 className="mt-2 text-2xl font-semibold">A compact checklist for a reliable launch.</h2>
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {DEEP_DIVE.map((card) => {
                const Icon = card.icon
                return (
                  <div key={card.title} className="rounded-xl border border-white/10 bg-white/5 p-5">
                    <Icon className="h-5 w-5 text-emerald-400" aria-hidden="true" />
                    <h3 className="mt-3 font-semibold">{card.title}</h3>
                    <ul className="mt-3 space-y-2 text-sm text-slate-300">
                      {card.items.map((item) => (
                        <li key={item} className="flex gap-2">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )
              })}
            </div>
          </section>
        </PageContainer>
      </main>

      <SiteFooter />
    </div>
  )
}
