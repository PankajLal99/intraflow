import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, CheckCircle2, ShieldCheck, Workflow } from 'lucide-react'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { SectionShell } from '@/components/layout/SectionShell'
import { FAQAccordion, type FAQItemData } from '@/components/marketing/FAQAccordion'

export const metadata: Metadata = {
  title: 'OpenWA WhatsApp Automation + ChatGPT & Gemini MCP',
  description:
    'Pair your existing WhatsApp account with OpenWA, connect ChatGPT or Gemini via OAuth MCP to build plain-English workflows, test every branch, and monitor live replies.',
  alternates: { canonical: '/openwa-whatsapp-automation' },
  openGraph: {
    title: 'OpenWA WhatsApp Automation + ChatGPT & Gemini MCP | IntraFlow',
    description:
      'Pair your existing WhatsApp account with OpenWA, test every Yes/No branch in draft mode, and monitor live replies.',
    url: 'https://intraflow.in/openwa-whatsapp-automation',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'OpenWA WhatsApp Automation | IntraFlow',
    description:
      'Pair your existing business WhatsApp with OpenWA and test every workflow branch before launch.',
  },
  robots: { index: true, follow: true },
}

const QUESTIONS: FAQItemData[] = [
  {
    question: 'What is OpenWA WhatsApp automation?',
    answer:
      'It connects a paired WhatsApp account to IntraFlow so incoming messages can run approved workflows, send replies, call tools, and create an execution trace.',
  },
  {
    question: 'Do I need to change my WhatsApp number?',
    answer:
      'No. You pair the business number through WhatsApp Linked Devices using an OpenWA QR code.',
  },
  {
    question: 'Can I test before activating?',
    answer:
      'Yes. Every workflow can be tested with sample messages before activation. The graph highlights every reached step and branch.',
  },
  {
    question: 'How much does IntraFlow cost?',
    answer:
      'Both Starter and Professional are free during the launch period. Each workspace gets 50 included live WhatsApp messages plus 100 additional messages per month. Preview and test messages are excluded.',
  },
]

export default function OpenWAAutomationPage() {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: QUESTIONS.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  }

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://intraflow.in/' },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'OpenWA WhatsApp Automation',
        item: 'https://intraflow.in/openwa-whatsapp-automation',
      },
    ],
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#fafaf9] text-slate-950">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <SiteHeader variant="light" />

      <main className="flex-1">
        <SectionShell surface="canvas">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">
                OpenWA WhatsApp automation
              </p>
              <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
                Free WhatsApp workflows on your existing paired OpenWA account.
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
                IntraFlow connects your business WhatsApp through OpenWA, turns customer messages into visible workflow steps, and makes every Yes/No branch testable before launch.
              </p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <Link
                  href="/signup?plan=starter"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  Start free during launch <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/demo"
                  className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold hover:bg-slate-50"
                >
                  View the demo
                </Link>
              </div>
              <p className="mt-4 text-sm text-slate-500">
                50 included + 100 extra live messages · 2 workflows ·{' '}
                <Link
                  href="/whatsapp-automation-pricing-india"
                  className="font-medium text-emerald-700 underline underline-offset-4"
                >
                  see India launch pricing
                </Link>
              </p>
            </div>

            <div className="rounded-2xl bg-zinc-950 p-6 text-white shadow-xl lg:col-span-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                <Workflow className="h-4 w-4" aria-hidden="true" /> One visible execution
              </div>
              <ol className="mt-5 space-y-3">
                {[
                  'Incoming WhatsApp message',
                  'Plain-English Yes/No rule',
                  'Business guard review',
                  'OpenWA reply and delivery trace',
                ].map((step, index) => (
                  <li
                    key={step}
                    className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-3"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-xs font-bold text-emerald-300">
                      {index + 1}
                    </span>
                    <span className="text-sm">{step}</span>
                  </li>
                ))}
              </ol>
              <div className="mt-5 flex items-start gap-2 rounded-xl bg-emerald-500/10 p-3 text-xs leading-relaxed text-emerald-100">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                A workflow stays in draft until its trace and reply are verified.
              </div>
            </div>
          </div>
        </SectionShell>

        <SectionShell surface="elevated">
          <div className="grid gap-6 md:grid-cols-3">
            {[
              [
                'Pair an established existing number',
                'Use your existing WhatsApp number through Linked Devices—not a newly purchased or freshly registered number. Keep the linked device active.',
              ],
              [
                'Test every branch',
                'Write Yes and No in plain English, preview the route, and inspect the exact output before activating.',
              ],
              [
                'Control the cost',
                'Starter and Professional have no platform, message, or AI-run charge during the launch period.',
              ],
            ].map(([title, body]) => (
              <div key={title} className="rounded-2xl border border-slate-200 bg-white p-6">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                <h2 className="mt-3 text-lg font-semibold text-slate-950">{title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{body}</p>
              </div>
            ))}
          </div>

          <div className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-relaxed text-amber-950">
            <strong>OpenWA safety:</strong> use a long-running number with normal opt-in conversations, do not send bulk or unsolicited messages, and never share your OTP or QR code. Linked-device access can be restricted by WhatsApp, so keep consent records and avoid spam; IntraFlow cannot guarantee account acceptance by WhatsApp.
          </div>
        </SectionShell>

        <SectionShell surface="canvas" narrow>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
            Frequently asked questions
          </p>
          <h2 className="mt-2 mb-6 text-3xl font-semibold tracking-tight">
            OpenWA automation, explained clearly
          </h2>
          <FAQAccordion items={QUESTIONS} />
        </SectionShell>
      </main>

      <SiteFooter />
    </div>
  )
}
