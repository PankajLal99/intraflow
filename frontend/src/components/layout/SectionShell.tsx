import { cn } from '@/lib/cn'
import { PageContainer } from './PageContainer'

interface SectionShellProps {
  id?: string
  children: React.ReactNode
  className?: string
  containerClassName?: string
  surface?: 'canvas' | 'elevated' | 'muted' | 'dark'
  layered?: boolean
  narrow?: boolean
}

const SURFACE_MAP = {
  canvas: 'bg-[#fafaf9] text-slate-950',
  elevated: 'bg-white text-slate-950',
  muted: 'bg-slate-100 text-slate-950 border-y border-slate-200/80',
  dark: 'bg-zinc-950 text-white',
} as const

/** Shared vertical rhythm and surface wrapper with optional 3D layered sheet overlap. */
export function SectionShell({
  id,
  children,
  className,
  containerClassName,
  surface = 'canvas',
  layered = false,
  narrow = false,
}: SectionShellProps) {
  return (
    <section
      id={id}
      className={cn(
        'relative overflow-x-clip py-16 sm:py-20 lg:py-24',
        SURFACE_MAP[surface],
        layered &&
          (surface === 'dark'
            ? '-mt-6 z-10 rounded-t-[28px] sm:rounded-t-[40px] border-t border-white/10 shadow-[0_-20px_50px_-15px_rgba(15,23,42,0.35)]'
            : '-mt-6 z-10 rounded-t-[28px] sm:rounded-t-[40px] border-t border-slate-200/90 shadow-[0_-20px_50px_-15px_rgba(9,9,11,0.4)]'),
        className
      )}
    >
      <PageContainer narrow={narrow} className={containerClassName}>
        {children}
      </PageContainer>
    </section>
  )
}
