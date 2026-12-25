'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Lock,
  MessageSquare,
  Play,
  PlugZap,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Workflow,
} from 'lucide-react'
import { ChatGPTLogo, GeminiLogo } from '@/components/AiBrandLogos'
import { TraceSequence, type TraceStepItem } from '@/components/motion/TraceSequence'
import { WhatsAppConversation } from './WhatsAppConversation'
import { MCP_SERVER_URL } from '@/data/plans'
import { cn } from '@/lib/cn'

interface DemoScenario {
  id: string
  label: string
  customerName: string
  customerInitials: string
  customerMessage: string
  reply: string
  steps: TraceStepItem[]
}

const SAMPLE_SCENARIOS: DemoScenario[] = [
  {
    id: 'feedback',
    label: 'Low service rating',
    customerName: 'Neha Kapoor (Sample)',
    customerInitials: 'NK',
    customerMessage: 'I would give your service a 2. The replies are too slow.',
    reply: 'Sorry it missed the mark. What should we change?',
    steps: [
      {
        id: 'f1',
        name: 'OpenWA trigger',
        detail: 'Incoming message received on main-session',
        status: 'passed',
        durationMs: 14,
        inputSummary: 'session: "main-session", sender: "Neha Kapoor (Sample)"',
        outputSummary: 'event: "message.received", text_length: 56',
      },
      {
        id: 'f2',
        name: 'Parent Guard review',
        detail: 'Allowed feedback request (business-scoped)',
        status: 'passed',
        durationMs: 42,
        inputSummary: 'blocked_keywords: 0 matched, rate_limit: ok',
        outputSummary: 'guard_decision: "allow", scope: "customer_feedback"',
      },
      {
        id: 'f3',
        name: 'AI condition route',
        detail: 'Low score matched → branch=yes',
        status: 'passed',
        durationMs: 118,
        inputSummary: 'condition: "rating <= 3 OR slow/complaint"',
        outputSummary: 'matched_branch: "yes", confidence: "high"',
      },
      {
        id: 'f4',
        name: 'WhatsApp reply',
        detail: 'Ask what to improve',
        status: 'passed',
        durationMs: 36,
        inputSummary: 'template: "Sorry it missed the mark. What should we change?"',
        outputSummary: 'delivery_status: "sent (test mode)"',
      },
    ],
  },
  {
    id: 'order',
    label: 'Order tracking inquiry',
    customerName: 'Rohan Verma (Sample)',
    customerInitials: 'RV',
    customerMessage: 'Where is my order ORD-1001?',
    reply: 'Order ORD-1001 is packed and leaves the warehouse today.',
    steps: [
      {
        id: 'o1',
        name: 'OpenWA trigger',
        detail: 'Incoming message received on main-session',
        status: 'passed',
        durationMs: 11,
        inputSummary: 'session: "main-session", sender: "Rohan Verma (Sample)"',
        outputSummary: 'event: "message.received", extracted_id: "ORD-1001"',
      },
      {
        id: 'o2',
        name: 'Parent Guard review',
        detail: 'Allowed order inquiry',
        status: 'passed',
        durationMs: 38,
        inputSummary: 'blocked_keywords: 0 matched, scope: "order_status"',
        outputSummary: 'guard_decision: "allow"',
      },
      {
        id: 'o3',
        name: 'AI condition route',
        detail: 'Order status matched → branch=yes',
        status: 'passed',
        durationMs: 95,
        inputSummary: 'regex: /\\bORD-\\d+\\b/i',
        outputSummary: 'matched_branch: "yes" → invoke lookup_order',
      },
      {
        id: 'o4',
        name: 'lookup_order action',
        detail: 'Fetched live status for ORD-1001',
        status: 'passed',
        durationMs: 164,
        inputSummary: 'tool: "lookup_order", args: { order_id: "ORD-1001" }',
        outputSummary: 'status: "Packed · Dispatch today"',
      },
    ],
  },
  {
    id: 'support',
    label: 'Human handoff request',
    customerName: 'Priya Nair (Sample)',
    customerInitials: 'PN',
    customerMessage: 'I need to talk to a human agent about a refund.',
    reply: 'Connecting you to our support team now. A specialist will reply shortly.',
    steps: [
      {
        id: 's1',
        name: 'OpenWA trigger',
        detail: 'Incoming message received on main-session',
        status: 'passed',
        durationMs: 12,
        inputSummary: 'session: "main-session", sender: "Priya Nair (Sample)"',
        outputSummary: 'event: "message.received"',
      },
      {
        id: 's2',
        name: 'Parent Guard review',
        detail: 'Allowed customer support request',
        status: 'passed',
        durationMs: 40,
        inputSummary: 'blocked_keywords: 0 matched, escalation_flag: true',
        outputSummary: 'guard_decision: "allow_with_handoff"',
      },
      {
        id: 's3',
        name: 'AI condition route',
        detail: 'Support/refund matched → branch=no',
        status: 'passed',
        durationMs: 102,
        inputSummary: 'keywords: ["human", "agent", "refund"]',
        outputSummary: 'matched_branch: "no" → route to team',
      },
      {
        id: 's4',
        name: 'handoff action',
        detail: 'Paused bot and notified support team',
        status: 'handoff',
        durationMs: 28,
        inputSummary: 'action: "pause_automation", notify: "support-team"',
        outputSummary: 'bot_paused: true, ticket_queued: true',
      },
    ],
  },
]

function evaluateCustomMessage(rawText: string): DemoScenario {
  const text = rawText.trim()
  const orderMatch = text.match(/\bORD-\d+\b/i)
  if (orderMatch) {
    const orderId = orderMatch[0].toUpperCase()
    return {
      id: `custom-${Date.now()}`,
      label: 'Custom test message',
      customerName: 'You (Test visitor)',
      customerInitials: 'TV',
      customerMessage: text,
      reply: `Order ${orderId} is packed and scheduled for dispatch today (sample response).`,
      steps: [
        {
          id: 'c1',
          name: 'OpenWA trigger',
          detail: 'Custom test message received',
          status: 'passed',
          durationMs: 10,
          inputSummary: `text: "${text}"`,
          outputSummary: `extracted_order_id: "${orderId}"`,
        },
        {
          id: 'c2',
          name: 'Parent Guard review',
          detail: 'Allowed order-status inquiry',
          status: 'passed',
          durationMs: 34,
          inputSummary: 'scope: "order_status", blocked_keywords: 0',
          outputSummary: 'guard_decision: "allow"',
        },
        {
          id: 'c3',
          name: 'AI condition route',
          detail: `Matched ${orderId} → branch=yes`,
          status: 'passed',
          durationMs: 88,
          inputSummary: 'regex: /\\bORD-\\d+\\b/i',
          outputSummary: 'matched_branch: "yes"',
        },
        {
          id: 'c4',
          name: 'lookup_order action',
          detail: `Fetched sample status for ${orderId}`,
          status: 'passed',
          durationMs: 142,
          inputSummary: `tool: "lookup_order", order_id: "${orderId}"`,
          outputSummary: 'status: "Packed · Dispatch today"',
        },
      ],
    }
  }

  if (/(refund|human|agent|person|cancel|complaint|angry|help)/i.test(text)) {
    return {
      id: `custom-${Date.now()}`,
      label: 'Custom test message',
      customerName: 'You (Test visitor)',
      customerInitials: 'TV',
      customerMessage: text,
      reply: 'Routing this conversation to a human team member now. Someone from our team will reply shortly.',
      steps: [
        {
          id: 'c1',
          name: 'OpenWA trigger',
          detail: 'Custom test message received',
          status: 'passed',
          durationMs: 11,
          inputSummary: `text: "${text}"`,
          outputSummary: 'event: "message.received"',
        },
        {
          id: 'c2',
          name: 'Parent Guard review',
          detail: 'Flagged sensitive / support intent',
          status: 'passed',
          durationMs: 39,
          inputSummary: 'handoff_keywords_detected: true',
          outputSummary: 'guard_decision: "route_to_staff"',
        },
        {
          id: 'c3',
          name: 'AI condition route',
          detail: 'Needs specialist → branch=no',
          status: 'passed',
          durationMs: 92,
          inputSummary: 'condition: "routine_automation_safe?"',
          outputSummary: 'matched_branch: "no" → human handoff',
        },
        {
          id: 'c4',
          name: 'handoff action',
          detail: 'Paused automation and alerted operator',
          status: 'handoff',
          durationMs: 25,
          inputSummary: 'action: "pause_automation"',
          outputSummary: 'bot_paused: true, operator_alerted: true',
        },
      ],
    }
  }

  return {
    id: `custom-${Date.now()}`,
    label: 'Custom test message',
    customerName: 'You (Test visitor)',
    customerInitials: 'TV',
    customerMessage: text,
    reply: 'Thanks for reaching out! Reply with an order ID (like ORD-4821) or ask to speak with our team.',
    steps: [
      {
        id: 'c1',
        name: 'OpenWA trigger',
        detail: 'Custom test message received',
        status: 'passed',
        durationMs: 10,
        inputSummary: `text: "${text}"`,
        outputSummary: 'event: "message.received"',
      },
      {
        id: 'c2',
        name: 'Parent Guard review',
        detail: 'Allowed general business inquiry',
        status: 'passed',
        durationMs: 36,
        inputSummary: 'blocked_keywords: 0 matched',
        outputSummary: 'guard_decision: "allow"',
      },
      {
        id: 'c3',
        name: 'AI condition route',
        detail: 'General FAQ / welcome route → branch=yes',
        status: 'passed',
        durationMs: 94,
        inputSummary: 'intent: "general_inquiry"',
        outputSummary: 'matched_branch: "yes"',
      },
      {
        id: 'c4',
        name: 'WhatsApp reply',
        detail: 'Sent guided next-step reply',
        status: 'passed',
        durationMs: 32,
        inputSummary: 'template: "welcome_guidance"',
        outputSummary: 'delivery_status: "sent (test mode)"',
      },
    ],
  }
}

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

/** Interactive Demo Simulator (/demo): custom message testing, clickable trace inspector, replay, and MCP tool runner. */
export function InteractiveDemoSimulator() {
  const [scenarioIdx, setScenarioIdx] = useState(0)
  const [activeScenario, setActiveScenario] = useState<DemoScenario>(SAMPLE_SCENARIOS[0])
  const [customInput, setCustomInput] = useState('')
  const [visibleSteps, setVisibleSteps] = useState(4)
  const [selectedStepIdx, setSelectedStepIdx] = useState<number | null>(2)
  const [showReply, setShowReply] = useState(true)
  const [draftApproved, setDraftApproved] = useState(false)

  const [aiClient, setAiClient] = useState<'ChatGPT' | 'Gemini'>('ChatGPT')
  const [presetIdx, setPresetIdx] = useState(0)
  const [visibleTools, setVisibleTools] = useState(MCP_PRESETS[0].tools.length)
  const [copiedOAuth, setCopiedOAuth] = useState(false)

  const timersRef = useRef<number[]>([])
  const mcpTimersRef = useRef<number[]>([])

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id))
    timersRef.current = []
  }, [])

  const clearMcpTimers = useCallback(() => {
    mcpTimersRef.current.forEach((id) => window.clearTimeout(id))
    mcpTimersRef.current = []
  }, [])

  const runScenarioAnimation = useCallback(
    (scenarioToRun: DemoScenario) => {
      clearTimers()
      setActiveScenario(scenarioToRun)
      setDraftApproved(false)
      setSelectedStepIdx(null)

      if (
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        setVisibleSteps(scenarioToRun.steps.length)
        setShowReply(true)
        setSelectedStepIdx(2)
        return
      }

      setVisibleSteps(1)
      setShowReply(false)
      timersRef.current.push(
        window.setTimeout(() => setVisibleSteps(2), 260),
        window.setTimeout(() => setVisibleSteps(3), 540),
        window.setTimeout(() => {
          setVisibleSteps(4)
          setSelectedStepIdx(3)
        }, 820),
        window.setTimeout(() => setShowReply(true), 1060)
      )
    },
    [clearTimers]
  )

  const selectPresetScenario = (idx: number) => {
    setScenarioIdx(idx)
    runScenarioAnimation(SAMPLE_SCENARIOS[idx])
  }

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!customInput.trim()) return
    setScenarioIdx(-1)
    const customScenario = evaluateCustomMessage(customInput)
    setCustomInput('')
    runScenarioAnimation(customScenario)
  }

  const runMcpPreset = useCallback(
    (idx: number) => {
      clearMcpTimers()
      setPresetIdx(idx)
      const total = MCP_PRESETS[idx].tools.length

      if (
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        setVisibleTools(total)
        return
      }

      setVisibleTools(1)
      for (let i = 2; i <= total; i += 1) {
        mcpTimersRef.current.push(
          window.setTimeout(() => setVisibleTools(i), (i - 1) * 320)
        )
      }
    },
    [clearMcpTimers]
  )

  useEffect(() => {
    return () => {
      clearTimers()
      clearMcpTimers()
    }
  }, [clearTimers, clearMcpTimers])

  const copyOAuthUrl = () => {
    navigator.clipboard?.writeText(MCP_SERVER_URL)
    setCopiedOAuth(true)
    window.setTimeout(() => setCopiedOAuth(false), 1800)
  }

  const preset = MCP_PRESETS[presetIdx]
  const inspectedStep =
    selectedStepIdx !== null && selectedStepIdx < visibleSteps
      ? activeScenario.steps[selectedStepIdx]
      : null

  const messages = [
    {
      id: `${activeScenario.id}-in`,
      sender: 'customer' as const,
      text: activeScenario.customerMessage,
      time: '12:04',
    },
    ...(showReply
      ? [
          {
            id: `${activeScenario.id}-out`,
            sender: 'bot' as const,
            text: activeScenario.reply,
            time: '12:04',
            delivered: true,
          },
        ]
      : []),
  ]

  return (
    <div className="space-y-10">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Demo scenarios">
            {SAMPLE_SCENARIOS.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={scenarioIdx === idx}
                onClick={() => selectPresetScenario(idx)}
                className={cn(
                  'min-h-[40px] whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400',
                  scenarioIdx === idx
                    ? 'bg-emerald-500 text-zinc-950 ring-2 ring-emerald-400/30'
                    : 'border border-white/15 bg-white/[0.04] text-slate-300 hover:bg-white/10'
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => runScenarioAnimation(activeScenario)}
            className="inline-flex min-h-[40px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Replay trace
          </button>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-[0.95fr_1.05fr]">
          <section className="flex flex-col justify-between rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <MessageSquare className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  OpenWA WhatsApp Simulator
                </div>
                <span className="rounded-full bg-emerald-400/15 px-2.5 py-1 text-xs font-medium text-emerald-300">
                  Test mode
                </span>
              </div>

              <div className="mt-4 overflow-hidden rounded-xl border border-white/10">
                <WhatsAppConversation
                  contactName={activeScenario.customerName}
                  contactInitials={activeScenario.customerInitials}
                  statusText="Demo / Test mode"
                  messages={messages}
                  showTyping={!showReply}
                />
              </div>

              {/* Custom WhatsApp message tester */}
              <form onSubmit={handleCustomSubmit} className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  placeholder="Try typing: Where is ORD-4821? or I need a refund"
                  aria-label="Send a custom test WhatsApp message"
                  className="min-w-0 flex-1 rounded-xl border border-white/15 bg-zinc-950 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[40px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  Send test
                </button>
              </form>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300">
                Type any message or click a scenario
              </span>
              <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300">
                No WhatsApp account needed
              </span>
            </div>
          </section>

          <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5" aria-live="polite">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Workflow className="h-4 w-4 text-blue-400" aria-hidden="true" />
                Workflow Trace (click any step to inspect)
              </div>
              <span className="text-xs text-slate-400">
                {visibleSteps} / {activeScenario.steps.length} steps
              </span>
            </div>

            <TraceSequence
              steps={activeScenario.steps}
              visibleCount={visibleSteps}
              selectedIndex={selectedStepIdx}
              onSelectStep={(idx) => setSelectedStepIdx(idx)}
              dark
              className="mt-4"
            />

            {inspectedStep && (
              <div className="mt-3 rounded-xl border border-white/15 bg-zinc-950 p-3.5 font-mono text-[11px] text-slate-200 space-y-1">
                <div className="flex items-center justify-between text-emerald-300">
                  <span>Inspector · {inspectedStep.name}</span>
                  <span>{inspectedStep.durationMs}ms</span>
                </div>
                {inspectedStep.inputSummary && (
                  <p className="text-slate-400">
                    <span className="text-slate-200">in:</span> {inspectedStep.inputSummary}
                  </p>
                )}
                {inspectedStep.outputSummary && (
                  <p className="text-emerald-200">
                    <span className="text-slate-200">out:</span> {inspectedStep.outputSummary}
                  </p>
                )}
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-xs text-emerald-100">
              <div className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {draftApproved
                    ? 'Draft approved in simulator. In your workspace, you decide when to activate.'
                    : 'Parent Guard verified this run. Workflows stay in Draft until you approve.'}
                </span>
              </div>
              <button
                type="button"
                disabled={visibleSteps < activeScenario.steps.length}
                onClick={() => setDraftApproved((prev) => !prev)}
                className={cn(
                  'shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 font-semibold transition',
                  draftApproved
                    ? 'bg-emerald-500 text-zinc-950'
                    : 'bg-white/15 text-white hover:bg-white/25 disabled:opacity-40'
                )}
              >
                {draftApproved ? 'Approved (Demo)' : 'Approve draft'}
              </button>
            </div>
          </section>
        </div>
      </div>

      {/* Interactive ChatGPT & Gemini MCP Builder Demo */}
      <section className="rounded-2xl border border-emerald-400/25 bg-gradient-to-br from-slate-900 to-slate-950 p-6 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-3 py-1 text-xs font-semibold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Connect ChatGPT or Gemini via OAuth MCP
            </span>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
              Build &amp; test OpenWA workflows straight from {aiClient}
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
              Available automatically after free IntraFlow registration. Your {aiClient} email should match your IntraFlow email, or sign in with your IntraFlow login ID &amp; password during OAuth consent.
            </p>
          </div>
          <div className="flex self-start rounded-xl border border-white/15 bg-zinc-950 p-1">
            {(['ChatGPT', 'Gemini'] as const).map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setAiClient(name)}
                className={cn(
                  'inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition',
                  aiClient === name ? 'bg-emerald-500 text-zinc-950' : 'text-slate-300 hover:text-white'
                )}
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

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {MCP_PRESETS.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => runMcpPreset(idx)}
                className={cn(
                  'min-h-[38px] whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition',
                  presetIdx === idx
                    ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                    : 'border border-white/15 bg-white/[0.04] text-slate-300 hover:bg-white/10'
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => runMcpPreset(presetIdx)}
            className="inline-flex min-h-[38px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            Run in {aiClient}
          </button>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div className="space-y-3 rounded-xl border border-white/10 bg-zinc-950/80 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Prompt sent in {aiClient}</span>
              <span className="font-mono text-emerald-300">
                {visibleTools}/{preset.tools.length} tools executed
              </span>
            </div>
            <p className="rounded-lg border border-white/10 bg-white/[0.03] p-3 text-sm text-white">
              &ldquo;{preset.prompt}&rdquo;
            </p>
            <div className="space-y-2 pt-1">
              <p className="text-xs font-semibold text-emerald-300">IntraFlow MCP Tool Execution:</p>
              {preset.tools.map((t, idx) => {
                const visible = idx < visibleTools
                return (
                  <div
                    key={t}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-lg px-3 py-2 font-mono text-xs transition-opacity duration-200',
                      visible ? 'bg-slate-900 text-slate-200 opacity-100' : 'bg-slate-900/40 text-slate-500 opacity-35'
                    )}
                  >
                    <span className="min-w-0 flex-1">{t}</span>
                    {visible && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />}
                  </div>
                )
              })}
            </div>
          </div>

          <div className="flex flex-col justify-between space-y-4 rounded-xl border border-white/10 bg-zinc-950/80 p-5">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <PlugZap className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                Your {aiClient} OAuth MCP Link (After Registration)
              </div>
              <div className="flex gap-2">
                <input
                  id="demo-mcp-oauth-url"
                  name="demo-mcp-oauth-url"
                  aria-label="IntraFlow OAuth MCP URL"
                  readOnly
                  value={MCP_SERVER_URL}
                  className="min-w-0 flex-1 rounded-lg border border-white/15 bg-slate-900 px-3 py-2 font-mono text-xs text-emerald-300"
                />
                <button
                  type="button"
                  onClick={copyOAuthUrl}
                  className="inline-flex min-h-[38px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20"
                >
                  {copiedOAuth ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedOAuth ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="flex items-start gap-2 rounded-lg border border-emerald-400/20 bg-emerald-400/10 p-3 text-xs text-emerald-100">
                <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Registration required: OAuth 2.1 PKCE S256 requires a registered IntraFlow account. Matching email or IntraFlow login ID + password completes authorization.
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/signup?plan=starter"
                className="inline-flex min-h-[42px] whitespace-nowrap items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
              >
                Register to Connect {aiClient}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/dashboard/settings"
                className="inline-flex min-h-[42px] whitespace-nowrap items-center gap-2 rounded-lg border border-white/20 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
              >
                Open Workspace Settings
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl bg-white p-6 text-slate-900 sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
              <Bot className="h-4 w-4" aria-hidden="true" />
              Your turn
            </div>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight">
              Create a workspace, connect ChatGPT or Gemini, and run the first OpenWA workflow.
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Onboarding adds safe OpenWA draft workflows. You stay in control of when they go live.
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
            <Link
              href="/tutorial"
              className="inline-flex min-h-[44px] whitespace-nowrap items-center justify-center rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50"
            >
              Read tutorial
            </Link>
            <Link
              href="/signup?plan=starter"
              className="inline-flex min-h-[44px] whitespace-nowrap items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Start free
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
