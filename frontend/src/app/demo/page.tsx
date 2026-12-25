'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Copy,
  Check,
  Lock,
  MessageSquare,
  Play,
  PlugZap,
  ShieldCheck,
  Sparkles,
  Workflow,
} from 'lucide-react'
import { MotionReveal } from '@/components/MotionReveal'
import { ChatGPTLogo, GeminiLogo } from '@/components/AiBrandLogos'

const SAMPLE_SCENARIOS = [
  {
    id: 'feedback',
    label: 'Low service rating',
    customerMessage: 'I would give your service a 2. The replies are too slow.',
    reply: 'Sorry it missed the mark. What should we change?',
    steps: [
      { name: 'OpenWA trigger', detail: 'Incoming message received on main-session' },
      { name: 'Parent Guard review', detail: 'Allowed feedback request (business-scoped)' },
      { name: 'AI condition route', detail: 'Low score matched → branch=yes' },
      { name: 'WhatsApp reply', detail: 'Ask what to improve' },
    ],
  },
  {
    id: 'order',
    label: 'Order tracking inquiry',
    customerMessage: 'Where is my order ORD-1001?',
    reply: 'Order ORD-1001 is packed and leaves the warehouse today.',
    steps: [
      { name: 'OpenWA trigger', detail: 'Incoming message received on main-session' },
      { name: 'Parent Guard review', detail: 'Allowed order inquiry' },
      { name: 'AI condition route', detail: 'Order status matched → branch=yes' },
      { name: 'lookup_order action', detail: 'Fetched live status for ORD-1001' },
    ],
  },
  {
    id: 'support',
    label: 'Human handoff request',
    customerMessage: 'I need to talk to a human agent about a refund.',
    reply: 'Connecting you to our support team now. A specialist will reply shortly.',
    steps: [
      { name: 'OpenWA trigger', detail: 'Incoming message received on main-session' },
      { name: 'Parent Guard review', detail: 'Allowed customer support request' },
      { name: 'AI condition route', detail: 'Support/refund matched → branch=no' },
      { name: 'handoff action', detail: 'Paused bot and notified support team' },
    ],
  },
]

const MCP_PRESETS = [
  {
    id: 'order_support',
    label: 'OpenWA Order & Support Flow',
    prompt: 'Check my OpenWA session, build an order tracking & human handoff workflow, and test it.',
    tools: [
      'ai_docs() → Loaded OpenWA node schema & branch rules',
      'list_openwa_sessions() → main-session connected',
      'create_workflow("Order & Support Router", ...) → Saved draft with trigger, ai_prompt condition, lookup_order, and handoff',
      'test_workflow(id, "Where is ORD-1001?") → Passed (4 steps traced)',
    ],
  },
  {
    id: 'catalog_menu',
    label: 'Interactive Menu & Lead Capture',
    prompt: 'Create a 3-button OpenWA welcome menu for products, pricing, and sales callback, then simulate a chat.',
    tools: [
      'ai_docs() → Loaded menu & wait_for_reply rules',
      'create_workflow("Welcome Menu", ...) → Saved 3-option interactive menu + save_lead action',
      'simulate_whatsapp("Hi, show pricing") → Replied with interactive options',
    ],
  },
]

export default function DemoPage() {
  const [scenarioIdx, setScenarioIdx] = useState(0)
  const [aiClient, setAiClient] = useState<'ChatGPT' | 'Gemini'>('ChatGPT')
  const [presetIdx, setPresetIdx] = useState(0)
  const [mcpRan, setMcpRan] = useState(true)
  const [copiedOAuth, setCopiedOAuth] = useState(false)

  const scenario = SAMPLE_SCENARIOS[scenarioIdx]
  const preset = MCP_PRESETS[presetIdx]

  const copyOAuthUrl = () => {
    navigator.clipboard?.writeText('https://mcp.intraflow.in/mcp')
    setCopiedOAuth(true)
    setTimeout(() => setCopiedOAuth(false), 1800)
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <span className="rounded-xl bg-emerald-500 p-2">
            <MessageSquare className="h-5 w-5" />
          </span>
          IntraFlow
        </Link>
        <div className="flex items-center gap-3">
          <Link href="/tutorial" className="text-sm font-medium text-slate-300 hover:text-white">Tutorial</Link>
          <Link href="/login" className="text-sm font-medium text-slate-300 hover:text-white">Sign in</Link>
          <Link href="/signup?plan=starter" className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-950">
            Register Free
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-16 pt-10">
        <MotionReveal>
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-300">
              <Play className="h-3.5 w-3.5" />
              Interactive OpenWA &amp; AI MCP Demo
            </span>
            <h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-6xl">
              Test OpenWA workflows &amp; ChatGPT / Gemini MCP live.
            </h1>
            <p className="mt-5 max-w-2xl text-lg text-slate-300">
              Try sample WhatsApp messages below, or preview how ChatGPT &amp; Gemini build OpenWA workflows automatically once you register.
            </p>
          </div>
        </MotionReveal>

        {/* Interactive OpenWA Simulator */}
        <div className="mt-10 flex flex-wrap gap-2">
          {SAMPLE_SCENARIOS.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setScenarioIdx(idx)}
              className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                scenarioIdx === idx
                  ? 'bg-emerald-500 text-slate-950'
                  : 'border border-white/15 bg-white/[0.04] text-slate-300 hover:bg-white/10'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-[0.95fr_1.05fr]">
          <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold">
                <MessageSquare className="h-5 w-5 text-emerald-400" />
                OpenWA WhatsApp Simulator
              </div>
              <span className="rounded-full bg-emerald-400/10 px-2.5 py-1 text-xs text-emerald-300">Test mode</span>
            </div>
            <div className="mt-5 space-y-3 rounded-xl bg-[#efeae2] p-4 text-sm text-slate-900">
              <div className="max-w-[88%] rounded-xl rounded-tl-none bg-white px-3 py-2 shadow-sm">
                {scenario.customerMessage}
              </div>
              <div className="ml-auto max-w-[88%] rounded-xl rounded-tr-none bg-[#d9fdd3] px-3 py-2 shadow-sm">
                {scenario.reply}
                <p className="mt-1 text-right text-[10px] text-emerald-700">Delivered · 1s</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300">No WhatsApp account needed in demo</span>
              <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300">Persisted trace</span>
            </div>
          </section>

          <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <div className="flex items-center gap-2 font-semibold">
              <Workflow className="h-5 w-5 text-blue-400" />
              Workflow Trace
            </div>
            <div className="mt-5 space-y-3">
              {scenario.steps.map((step, index) => (
                <div key={step.name} className="flex items-center gap-3 rounded-xl border border-white/10 bg-slate-900/70 p-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-500/15 text-sm font-semibold text-blue-300">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{step.name}</p>
                    <p className="text-sm text-slate-400">{step.detail}</p>
                  </div>
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-sm text-emerald-100">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              The Parent Guard verified the request before the workflow ran.
            </div>
          </section>
        </div>

        {/* Interactive ChatGPT & Gemini MCP Builder Demo */}
        <section className="mt-10 rounded-2xl border border-emerald-400/25 bg-gradient-to-br from-slate-900 to-blue-950/60 p-6 sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-3 py-1 text-xs font-semibold text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" />
                Connect ChatGPT or Gemini via OAuth MCP
              </span>
              <h2 className="mt-3 text-2xl font-bold sm:text-3xl">
                Build &amp; test OpenWA workflows straight from {aiClient}
              </h2>
              <p className="mt-1 text-sm text-slate-300">
                Available automatically after free IntraFlow registration. Your {aiClient} email should match your IntraFlow email, or sign in with your IntraFlow login ID &amp; password during OAuth consent.
              </p>
            </div>
            <div className="flex rounded-xl border border-white/15 bg-slate-950 p-1 self-start">
              {(['ChatGPT', 'Gemini'] as const).map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setAiClient(name)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                    aiClient === name ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {name === 'ChatGPT' ? (
                    <ChatGPTLogo className="h-3.5 w-3.5" />
                  ) : (
                    <GeminiLogo className="h-3.5 w-3.5" />
                  )}
                  {name}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-2">
            {MCP_PRESETS.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setPresetIdx(idx)
                  setMcpRan(true)
                }}
                className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                  presetIdx === idx
                    ? 'bg-blue-500 text-white'
                    : 'border border-white/15 bg-white/[0.04] text-slate-300 hover:bg-white/10'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-slate-950/80 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Prompt sent in {aiClient}</span>
                <span className="font-mono text-emerald-300">MCP OAuth 2.1</span>
              </div>
              <p className="rounded-lg border border-white/10 bg-white/[0.03] p-3 text-sm text-white">
                &ldquo;{preset.prompt}&rdquo;
              </p>
              {mcpRan && (
                <div className="space-y-2 pt-1">
                  <p className="text-xs font-semibold text-emerald-300">IntraFlow MCP Tool Execution:</p>
                  {preset.tools.map((t) => (
                    <div key={t} className="rounded-lg bg-slate-900 px-3 py-2 font-mono text-xs text-slate-200">
                      {t}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-white/10 bg-slate-950/80 p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <PlugZap className="h-4 w-4 text-emerald-400" />
                  Your {aiClient} OAuth MCP Link (After Registration)
                </div>
                <div className="flex gap-2">
                  <input
                    id="demo-mcp-oauth-url"
                    name="demo-mcp-oauth-url"
                    aria-label="IntraFlow OAuth MCP URL"
                    readOnly
                    value="https://mcp.intraflow.in/mcp"
                    className="flex-1 rounded-lg border border-white/15 bg-slate-900 px-3 py-2 font-mono text-xs text-emerald-300"
                  />
                  <button
                    type="button"
                    onClick={copyOAuthUrl}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20"
                  >
                    {copiedOAuth ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedOAuth ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <div className="flex items-start gap-2 rounded-lg border border-emerald-400/20 bg-emerald-400/10 p-3 text-xs text-emerald-100">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Safe from outsiders: OAuth 2.1 PKCE S256 requires a registered IntraFlow account. Matching email or IntraFlow login ID + password completes authorization.
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <Link
                  href="/signup?plan=starter"
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  Register to Connect {aiClient}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/dashboard/settings"
                  className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
                >
                  Open Workspace Settings
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-8 rounded-2xl bg-white p-6 text-slate-900 sm:p-8">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2 text-sm font-semibold text-blue-700">
                <Bot className="h-4 w-4" />
                Your turn
              </div>
              <h2 className="mt-2 text-2xl font-bold">Create a workspace, connect ChatGPT or Gemini, and run the first OpenWA workflow.</h2>
              <p className="mt-2 text-sm text-slate-600">Onboarding adds safe OpenWA draft workflows. You stay in control of when they go live.</p>
            </div>
            <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
              <Link href="/tutorial" className="inline-flex items-center justify-center rounded-lg border border-slate-300 px-4 py-3 text-sm font-semibold hover:bg-slate-50">
                Read tutorial
              </Link>
              <Link href="/signup?plan=starter" className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700">
                Start free
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
