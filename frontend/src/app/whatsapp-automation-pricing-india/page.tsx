import type { Metadata } from 'next'
import Link from 'next/link'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { PageContainer } from '@/components/layout/PageContainer'
import { PricingTable } from '@/components/marketing/PricingTable'
import { LaunchCountdown } from '@/components/marketing/LaunchCountdown'

export const metadata: Metadata = {
  title: 'Affordable OpenWA WhatsApp & AI MCP Pricing in India',
  description:
    'IntraFlow OpenWA plans are free during launch, with ChatGPT & Gemini OAuth MCP workflow building, transparent message units, and live testing.',
  alternates: { canonical: '/whatsapp-automation-pricing-india' },
  openGraph: {
    title: 'OpenWA WhatsApp Automation Pricing in India | IntraFlow',
    description:
      'Starter and Professional plans are ₹0 during launch with 50 included + 100 extra live messages per month. Test runs are excluded.',
    url: 'https://intraflow.in/whatsapp-automation-pricing-india',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'OpenWA WhatsApp Automation Pricing in India | IntraFlow',
    description:
      'Free during launch: 50 included + 100 extra live WhatsApp messages per month and unlimited test runs.',
  },
  robots: { index: true, follow: true },
}

export default function PricingIndiaPage() {
  const offerSchema = {
    '@context': 'https://schema.org',
    '@type': 'OfferCatalog',
    name: 'IntraFlow India Launch Plans',
    itemListElement: [
      {
        '@type': 'Offer',
        name: 'Starter Plan (Launch)',
        price: '0',
        priceCurrency: 'INR',
        url: 'https://intraflow.in/signup?plan=starter',
      },
      {
        '@type': 'Offer',
        name: 'Professional Plan (Launch)',
        price: '0',
        priceCurrency: 'INR',
        url: 'https://intraflow.in/signup?plan=professional',
      },
    ],
  }

  return (
    <div className="flex min-h-screen flex-col bg-zinc-950 text-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(offerSchema) }}
      />
      <SiteHeader variant="dark" />

      <main className="flex-1 py-14 sm:py-16">
        <PageContainer>
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-300">
              WhatsApp automation pricing in India
            </p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
              Free during launch—not a pricing mystery.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-300 sm:text-lg">
              Every OpenWA plan includes 50 live messages plus 100 extra messages per month. Preview and test messages do not count.
            </p>
            <div className="mt-6">
              <LaunchCountdown />
            </div>
          </div>

          <div className="mt-10">
            <PricingTable dark />
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
              <h2 className="text-base font-semibold">What counts vs. what is free to test</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Live customer messages sent through your paired OpenWA session count toward your monthly allowance. Interactive simulator runs and workflow draft tests do not count.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
              <h2 className="text-base font-semibold">Free launch, clear allowances</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                The current launch period is ₹0 for platform access, OpenWA messages, and AI workflow runs. Inside your workspace, the pricing view still shows live usage and remaining units.
              </p>
              <div className="mt-4 flex flex-wrap gap-4 text-xs font-semibold">
                <Link href="/demo" className="text-emerald-300 hover:underline">
                  Try interactive demo →
                </Link>
                <Link href="/tutorial" className="text-slate-300 hover:text-white hover:underline">
                  Read onboarding tutorial →
                </Link>
                <Link href="/terms" className="text-slate-400 hover:text-white hover:underline">
                  Terms &amp; Conditions →
                </Link>
              </div>
            </div>
          </div>
        </PageContainer>
      </main>

      <SiteFooter />
    </div>
  )
}
