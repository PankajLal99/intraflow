import Link from 'next/link'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { INTRAFLOW_PLANS } from '@/data/plans'
import { cn } from '@/lib/cn'

interface PricingTableProps {
  dark?: boolean
}

/** Data-driven plan comparison sourced from INTRAFLOW_PLANS. */
export function PricingTable({ dark = false }: PricingTableProps) {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {INTRAFLOW_PLANS.map((plan) => (
        <article
          key={plan.id}
          className={cn(
            'flex flex-col justify-between rounded-2xl border p-6 sm:p-8',
            dark
              ? plan.highlighted
                ? 'border-emerald-400/60 bg-emerald-400/10 text-white'
                : 'border-white/10 bg-white/[0.04] text-white'
              : plan.highlighted
                ? 'border-emerald-600 bg-white shadow-lg shadow-slate-900/5'
                : 'border-slate-200 bg-white'
          )}
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xl font-semibold tracking-tight">{plan.name}</h3>
              <span
                className={cn(
                  'rounded-full px-2.5 py-0.5 text-xs font-semibold',
                  dark
                    ? 'bg-emerald-400/15 text-emerald-300'
                    : 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                )}
              >
                {plan.badge}
              </span>
            </div>

            <p className={cn('mt-2 text-sm', dark ? 'text-slate-300' : 'text-slate-600')}>
              {plan.description}
            </p>

            <div className="mt-6 flex items-baseline gap-2.5">
              <span className="text-4xl font-semibold tracking-tight">{plan.price}</span>
              <span
                className={cn(
                  'text-base line-through',
                  dark ? 'text-slate-500' : 'text-slate-400'
                )}
              >
                {plan.originalPrice}
              </span>
              <span className={cn('text-sm', dark ? 'text-slate-400' : 'text-slate-500')}>
                {plan.period}
              </span>
            </div>

            <ul className="mt-6 space-y-3 text-sm">
              {plan.features.map((feat) => (
                <li key={feat} className="flex items-start gap-2.5">
                  <CheckCircle2
                    className={cn(
                      'mt-0.5 h-4 w-4 shrink-0',
                      dark ? 'text-emerald-400' : 'text-emerald-600'
                    )}
                    aria-hidden="true"
                  />
                  <span className={dark ? 'text-slate-200' : 'text-slate-700'}>{feat}</span>
                </li>
              ))}
            </ul>
          </div>

          <Link
            href={plan.ctaHref}
            className={cn(
              'mt-8 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600',
              dark
                ? plan.highlighted
                  ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                  : 'bg-white text-zinc-950 hover:bg-slate-200'
                : plan.highlighted
                  ? 'bg-slate-950 text-white hover:bg-slate-800'
                  : 'border border-slate-300 bg-white text-slate-950 hover:bg-slate-50'
            )}
          >
            {plan.ctaLabel}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </article>
      ))}
    </div>
  )
}
