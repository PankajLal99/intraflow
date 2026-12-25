import Link from 'next/link'
import { MessageSquare } from 'lucide-react'
import { PageContainer } from './PageContainer'

export function SiteFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white text-slate-700">
      <PageContainer className="py-12">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <Link href="/" className="inline-flex items-center gap-2 font-semibold text-slate-950">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-600 text-white">
                <MessageSquare className="h-4 w-4" aria-hidden="true" />
              </span>
              IntraFlow
            </Link>
            <p className="text-sm leading-relaxed text-slate-600">
              OpenWA WhatsApp automation with ChatGPT &amp; Gemini OAuth MCP workflows, branch testing, and execution traces.
            </p>
          </div>

          <div>
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-950">Product</h2>
            <ul className="mt-3 space-y-2.5 text-sm">
              <li><Link href="/#story" className="hover:text-slate-950">How it works</Link></li>
              <li><Link href="/demo" className="hover:text-slate-950">Interactive demo</Link></li>
              <li><Link href="/dental-clinic-whatsapp-automation" className="hover:text-slate-950">Dental clinic journey</Link></li>
              <li><Link href="/tutorial" className="hover:text-slate-950">Tutorial</Link></li>
              <li><Link href="/openwa-whatsapp-automation" className="hover:text-slate-950">OpenWA automation</Link></li>
              <li><Link href="/whatsapp-automation-pricing-india" className="hover:text-slate-950">India pricing</Link></li>
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-950">Workspace</h2>
            <ul className="mt-3 space-y-2.5 text-sm">
              <li><Link href="/signup?plan=starter" className="hover:text-slate-950">Create workspace</Link></li>
              <li><Link href="/login" className="hover:text-slate-950">Sign in</Link></li>
              <li><Link href="/#faq" className="hover:text-slate-950">FAQ</Link></li>
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-950">Legal &amp; Trust</h2>
            <ul className="mt-3 space-y-2.5 text-sm">
              <li><Link href="/privacy-policy" className="hover:text-slate-950">Privacy Policy</Link></li>
              <li><Link href="/data-policy" className="hover:text-slate-950">Data Policy</Link></li>
              <li><Link href="/terms" className="hover:text-slate-950">Terms &amp; Conditions</Link></li>
              <li><Link href="/security" className="hover:text-slate-950">Security</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-slate-200 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>&copy; 2026 IntraFlow · Intra Techno Solutions Private Limited. All rights reserved.</p>
          <p>Fictional sample data is used in all public product previews and demos.</p>
        </div>
      </PageContainer>
    </footer>
  )
}
