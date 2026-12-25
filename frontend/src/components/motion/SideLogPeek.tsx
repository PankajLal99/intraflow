'use client'

import { motion } from 'motion/react'
import { cn } from '@/lib/cn'

interface SideLogPeekProps {
  side: 'left' | 'right'
  tag: string
  title: string
  detail: string
  tone?: 'emerald' | 'amber' | 'blue'
  dark?: boolean
  className?: string
}

const TONE_DOT = {
  emerald: 'bg-emerald-400',
  amber: 'bg-amber-400',
  blue: 'bg-blue-400',
} as const

/** Edge-anchored sample execution log card that pops in from the left or right side on wide screens. */
export function SideLogPeek({
  side,
  tag,
  title,
  detail,
  tone = 'emerald',
  dark = true,
  className,
}: SideLogPeekProps) {
  const isLeft = side === 'left'

  return (
    <motion.aside
      aria-hidden="true"
      initial={{ opacity: 0, x: isLeft ? -44 : 44 }}
      whileInView={{ opacity: 1, x: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        'pointer-events-none hidden xl:block absolute top-1/2 -translate-y-1/2 z-10 w-60 rounded-xl border p-3 shadow-xl backdrop-blur-md',
        isLeft ? '-left-6 rounded-l-none pl-8' : '-right-6 rounded-r-none pr-8',
        dark
          ? 'border-white/15 bg-zinc-900/90 text-white'
          : 'border-slate-200 bg-white/95 text-slate-950',
        className
      )}
    >
      <div className="flex items-center gap-2">
        <span className={cn('h-2 w-2 shrink-0 rounded-full', TONE_DOT[tone])} />
        <span
          className={cn(
            'font-mono text-[10px] font-semibold uppercase tracking-wider',
            dark ? 'text-emerald-300' : 'text-emerald-700'
          )}
        >
          {tag}
        </span>
      </div>
      <p className="mt-1.5 font-mono text-xs font-semibold leading-snug">{title}</p>
      <p className={cn('mt-0.5 font-mono text-[11px]', dark ? 'text-slate-400' : 'text-slate-500')}>
        {detail}
      </p>
    </motion.aside>
  )
}
