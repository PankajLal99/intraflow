import { cn } from '@/lib/cn'

interface ProductWindowProps {
  title: string
  badge?: string
  badgeTone?: 'emerald' | 'slate' | 'amber' | 'blue'
  dark?: boolean
  children: React.ReactNode
  className?: string
}

const BADGE_TONE_LIGHT = {
  emerald: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  slate: 'bg-slate-100 text-slate-800 border border-slate-300',
  amber: 'bg-amber-50 text-amber-800 border border-amber-200',
  blue: 'bg-blue-50 text-blue-800 border border-blue-200',
} as const

/** Realistic application chrome framing product previews without excessive shadows. */
export function ProductWindow({
  title,
  badge,
  badgeTone = 'emerald',
  dark = false,
  children,
  className,
}: ProductWindowProps) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-2xl border',
        dark
          ? 'border-white/15 bg-zinc-900 text-white shadow-xl'
          : 'border-slate-200 bg-white text-slate-950 shadow-lg shadow-slate-900/5',
        className
      )}
    >
      <div
        className={cn(
          'flex items-center justify-between gap-3 border-b px-4 py-2.5',
          dark ? 'border-white/10 bg-zinc-950' : 'border-slate-200 bg-slate-50'
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
          </span>
          <span
            className={cn(
              'truncate font-mono text-[11px]',
              dark ? 'text-slate-300' : 'text-slate-600'
            )}
          >
            {title}
          </span>
        </div>
        {badge && (
          <span
            className={cn(
              'shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
              dark
                ? 'bg-emerald-500/15 text-emerald-300'
                : BADGE_TONE_LIGHT[badgeTone]
            )}
          >
            {badge}
          </span>
        )}
      </div>
      {children}
    </div>
  )
}
