'use client'

import { useEffect, useState } from 'react'
import { Clock } from 'lucide-react'
import { cn } from '@/lib/cn'

// 34-day free launch window from Dec 25, 2026 -> Jan 28, 2027 (IST)
const LAUNCH_END_MS = new Date('2027-01-28T23:59:59+05:30').getTime()

interface TimeLeft {
  days: number
  hours: number
  minutes: number
  seconds: number
}

function getTimeLeft(nowMs: number): TimeLeft {
  const diff = Math.max(0, LAUNCH_END_MS - nowMs)
  const days = Math.floor(diff / (1000 * 60 * 60 * 24))
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24)
  const minutes = Math.floor((diff / (1000 * 60)) % 60)
  const seconds = Math.floor((diff / 1000) % 60)
  return { days, hours, minutes, seconds }
}

function pad(n: number) {
  return String(n).padStart(2, '0')
}

interface LaunchCountdownProps {
  compact?: boolean
  className?: string
}

/** Live 34-day free-launch countdown with tabular digits and hydration-safe client tick. */
export function LaunchCountdown({ compact = false, className }: LaunchCountdownProps) {
  const [timeLeft, setTimeLeft] = useState<TimeLeft | null>(null)

  useEffect(() => {
    setTimeLeft(getTimeLeft(Date.now()))
    const id = window.setInterval(() => {
      setTimeLeft(getTimeLeft(Date.now()))
    }, 1000)
    return () => window.clearInterval(id)
  }, [])

  const display = timeLeft ?? { days: 34, hours: 0, minutes: 0, seconds: 0 }

  if (compact) {
    return (
      <div
        className={cn(
          'inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-3.5 py-1.5 text-xs font-medium text-amber-200',
          className
        )}
        aria-label={`Free launch offer ends in ${display.days} days, ${display.hours} hours, ${display.minutes} minutes, ${display.seconds} seconds`}
      >
        <Clock className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
        <span>Limited-time free launch:</span>
        <span className="font-mono font-semibold tabular-nums text-white">
          {display.days}d : {pad(display.hours)}h : {pad(display.minutes)}m : {pad(display.seconds)}s
        </span>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'inline-flex flex-col items-center gap-2.5 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-5 py-3.5 text-white sm:flex-row sm:gap-4',
        className
      )}
      aria-label={`Free launch offer ends in ${display.days} days, ${display.hours} hours, ${display.minutes} minutes, ${display.seconds} seconds`}
    >
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-amber-300">
        <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Limited-time free launch ends in</span>
      </div>
      <div className="flex items-center gap-2 font-mono tabular-nums">
        {[
          { value: display.days, unit: 'D' },
          { value: pad(display.hours), unit: 'H' },
          { value: pad(display.minutes), unit: 'M' },
          { value: pad(display.seconds), unit: 'S' },
        ].map((item) => (
          <span
            key={item.unit}
            className="inline-flex items-baseline gap-0.5 rounded-lg border border-white/15 bg-zinc-950/90 px-2.5 py-1 text-sm font-bold text-white"
          >
            <span>{item.value}</span>
            <span className="text-[10px] font-medium text-amber-300">{item.unit}</span>
          </span>
        ))}
      </div>
    </div>
  )
}
