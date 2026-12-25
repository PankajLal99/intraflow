'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Menu, MessageSquare, X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { PageContainer } from './PageContainer'

const NAV_LINKS = [
  { label: 'Demo', href: '/demo' },
  { label: 'Dental Case Study', href: '/dental-clinic-whatsapp-automation' },
  { label: 'Tutorial', href: '/tutorial' },
  { label: 'OpenWA', href: '/openwa-whatsapp-automation' },
  { label: 'Pricing', href: '/whatsapp-automation-pricing-india' },
] as const

interface SiteHeaderProps {
  variant?: 'light' | 'dark'
}

export function SiteHeader({ variant = 'light' }: SiteHeaderProps) {
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!mobileOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mobileOpen])

  const isDark = variant === 'dark'

  return (
    <header
      className={cn(
        'sticky top-0 z-40 w-full transition-colors duration-200',
        isDark
          ? scrolled
            ? 'border-b border-white/10 bg-zinc-950/90 backdrop-blur-md text-white'
            : 'border-b border-white/10 bg-zinc-950 text-white'
          : scrolled
            ? 'border-b border-slate-200/90 bg-white/95 backdrop-blur-md text-slate-950'
            : 'border-b border-slate-200/70 bg-[#fafaf9]/95 backdrop-blur-sm text-slate-950'
      )}
    >
      <PageContainer>
        <div className="flex h-16 items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-base font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
            </span>
            <span>IntraFlow</span>
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-2 md:flex">
            {NAV_LINKS.map((item) => {
              const active = pathname === item.href
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600',
                    isDark
                      ? active
                        ? 'bg-white/10 text-emerald-300'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      : active
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
                  )}
                >
                  {item.label}
                </Link>
              )
            })}
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            <Link
              href="/login"
              className={cn(
                'whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600',
                isDark ? 'text-slate-300 hover:text-white' : 'text-slate-600 hover:text-slate-950'
              )}
            >
              Sign in
            </Link>
            <Link
              href="/signup?plan=starter"
              className={cn(
                'inline-flex min-h-[40px] whitespace-nowrap items-center justify-center rounded-lg px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600',
                isDark
                  ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
              )}
            >
              Create workspace
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-site-menu"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className={cn(
              'inline-flex h-11 w-11 items-center justify-center rounded-lg border md:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600',
              isDark
                ? 'border-white/15 text-white hover:bg-white/10'
                : 'border-slate-200 text-slate-900 hover:bg-slate-100'
            )}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </PageContainer>

      {mobileOpen && (
        <div
          id="mobile-site-menu"
          className={cn(
            'border-t md:hidden',
            isDark ? 'border-white/10 bg-zinc-950 text-white' : 'border-slate-200 bg-white text-slate-950'
          )}
        >
          <PageContainer className="py-4">
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
              {NAV_LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium',
                    isDark ? 'text-slate-200 hover:bg-white/5' : 'text-slate-700 hover:bg-slate-50'
                  )}
                >
                  {item.label}
                </Link>
              ))}
              <Link
                href="/login"
                className={cn(
                  'flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium',
                  isDark ? 'text-slate-200 hover:bg-white/5' : 'text-slate-700 hover:bg-slate-50'
                )}
              >
                Sign in
              </Link>
              <Link
                href="/signup?plan=starter"
                className="mt-2 flex min-h-[44px] items-center justify-center rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                Create workspace
              </Link>
            </nav>
          </PageContainer>
        </div>
      )}
    </header>
  )
}
