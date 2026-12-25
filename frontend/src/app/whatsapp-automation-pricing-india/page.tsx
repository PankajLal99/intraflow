import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, Check } from 'lucide-react'

export const metadata: Metadata = {
  title: 'Affordable OpenWA WhatsApp & AI MCP Pricing in India',
  description: 'IntraFlow OpenWA plans are free during launch, with ChatGPT & Gemini OAuth MCP workflow building, transparent message units, and live testing.',
  alternates: { canonical: '/whatsapp-automation-pricing-india' },
  robots: { index: true, follow: true },
}

const plans = [
  { name: 'Starter', price: '₹0', id: 'starter', units: '50 included + 100 extra', workflows: '2 workflows' },
  { name: 'Professional', price: '₹0', id: 'professional', units: '50 included + 100 extra', workflows: 'Unlimited workflows' },
]

export default function PricingIndiaPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Link href="/" className="font-bold">IntraFlow</Link>
        <Link href="/demo" className="text-sm font-medium text-slate-300 hover:text-white">See demo</Link>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-14">
        <div className="max-w-3xl">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-300">WhatsApp automation pricing in India</p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-6xl">Free during launch—not a pricing mystery.</h1>
          <p className="mt-5 text-lg text-slate-300">
            Every OpenWA plan includes 50 live messages plus 100 extra messages per month. Preview and test messages do not count.
          </p>
        </div>
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          {plans.map((plan) => (
            <section key={plan.id} className={`rounded-2xl border p-6 ${plan.id === 'professional' ? 'border-emerald-400 bg-emerald-400/10' : 'border-white/10 bg-white/5'}`}>
              <h2 className="text-xl font-bold">{plan.name}</h2>
              <p className="mt-3 text-3xl font-black">{plan.price}<span className="text-sm font-normal text-slate-400">{plan.price !== 'Custom' ? '/month' : ''}</span></p>
              <ul className="mt-6 space-y-3 text-sm text-slate-200">
                {[plan.units, plan.workflows, 'OpenWA QR pairing and live inbox', 'ChatGPT & Gemini OAuth MCP AI Builder', 'Workflow traces and guardrails'].map((item) => (
                  <li key={item} className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-emerald-300" />{item}</li>
                ))}
              </ul>
              <Link href={`/signup?plan=${plan.id}`} className="mt-7 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold text-slate-950">
                Choose {plan.name} <ArrowRight className="h-4 w-4" />
              </Link>
            </section>
          ))}
        </div>
        <div className="mt-8 rounded-2xl border border-white/10 bg-white/5 p-5">
          <h2 className="font-semibold">Free launch, clear allowances</h2>
          <p className="mt-2 text-sm text-slate-300">The current launch period is ₹0 for platform access, OpenWA messages, and AI workflow runs. Your pricing page still shows current usage and remaining units.</p>
        </div>
      </main>
    </div>
  )
}
