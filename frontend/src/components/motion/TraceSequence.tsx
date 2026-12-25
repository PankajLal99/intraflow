'use client'

import { motion } from 'motion/react'
import { CheckCircle2, ChevronRight, ShieldAlert } from 'lucide-react'
import { cn } from '@/lib/cn'

export interface TraceStepItem {
  id: string
  name: string
  detail: string
  status?: 'passed' | 'handoff' | 'active'
  durationMs?: number
  inputSummary?: string
  outputSummary?: string
}

interface TraceSequenceProps {
  steps: TraceStepItem[]
  visibleCount?: number
  selectedIndex?: number | null
  onSelectStep?: (index: number) => void
  dark?: boolean
  className?: string
}

/** Sequential execution trace reveal with optional click-to-inspect step details. */
export function TraceSequence({
  steps,
  visibleCount,
  selectedIndex = null,
  onSelectStep,
  dark = false,
  className,
}: TraceSequenceProps) {
  const limit = visibleCount ?? steps.length

  return (
    <ol className={cn('space-y-2.5', className)} aria-label="Execution trace">
      {steps.map((step, index) => {
        const revealed = index < limit
        const isHandoff = step.status === 'handoff'
        const isSelected = selectedIndex === index
        const interactive = Boolean(onSelectStep && revealed)

        const content = (
          <>
            <span
              className={cn(
                'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                revealed
                  ? isHandoff
                    ? 'bg-amber-500/20 text-amber-500'
                    : 'bg-emerald-500/15 text-emerald-500'
                  : dark
                    ? 'bg-white/5 text-slate-500'
                    : 'bg-slate-200/70 text-slate-400'
              )}
            >
              {index + 1}
            </span>
            <div className="min-w-0 flex-1 text-left">
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium leading-snug">{step.name}</p>
                {typeof step.durationMs === 'number' && revealed && (
                  <span className={cn('font-mono text-[11px]', dark ? 'text-slate-400' : 'text-slate-500')}>
                    {step.durationMs}ms
                  </span>
                )}
              </div>
              <p className={cn('mt-0.5 text-xs', dark ? 'text-slate-400' : 'text-slate-600')}>
                {step.detail}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {revealed &&
                (isHandoff ? (
                  <ShieldAlert className="mt-0.5 h-4 w-4 text-amber-500" aria-label="Human handoff" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-500" aria-label="Step passed" />
                ))}
              {interactive && (
                <ChevronRight
                  className={cn(
                    'h-4 w-4 transition-transform',
                    dark ? 'text-slate-400' : 'text-slate-500',
                    isSelected && 'rotate-90 text-emerald-500'
                  )}
                  aria-hidden="true"
                />
              )}
            </div>
          </>
        )

        return (
          <motion.li
            key={step.id}
            initial={false}
            animate={{
              opacity: revealed ? 1 : 0.28,
              y: revealed ? 0 : 6,
            }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          >
            {interactive ? (
              <button
                type="button"
                onClick={() => onSelectStep?.(index)}
                aria-pressed={isSelected}
                className={cn(
                  'flex w-full items-start gap-3 rounded-xl border p-3 text-sm transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500',
                  dark
                    ? isSelected
                      ? 'border-emerald-400 bg-emerald-500/10 text-white'
                      : 'border-white/15 bg-slate-900/90 text-white hover:border-white/30'
                    : isSelected
                      ? 'border-emerald-500 bg-emerald-50/70 text-slate-950'
                      : 'border-slate-200 bg-white text-slate-900 shadow-sm hover:border-slate-300'
                )}
              >
                {content}
              </button>
            ) : (
              <div
                className={cn(
                  'flex items-start gap-3 rounded-xl border p-3 text-sm transition-colors',
                  dark
                    ? revealed
                      ? 'border-white/15 bg-slate-900/90 text-white'
                      : 'border-white/5 bg-slate-900/30 text-slate-400'
                    : revealed
                      ? 'border-slate-200 bg-white text-slate-900 shadow-sm'
                      : 'border-slate-200/60 bg-slate-50 text-slate-400'
                )}
              >
                {content}
              </div>
            )}
          </motion.li>
        )
      })}
    </ol>
  )
}
