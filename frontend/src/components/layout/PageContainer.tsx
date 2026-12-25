import { cn } from '@/lib/cn'

interface PageContainerProps {
  children: React.ReactNode
  className?: string
  narrow?: boolean
}

/** Consistent horizontal container matching IntraFlow's editorial grid. */
export function PageContainer({ children, className, narrow = false }: PageContainerProps) {
  return (
    <div
      className={cn(
        'mx-auto w-full px-4 sm:px-6 lg:px-8',
        narrow ? 'max-w-3xl' : 'max-w-6xl',
        className
      )}
    >
      {children}
    </div>
  )
}
