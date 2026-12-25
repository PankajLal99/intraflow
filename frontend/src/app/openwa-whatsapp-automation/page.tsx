import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, CheckCircle2, MessageSquare, ShieldCheck, Workflow } from 'lucide-react'

export const metadata: Metadata = {
  title: 'OpenWA WhatsApp Automation + ChatGPT & Gemini MCP',
  description: 'Pair your existing WhatsApp account with OpenWA, connect ChatGPT or Gemini via OAuth MCP to build plain-English workflows, test every branch, and monitor live replies.',
  alternates: { canonical: '/openwa-whatsapp-automation' },
  robots: { index: true, follow: true },
}

const questions = [
  {
    question: 'What is OpenWA WhatsApp automation?',
    answer: 'It connects a paired WhatsApp account to IntraFlow so incoming messages can run approved workflows, send replies, call tools, and create an execution trace.',
  },
  {
    question: 'Do I need to change my WhatsApp number?',
    answer: 'No. You pair the business number through WhatsApp Linked Devices using an OpenWA QR code.',
  },
  {
    question: 'Can I test before activating?',
    answer: 'Yes. Every workflow can be tested with sample messages before activation. The graph highlights every reached step and branch.',
  },
  {
    question: 'How much does IntraFlow cost?',
    answer: 'Both Starter and Professional are free during the launch period. Each workspace gets 50 included live WhatsApp messages plus 100 additional messages per month. Preview and test messages are excluded.',
  },
]

export default function OpenWAAutomationPage() {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: questions.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-950">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <Link href="/" className="flex items-center gap-2 font-bold">
            <MessageSquare className="h-5 w-5 text-emerald-600" /> IntraFlow
          </Link>
          <Link href="/signup?plan=starter" className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-semibold text-white">
            Start with Starter
          </Link>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl gap-10 px-5 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:py-24">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-700">OpenWA WhatsApp automation</p>
            <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-6xl">
              Free WhatsApp workflows on your existing paired OpenWA account.
            </h1>
            <p className="mt-5 max-w-2xl text-lg text-slate-600">
              IntraFlow connects your business WhatsApp through OpenWA, turns customer messages into visible workflow steps, and makes every Yes/No branch testable before launch.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link href="/signup?plan=starter" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 font-semibold text-white hover:bg-emerald-700">
                Start free during launch <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/demo" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-slate-300 bg-white px-5 font-semibold hover:bg-slate-50">
                View the demo
              </Link>
            </div>
            <p className="mt-4 text-sm text-slate-500">50 included + 100 extra live messages · 2 workflows · no launch charge</p>
          </div>
          <div className="rounded-3xl bg-slate-950 p-6 text-white shadow-2xl">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
              <Workflow className="h-4 w-4" /> One visible execution
            </div>
            <div className="mt-5 space-y-3">
              {[
                'Incoming WhatsApp message',
                'Plain-English Yes/No rule',
                'Business guard review',
                'OpenWA reply and delivery trace',
              ].map((step, index) => (
                <div key={step} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/15 text-sm font-bold text-emerald-300">{index + 1}</span>
                  <span className="text-sm">{step}</span>
                </div>
              ))}
            </div>
            <div className="mt-5 flex items-start gap-2 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-100">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              A workflow stays in draft until its trace and reply are verified.
            </div>
          </div>
        </section>

        <section className="border-y border-slate-200 bg-white">
          <div className="mx-auto grid max-w-6xl gap-5 px-5 py-14 md:grid-cols-3">
            {[
              ['Pair an established existing number', 'Use your existing WhatsApp number through Linked Devices—not a newly purchased or freshly registered number. Keep the linked device active.'],
              ['Test every branch', 'Write Yes and No in plain English, preview the route, and inspect the exact output.'],
              ['Control the cost', 'Starter and Professional have no platform, message, or AI-run charge during launch.'],
            ].map(([title, body]) => (
              <div key={title} className="rounded-2xl border border-slate-200 p-5">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <h2 className="mt-3 text-lg font-bold">{title}</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">{body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-2 pt-12">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-950">
            <strong>OpenWA safety:</strong> use a long-running number with normal opt-in conversations, do not send bulk or unsolicited messages, and never share your OTP or QR code. Linked-device access can be restricted by WhatsApp, so keep consent records and avoid spam; IntraFlow cannot guarantee account acceptance by WhatsApp.
          </div>
        </section>

        <section className="mx-auto max-w-4xl px-5 py-16">
          <p className="text-sm font-semibold text-emerald-700">Frequently asked questions</p>
          <h2 className="mt-2 text-3xl font-bold">OpenWA automation, explained clearly</h2>
          <div className="mt-7 space-y-3">
            {questions.map((item) => (
              <details key={item.question} className="rounded-xl border border-slate-200 bg-white p-5" open>
                <summary className="cursor-pointer font-semibold">{item.question}</summary>
                <p className="mt-2 text-sm leading-6 text-slate-600">{item.answer}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
    </div>
  )
}
