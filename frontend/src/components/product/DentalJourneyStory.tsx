'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import {
  CalendarCheck,
  Clock,
  GitBranch,
  HeartHandshake,
  MessageSquare,
  RotateCcw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react'
import { ProductWindow } from './ProductWindow'
import { WhatsAppConversation, type ChatBubbleItem } from './WhatsAppConversation'
import { WorkflowPath } from '@/components/motion/WorkflowPath'
import { cn } from '@/lib/cn'

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger)
}

interface JourneyStage {
  id: string
  stepNumber: string
  timestamp: string
  statusBadge: 'Received' | 'Waiting for confirmation' | 'Confirmed' | 'Handed to staff' | 'Completed'
  title: string
  summary: string
  workflowNode: string
  workflowDetail: string
  branchSelected: 'booking' | 'staff' | null
  messages: ChatBubbleItem[]
}

const JOURNEY_STAGES: JourneyStage[] = [
  {
    id: 'incoming',
    stepNumber: '01',
    timestamp: 'Day 1 · 9:05 AM',
    statusBadge: 'Received',
    title: 'The incoming message',
    summary: 'A patient sends a WhatsApp message asking for a dental cleaning. IntraFlow receives it on the clinic’s paired session.',
    workflowNode: 'OpenWA Trigger',
    workflowDetail: 'Incoming patient message · “Can I book a dental cleaning?”',
    branchSelected: null,
    messages: [
      {
        id: 'd1',
        sender: 'customer',
        text: 'Hi, can I book a dental cleaning?',
        time: '09:05',
      },
    ],
  },
  {
    id: 'wakeup',
    stepNumber: '02',
    timestamp: 'Day 1 · 9:06 AM',
    statusBadge: 'Waiting for confirmation',
    title: 'The workflow wakes up',
    summary: 'The trigger node lights up, checks clinic hours and intent, and asks whether morning or afternoon suits the patient.',
    workflowNode: 'Intent & Clinic Hours Check',
    workflowDetail: 'Matched routine cleaning inquiry · asking preferred time window',
    branchSelected: null,
    messages: [
      {
        id: 'd1',
        sender: 'customer',
        text: 'Hi, can I book a dental cleaning?',
        time: '09:05',
      },
      {
        id: 'd2',
        sender: 'bot',
        text: 'Certainly. Would morning or afternoon suit you?',
        time: '09:06',
        delivered: true,
      },
    ],
  },
  {
    id: 'decision',
    stepNumber: '03',
    timestamp: 'Day 1 · 9:08 AM',
    statusBadge: 'Waiting for confirmation',
    title: 'The decision: routine booking vs. staff hand-off',
    summary: '“Routine appointment?” splits into two paths. The booking path highlights to fetch real clinic slots; clinical or urgent requests always route to reception.',
    workflowNode: 'Condition: Routine appointment?',
    workflowDetail: 'Yes → Offer real clinic slots · No / Urgent → Assign to reception',
    branchSelected: 'booking',
    messages: [
      {
        id: 'd2',
        sender: 'bot',
        text: 'Certainly. Would morning or afternoon suit you?',
        time: '09:06',
        delivered: true,
      },
      {
        id: 'd3',
        sender: 'customer',
        text: 'Tomorrow afternoon.',
        time: '09:08',
      },
      {
        id: 'd4',
        sender: 'bot',
        text: 'We have 2:15 PM or 3:30 PM available tomorrow from the clinic calendar. Which works best?',
        time: '09:08',
        delivered: true,
      },
    ],
  },
  {
    id: 'booking',
    stepNumber: '04',
    timestamp: 'Day 1 · 9:10–9:11 AM',
    statusBadge: 'Confirmed',
    title: 'The booking is confirmed only after the calendar step succeeds',
    summary: 'The patient picks 3:30 PM. IntraFlow submits the booking request to the clinic’s calendar/staff process and sends confirmation only once confirmed.',
    workflowNode: 'Calendar Booking Action',
    workflowDetail: 'Slot 3:30 PM confirmed by clinic schedule → confirmation sent',
    branchSelected: 'booking',
    messages: [
      {
        id: 'd5',
        sender: 'customer',
        text: '3:30 PM works.',
        time: '09:10',
      },
      {
        id: 'd6',
        sender: 'bot',
        text: 'Your dental cleaning is confirmed for tomorrow at 3:30 PM. Reply anytime if you need to reschedule or speak with reception.',
        time: '09:11',
        delivered: true,
      },
    ],
  },
  {
    id: 'reminder',
    stepNumber: '05',
    timestamp: 'Day 2 · Before visit',
    statusBadge: 'Confirmed',
    title: 'The reminder',
    summary: 'A configured reminder arrives before the visit, with a direct path to reschedule or reach reception.',
    workflowNode: 'Scheduled Visit Reminder',
    workflowDetail: 'Sent ahead of 3:30 PM slot · reschedule / staff options active',
    branchSelected: null,
    messages: [
      {
        id: 'd7',
        sender: 'bot',
        text: 'Reminder: Your dental cleaning at BrightSmile Clinic (Sample) is today at 3:30 PM. Reply RESCHEDULE or STAFF if you need help.',
        time: '09:00',
        delivered: true,
      },
    ],
  },
  {
    id: 'human',
    stepNumber: '06',
    timestamp: 'Day 2 · At clinic',
    statusBadge: 'Handed to staff',
    title: 'The human moment',
    summary: 'The patient checks in at reception. Clinic staff handle the visit and mark the appointment completed—IntraFlow never handles clinical care.',
    workflowNode: 'Staff Handoff & Check-in',
    workflowDetail: 'Automation paused during clinical visit · staff updates status',
    branchSelected: 'staff',
    messages: [
      {
        id: 'd7',
        sender: 'bot',
        text: 'Reminder: Your dental cleaning at BrightSmile Clinic (Sample) is today at 3:30 PM.',
        time: '09:00',
        delivered: true,
      },
      {
        id: 'd8',
        sender: 'customer',
        text: 'I have arrived at reception.',
        time: '15:22',
      },
    ],
  },
  {
    id: 'followup',
    stepNumber: '07',
    timestamp: 'After visit · Next day · 6 months',
    statusBadge: 'Completed',
    title: 'Approved care notes, feedback & consent-based check-up',
    summary: 'After staff mark the visit complete, IntraFlow sends clinic-approved care instructions, asks optional feedback (routing sensitive replies to staff), and schedules a 6-month reminder only if policy and consent allow.',
    workflowNode: 'Post-Visit Follow-up',
    workflowDetail: 'Clinic-approved care text · clinical questions → staff · consent-checked',
    branchSelected: null,
    messages: [
      {
        id: 'd9',
        sender: 'bot',
        text: 'Thanks for visiting today. Here are your clinic-approved post-cleaning care notes. If you have any clinical question or discomfort, reply and our team will assist.',
        time: '17:00',
        delivered: true,
      },
      {
        id: 'd10',
        sender: 'bot',
        text: 'How was your visit yesterday? Your optional feedback helps our reception team.',
        time: '10:00 (+1d)',
        delivered: true,
      },
    ],
  },
]

const STATUS_STYLE_MAP: Record<JourneyStage['statusBadge'], string> = {
  Received: 'bg-slate-100 text-slate-700 border-slate-200',
  'Waiting for confirmation': 'bg-amber-50 text-amber-800 border-amber-200',
  Confirmed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Handed to staff': 'bg-blue-50 text-blue-800 border-blue-200',
  Completed: 'bg-emerald-600 text-white border-emerald-600',
}

/** Scroll-led and replayable Dental Clinic WhatsApp Journey. */
export function DentalJourneyStory() {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const [isReplaying, setIsReplaying] = useState(false)
  const replayTimerRef = useRef<number | null>(null)

  const stopReplay = useCallback(() => {
    if (replayTimerRef.current !== null) {
      window.clearInterval(replayTimerRef.current)
      replayTimerRef.current = null
    }
    setIsReplaying(false)
  }, [])

  const startReplay = useCallback(() => {
    stopReplay()
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setActiveIndex(JOURNEY_STAGES.length - 1)
      return
    }

    setActiveIndex(0)
    setIsReplaying(true)
    let step = 0
    replayTimerRef.current = window.setInterval(() => {
      step += 1
      if (step >= JOURNEY_STAGES.length) {
        stopReplay()
        return
      }
      setActiveIndex(step)
    }, 1500)
  }, [stopReplay])

  useEffect(() => {
    return stopReplay
  }, [stopReplay])

  useEffect(() => {
    const root = containerRef.current
    if (!root) return

    const mm = gsap.matchMedia()
    mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
      const triggers = JOURNEY_STAGES.map((stage, index) => {
        const el = root.querySelector(`[data-dental-step="${stage.id}"]`)
        if (!el) return null
        return ScrollTrigger.create({
          trigger: el,
          start: 'top 55%',
          end: 'bottom 45%',
          onEnter: () => setActiveIndex(index),
          onEnterBack: () => setActiveIndex(index),
        })
      })

      return () => {
        triggers.forEach((t) => t?.kill())
      }
    })

    return () => mm.revert()
  }, [])

  const currentStage = JOURNEY_STAGES[activeIndex]

  // Build cumulative full vertical WhatsApp conversation up to the active stage
  const cumulativeMessages: ChatBubbleItem[] = []
  const seenIds = new Set<string>()
  for (let i = 0; i <= activeIndex; i += 1) {
    for (const msg of JOURNEY_STAGES[i].messages) {
      if (!seenIds.has(msg.id)) {
        seenIds.add(msg.id)
        cumulativeMessages.push(msg)
      }
    }
  }

  return (
    <div ref={containerRef} className="space-y-10">
      {/* Mobile (< 1024px): Compact vertical scenes */}
      <div className="space-y-5 lg:hidden">
        {JOURNEY_STAGES.map((stage) => (
          <article
            key={stage.id}
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
          >
            <div className="border-b border-slate-100 bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold text-emerald-700">
                STEP {stage.stepNumber} · {stage.timestamp}
              </span>
              <span
                className={cn(
                  'rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                  STATUS_STYLE_MAP[stage.statusBadge]
                )}
              >
                {stage.statusBadge}
              </span>
            </div>
            <div className="p-4 space-y-3">
              <h3 className="text-lg font-semibold text-slate-950">{stage.title}</h3>
              <p className="text-sm leading-relaxed text-slate-600">{stage.summary}</p>
              <div className="overflow-hidden rounded-xl border border-slate-200">
                <WhatsAppConversation
                  contactName="Meera (Sample Patient)"
                  contactInitials="MP"
                  statusText={stage.timestamp}
                  messages={stage.messages}
                />
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                <p className="font-semibold text-slate-900">{stage.workflowNode}</p>
                <p className="mt-0.5 text-slate-600">{stage.workflowDetail}</p>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Desktop (>= 1024px): Scroll-linked narrative + Sticky WhatsApp & Workflow stage */}
      <div className="hidden lg:grid lg:grid-cols-12 lg:gap-10">
        <div className="min-w-0 space-y-5 lg:col-span-5">
          {JOURNEY_STAGES.map((stage, idx) => {
            const isActive = activeIndex === idx
            return (
              <button
                key={stage.id}
                type="button"
                data-dental-step={stage.id}
                onClick={() => {
                  stopReplay()
                  setActiveIndex(idx)
                }}
                className={cn(
                  'w-full rounded-2xl border p-5 text-left transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600',
                  isActive
                    ? stage.branchSelected === 'staff'
                      ? 'border-blue-500 bg-white shadow-md ring-2 ring-blue-500/15'
                      : 'border-emerald-500 bg-white shadow-md ring-2 ring-emerald-500/15'
                    : 'border-slate-200/80 bg-white/70 hover:bg-white'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-emerald-700">
                    {stage.stepNumber} · {stage.timestamp}
                  </span>
                  <span
                    className={cn(
                      'rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                      STATUS_STYLE_MAP[stage.statusBadge]
                    )}
                  >
                    {stage.statusBadge}
                  </span>
                </div>
                <h3 className="mt-2 text-lg font-semibold text-slate-950">{stage.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{stage.summary}</p>
              </button>
            )
          })}
        </div>

        <div className="min-w-0 lg:col-span-7">
          <div className="sticky top-24 space-y-4">
            <ProductWindow
              title={`dental-clinic-journey · ${currentStage.timestamp}`}
              badge={currentStage.statusBadge}
              badgeTone={
                currentStage.statusBadge === 'Handed to staff'
                  ? 'blue'
                  : currentStage.statusBadge === 'Waiting for confirmation'
                    ? 'amber'
                    : currentStage.statusBadge === 'Received'
                      ? 'slate'
                      : 'emerald'
              }
            >
              <div className="flex flex-col divide-y divide-slate-200">
                <div className="min-w-0">
                  <WhatsAppConversation
                    contactName="Meera (Sample Patient)"
                    contactInitials="MP"
                    statusText={`BrightSmile Dental · ${currentStage.timestamp}`}
                    messages={cumulativeMessages}
                    scrollAreaClassName="max-h-[420px] overflow-y-auto"
                  />
                </div>

                <div className="flex min-w-0 flex-col justify-between bg-slate-50 p-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600">
                        <GitBranch className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        Active Workflow Node
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {activeIndex + 1} / {JOURNEY_STAGES.length}
                      </span>
                    </div>

                    <div className="rounded-xl border border-emerald-300 bg-white p-3.5 shadow-xs">
                      <p className="text-sm font-semibold text-slate-950">
                        {currentStage.workflowNode}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">{currentStage.workflowDetail}</p>
                    </div>

                    {/* SVG Branch visual */}
                    <div className="rounded-xl border border-slate-200 bg-white p-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Routine appointment?
                      </p>
                      <div className="mt-2 grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <WorkflowPath
                            d="M 110 0 C 110 22, 110 28, 110 48"
                            active={currentStage.branchSelected !== 'staff'}
                            viewBox="0 0 220 48"
                            className="h-10 w-full"
                            strokeColor="#059669"
                          />
                          <div
                            className={cn(
                              'rounded-lg border p-2',
                              currentStage.branchSelected !== 'staff'
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                : 'border-slate-200 text-slate-400'
                            )}
                          >
                            Yes · Offer slots
                          </div>
                        </div>
                        <div>
                          <WorkflowPath
                            d="M 110 0 C 110 22, 110 28, 110 48"
                            active={currentStage.branchSelected === 'staff'}
                            viewBox="0 0 220 48"
                            className="h-10 w-full"
                            strokeColor="#2563eb"
                          />
                          <div
                            className={cn(
                              'rounded-lg border p-2',
                              currentStage.branchSelected === 'staff'
                                ? 'border-blue-300 bg-blue-50 text-blue-900'
                                : 'border-slate-200 text-slate-500'
                            )}
                          >
                            Needs staff
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3">
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                      <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                      Staff handles clinical care
                    </span>
                    <button
                      type="button"
                      onClick={startReplay}
                      className="inline-flex min-h-[34px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      {isReplaying ? 'Replaying…' : 'Replay journey'}
                    </button>
                  </div>
                </div>
              </div>
            </ProductWindow>
          </div>
        </div>
      </div>

      {/* Step 8: Outcome summary strip */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
          08 · The outcome
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-5">
          {[
            { icon: MessageSquare, label: 'Message', sub: 'Cleaning inquiry received' },
            { icon: CalendarCheck, label: 'Booking', sub: 'Real clinic slot confirmed' },
            { icon: Clock, label: 'Reminder', sub: 'Sent before visit' },
            { icon: UserCheck, label: 'Visit', sub: 'Staff marks completed' },
            { icon: HeartHandshake, label: 'Follow-up', sub: 'Approved care & consent' },
          ].map((item) => {
            const Icon = item.icon
            return (
              <div key={item.label} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <Icon className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <p className="mt-2 text-sm font-semibold text-slate-950">{item.label}</p>
                <p className="mt-0.5 text-xs text-slate-600">{item.sub}</p>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
