'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2, Play, RotateCcw, ShieldCheck, Workflow } from 'lucide-react'
import { ProductWindow } from './ProductWindow'
import { WhatsAppConversation, type ChatBubbleItem } from './WhatsAppConversation'
import { cn } from '@/lib/cn'

type Stage = 0 | 1 | 2 | 3 | 4

interface HeroScenario {
  id: string
  label: string
  contactName: string
  contactInitials: string
  customerMsg: ChatBubbleItem
  botMsg: ChatBubbleItem
  trace: Array<{ label: string; detail: string; ms: string; rule: string }>
}

const HERO_SCENARIOS: HeroScenario[] = [
  {
    id: 'order',
    label: 'Order tracking',
    contactName: 'Aarav Mehta (Sample)',
    contactInitials: 'AM',
    customerMsg: {
      id: 'hero-order-c',
      sender: 'customer',
      text: 'Hi, where is my order ORD-4821? Need it before Friday.',
      time: '11:42',
    },
    botMsg: {
      id: 'hero-order-b',
      sender: 'bot',
      text: 'Order ORD-4821 is packed and scheduled for dispatch today. Tracking: intraflow.in/t/4821',
      time: '11:42',
      delivered: true,
    },
    trace: [
      { label: 'OpenWA trigger', detail: 'main-session · incoming text', ms: '12ms', rule: 'event: message.received' },
      { label: 'Business guard', detail: 'Allowed order-status inquiry', ms: '48ms', rule: 'guard: scope_ok · 0 blocked terms' },
      { label: 'Branch: Yes', detail: 'Matched ORD-\\d+ → lookup_order', ms: '140ms', rule: 'tool: lookup_order("ORD-4821")' },
    ],
  },
  {
    id: 'handoff',
    label: 'Human handoff',
    contactName: 'Priya Nair (Sample)',
    contactInitials: 'PN',
    customerMsg: {
      id: 'hero-handoff-c',
      sender: 'customer',
      text: 'I need to speak with someone about a GST invoice refund.',
      time: '11:44',
    },
    botMsg: {
      id: 'hero-handoff-b',
      sender: 'bot',
      text: 'Connecting you to our billing team now. A specialist will reply shortly.',
      time: '11:44',
      delivered: true,
    },
    trace: [
      { label: 'OpenWA trigger', detail: 'main-session · incoming text', ms: '11ms', rule: 'event: message.received' },
      { label: 'Business guard', detail: 'Flagged refund / billing topic', ms: '36ms', rule: 'guard: route_to_staff' },
      { label: 'Branch: Handoff', detail: 'Paused bot → notified support team', ms: '28ms', rule: 'action: pause_bot & notify' },
    ],
  },
  {
    id: 'dental',
    label: 'Clinic booking',
    contactName: 'Meera (Sample)',
    contactInitials: 'MP',
    customerMsg: {
      id: 'hero-dental-c',
      sender: 'customer',
      text: 'Can I book a dental cleaning for tomorrow afternoon?',
      time: '09:05',
    },
    botMsg: {
      id: 'hero-dental-b',
      sender: 'bot',
      text: 'We have 2:15 PM or 3:30 PM open on the clinic calendar. Which works best?',
      time: '09:06',
      delivered: true,
    },
    trace: [
      { label: 'OpenWA trigger', detail: 'clinic-session · incoming text', ms: '13ms', rule: 'event: message.received' },
      { label: 'Business guard', detail: 'Routine booking · non-clinical', ms: '41ms', rule: 'guard: non_clinical_booking' },
      { label: 'Branch: Slots', detail: 'Fetched real clinic availability', ms: '112ms', rule: 'calendar: 2 slots returned' },
    ],
  },
]

/** Scene 1 Hero presentation: interactive scenario switcher + clickable trace steps + live walkthrough. */
export function HeroWalkthrough() {
  const [scenarioIdx, setScenarioIdx] = useState(0)
  const [stage, setStage] = useState<Stage>(4)
  const [selectedTraceIdx, setSelectedTraceIdx] = useState<number>(2)
  const timersRef = useRef<number[]>([])

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id))
    timersRef.current = []
  }, [])

  const runSequence = useCallback(() => {
    clearTimers()
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setStage(4)
      setSelectedTraceIdx(2)
      return
    }

    setStage(0)
    setSelectedTraceIdx(2)
    timersRef.current.push(
      window.setTimeout(() => setStage(1), 160),
      window.setTimeout(() => setStage(2), 680),
      window.setTimeout(() => setStage(3), 1240),
      window.setTimeout(() => setStage(4), 1820)
    )
  }, [clearTimers])

  useEffect(() => {
    runSequence()
    return clearTimers
  }, [runSequence, clearTimers, scenarioIdx])

  const scenario = HERO_SCENARIOS[scenarioIdx]
  const messages: ChatBubbleItem[] = []
  if (stage >= 1) messages.push(scenario.customerMsg)
  if (stage >= 4) messages.push(scenario.botMsg)

  const statusBadge =
    stage === 0
      ? 'Waiting for message'
      : stage === 1
        ? 'Message received'
        : stage === 2
          ? 'Evaluating workflow...'
          : stage === 3
            ? 'Composing reply...'
            : 'Trace verified · 200ms'

  const inspectedRule = scenario.trace[selectedTraceIdx]?.rule

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {HERO_SCENARIOS.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setScenarioIdx(idx)}
            className={cn(
              'min-h-[34px] whitespace-nowrap rounded-full px-3.5 text-xs font-semibold transition-all',
              scenarioIdx === idx
                ? 'bg-emerald-500 text-zinc-950 shadow-sm'
                : 'border border-white/15 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <ProductWindow title="intraflow.in · live-walkthrough" badge={statusBadge} dark>
        <div className="grid divide-y divide-white/10 md:grid-cols-12 md:divide-x md:divide-y-0">
          <div className="min-w-0 md:col-span-6">
            <WhatsAppConversation
              contactName={scenario.contactName}
              contactInitials={scenario.contactInitials}
              statusText="OpenWA · Linked Device"
              messages={messages}
              showTyping={stage === 3}
              className="h-full"
            />
          </div>

          <div className="flex min-w-0 flex-col justify-between bg-zinc-950/80 p-4 md:col-span-6">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  <Workflow className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  Workflow evaluation
                </span>
                <span className="rounded border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
                  Draft → Tested
                </span>
              </div>

              <ol className="mt-3 space-y-2">
                {scenario.trace.map((item, idx) => {
                  const active = stage >= idx + 2
                  const selected = selectedTraceIdx === idx
                  return (
                    <li key={item.label}>
                      <button
                        type="button"
                        onClick={() => setSelectedTraceIdx(idx)}
                        className={cn(
                          'flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-all duration-200',
                          active
                            ? selected
                              ? 'border-emerald-400 bg-emerald-500/20 text-white'
                              : 'border-emerald-500/35 bg-emerald-500/10 text-white hover:border-emerald-400/60'
                            : 'border-white/10 bg-white/[0.03] text-slate-500'
                        )}
                      >
                        <div className="min-w-0">
                          <p className="font-semibold">{item.label}</p>
                          <p className="truncate text-[11px] text-slate-400">{item.detail}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {active && (
                            <span className="font-mono text-[10px] text-emerald-300">{item.ms}</span>
                          )}
                          <CheckCircle2
                            className={cn(
                              'h-4 w-4 transition-colors',
                              active ? 'text-emerald-400' : 'text-slate-600'
                            )}
                            aria-hidden="true"
                          />
                        </div>
                      </button>
                    </li>
                  )
                })}
              </ol>

              {stage >= 4 && inspectedRule && (
                <p className="mt-2.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 font-mono text-[11px] text-emerald-300">
                  {inspectedRule}
                </p>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                User approves before activation
              </span>
              <button
                type="button"
                onClick={runSequence}
                className="inline-flex min-h-[34px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
              >
                {stage < 4 ? (
                  <>
                    <Play className="h-3 w-3" aria-hidden="true" /> Playing
                  </>
                ) : (
                  <>
                    <RotateCcw className="h-3 w-3" aria-hidden="true" /> Play walkthrough
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </ProductWindow>
    </div>
  )
}
