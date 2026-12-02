import Link from 'next/link'
import { ArrowLeft, MessageSquare } from 'lucide-react'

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
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 font-bold text-lg text-slate-900">
            <span className="h-8 w-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
              <MessageSquare className="h-4 w-4" />
            </span>
            IntraFlow
          </Link>
          <div className="flex items-center gap-4 text-sm">
            <Link href="/" className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900">
              <ArrowLeft className="h-4 w-4" />
              Home
            </Link>
            <Link href="/login" className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-white font-medium hover:bg-emerald-700">
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-10 space-y-6">
          <div className="border-b border-slate-100 pb-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">IntraFlow Legal & Compliance</p>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">{title}</h1>
            <p className="text-sm text-slate-600 mt-2">{subtitle}</p>
            <p className="text-xs text-slate-400 mt-2">Last updated: {updated}</p>
          </div>
          <div className="prose prose-slate max-w-none text-sm leading-relaxed space-y-5 text-slate-700">
            {children}
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>&copy; 2026 IntraFlow · Intra Techno Solutions Private Limited</span>
          <div className="flex flex-wrap gap-4">
            <Link href="/privacy-policy" className="hover:text-slate-900">Privacy Policy</Link>
            <Link href="/data-policy" className="hover:text-slate-900">Data Policy</Link>
            <Link href="/terms" className="hover:text-slate-900">Terms & Conditions</Link>
            <Link href="/security" className="hover:text-slate-900">Security</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
