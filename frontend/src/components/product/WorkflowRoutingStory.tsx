'use client'

import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { GitBranch, MessageSquare, PlugZap, ShieldCheck, UserCheck, Workflow } from 'lucide-react'
import { cn } from '@/lib/cn'

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger)
}

interface BuilderStep {
  id: string
  badge: string
  title: string
  description: string
  nodeLabel: string
  nodeDetail: string
  icon: typeof MessageSquare
}

const BUILDER_STEPS: BuilderStep[] = [
  {
    id: 'trigger',
    badge: '01 · Trigger',
    title: 'An incoming WhatsApp message enters the workflow',
    description:
      'IntraFlow receives the message from your paired OpenWA Linked Device session and binds it to the isolated tenant workspace.',
    nodeLabel: 'OpenWA Trigger',
    nodeDetail: 'On message · main-session',
    icon: MessageSquare,
  },
  {
    id: 'guard',
    badge: '02 · Guardrails',
    title: 'Business context and blocked keywords are checked first',
    description:
      'Before any reply or tool runs, the Parent Guard checks workspace scope, blocked keywords, and rate limits.',
    nodeLabel: 'Business Guardrail',
    nodeDetail: 'Scope verified · no blocked terms',
    icon: ShieldCheck,
  },
  {
    id: 'router',
    badge: '03 · Decision',
    title: 'Yes and No branches route by intent or regex',
    description:
      'Describe routing conditions in plain English or exact patterns. The selected branch highlights; the fallback path stays visible.',
    nodeLabel: 'Condition Router',
    nodeDetail: 'Order inquiry? → YES branch',
    icon: GitBranch,
  },
  {
    id: 'mcp',
    badge: '04 · MCP / Action',
    title: 'Call an MCP tool or external API when needed',
    description:
      'Fetch live order status or create a draft record using short-lived, tenant-scoped tokens.',
    nodeLabel: 'MCP Tool: lookup_order',
    nodeDetail: 'Returned ORD-4821 · Packed',
    icon: PlugZap,
  },
  {
    id: 'handoff',
    badge: '05 · Human Handoff',
    title: 'Escalate edge cases to a person cleanly',
    description:
      'If a customer asks for a refund or a human specialist, the No/Handoff branch pauses automation and alerts your team.',
    nodeLabel: 'Human Handoff Ready',
    nodeDetail: 'Bot paused · operator notified',
    icon: UserCheck,
  },
]

/** Scene 5: Desktop sticky workflow stage (GSAP ScrollTrigger) + Mobile compact vertical sequence. */
export function WorkflowRoutingStory() {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)

  useEffect(() => {
    const root = containerRef.current
    if (!root) return

    const mm = gsap.matchMedia()
    mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
      const triggers = BUILDER_STEPS.map((step, index) => {
        const el = root.querySelector(`[data-story-step="${step.id}"]`)
        if (!el) return null
        return ScrollTrigger.create({
          trigger: el,
          start: 'top 60%',
          end: 'bottom 40%',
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

  return (
    <div ref={containerRef}>
      {/* Mobile & Tablet (< 1024px): Compact vertical sequence */}
      <div className="space-y-4 lg:hidden">
        {BUILDER_STEPS.map((step) => {
          const Icon = step.icon
          return (
            <article
              key={step.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  {step.badge}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                  <Icon className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                  {step.nodeLabel}
                </span>
              </div>
              <h3 className="mt-2 text-lg font-semibold text-slate-950">{step.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{step.description}</p>
            </article>
          )
        })}
      </div>

      {/* Desktop (>= 1024px): Editorial narrative + Sticky visual workflow stage */}
      <div className="hidden lg:grid lg:grid-cols-12 lg:gap-12">
        <div className="col-span-5 space-y-8">
          {BUILDER_STEPS.map((step, index) => {
            const isActive = activeIndex === index
            return (
              <button
                key={step.id}
                type="button"
                data-story-step={step.id}
                onClick={() => setActiveIndex(index)}
                className={cn(
                  'w-full rounded-2xl border p-6 text-left transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600',
                  isActive
                    ? 'border-emerald-500 bg-white shadow-md ring-2 ring-emerald-500/15'
                    : 'border-slate-200/80 bg-white/70 text-slate-600 hover:bg-white'
                )}
              >
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  {step.badge}
                </span>
                <h3 className="mt-2 text-xl font-semibold text-slate-950">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{step.description}</p>
              </button>
            )
          })}
        </div>

        <div className="col-span-7">
          <div className="sticky top-24 rounded-2xl border border-slate-800 bg-zinc-950 p-6 text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Workflow className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                Visual Workflow Stage
              </div>
              <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                Step {activeIndex + 1} of {BUILDER_STEPS.length}
              </span>
            </div>

            <div className="mt-5 space-y-3">
              {BUILDER_STEPS.map((step, index) => {
                const Icon = step.icon
                const reached = index <= activeIndex
                const current = index === activeIndex
                return (
                  <div key={step.id} className="relative">
                    <div
                      className={cn(
                        'flex items-center justify-between gap-4 rounded-xl border px-4 py-3.5 transition-all duration-300',
                        current
                          ? 'border-emerald-400 bg-emerald-500/15 shadow-sm'
                          : reached
                            ? 'border-white/15 bg-white/[0.06]'
                            : 'border-white/5 bg-white/[0.02] opacity-50'
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={cn(
                            'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                            current
                              ? 'bg-emerald-500 text-zinc-950'
                              : reached
                                ? 'bg-white/15 text-emerald-300'
                                : 'bg-white/5 text-slate-500'
                          )}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-white">{step.nodeLabel}</p>
                          <p className="text-xs text-slate-300">{step.nodeDetail}</p>
                        </div>
                      </div>
                      <span
                        className={cn(
                          'shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                          current
                            ? 'bg-emerald-500 text-zinc-950'
                            : reached
                              ? 'bg-white/10 text-emerald-300'
                              : 'bg-white/5 text-slate-500'
                        )}
                      >
                        {current ? 'Active' : reached ? 'Evaluated' : 'Pending'}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
