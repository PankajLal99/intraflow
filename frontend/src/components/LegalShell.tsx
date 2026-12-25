import { SiteHeader } from '@/components/layout/SiteHeader'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { PageContainer } from '@/components/layout/PageContainer'

export default function LegalShell({
  title,
  subtitle,
  updated = 'December 2, 2026',
  children,
}: {
  title: string
  subtitle: string
  updated?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-screen flex-col bg-[#fafaf9] text-slate-900">
      <SiteHeader variant="light" />

      <main className="flex-1 py-12 sm:py-16">
        <PageContainer narrow>
          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
            <header className="border-b border-slate-100 pb-6">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
                IntraFlow Legal &amp; Compliance
              </p>
              <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
                {title}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{subtitle}</p>
              <p className="mt-3 text-xs text-slate-500">Last updated: {updated}</p>
            </header>
            <div className="mt-6 space-y-6 text-sm leading-relaxed text-slate-700">
              {children}
            </div>
          </article>
        </PageContainer>
      </main>

      <SiteFooter />
    </div>
  )
}
