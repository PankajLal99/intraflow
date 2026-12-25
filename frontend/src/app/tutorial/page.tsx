import Link from 'next/link'
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  LayoutDashboard,
  MessageSquare,
  Play,
  Workflow,
} from 'lucide-react'
import { MotionReveal } from '@/components/MotionReveal'

const phases = [
  {
    number: '01',
    title: 'Create and shape the workspace',
    summary: 'Create an account, choose a plan, and select a preset or Custom AI Builder use case.',
    checks: ['Choose Starter or Professional.', 'Pick a use case or Custom AI Builder.', 'Optionally connect ChatGPT or Gemini via OAuth MCP.'],
    href: '/signup?plan=starter',
    cta: 'Create workspace',
  },
  {
    number: '02',
    title: 'Test before going live',
    summary: 'Run a sample customer message and inspect the exact steps and reply.',
    checks: ['Open a draft workflow or ask ChatGPT / Gemini.', 'Use Test with a realistic message.', 'Confirm the Parent Guard and route in the trace.'],
    href: '/demo',
    cta: 'See a trace',
  },
  {
    number: '03',
    title: 'Connect and operate',
    summary: 'Pair WhatsApp via OpenWA QR only when the draft behaves as expected.',
    checks: ['Open Settings and scan the OpenWA WhatsApp QR.', 'Activate the approved workflow.', 'Monitor messages, deliveries, and flagged turns.'],
    href: '/login',
    cta: 'Open workspace',
  },
]

const deepDive = [
  {
    icon: LayoutDashboard,
    title: 'Daily dashboard',
    items: ['Connection status first', 'Short setup checklist', 'Direct links to chats, groups, and settings'],
  },
  {
    icon: Workflow,
    title: 'Workflow builder',
    items: ['Trigger one incoming event', 'Route by condition', 'Test every branch before activation'],
  },
  {
    icon: MessageSquare,
    title: 'Customer conversations',
    items: ['Review replies in the inbox', 'Separate automated tests from live messages', 'Keep human handoff available'],
  },
]

export default function TutorialPage() {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <Link href="/" className="font-bold text-slate-950">IntraFlow</Link>
          <div className="flex items-center gap-3">
            <Link href="/demo" className="text-sm font-medium text-slate-600 hover:text-slate-950">Demo</Link>
            <Link href="/login" className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-semibold text-white">Sign in</Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-12">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-blue-700">
            <BookOpen className="h-4 w-4" />
            Product tutorial
          </div>
          <h1 className="mt-3 text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl">
            From blank workspace to a tested WhatsApp flow.
          </h1>
          <p className="mt-4 text-lg text-slate-600">
            Follow the short path first. Use the deep-dive checklist when you are ready to operate it day to day.
          </p>
          <div className="mt-5 flex flex-wrap gap-2 text-xs text-slate-700">
            <span className="rounded-full border border-slate-300 bg-white px-3 py-1.5">OpenWA is the primary provider</span>
            <span className="rounded-full border border-slate-300 bg-white px-3 py-1.5">Free Starter launch plan</span>
            <span className="rounded-full border border-slate-300 bg-white px-3 py-1.5">50 included + 100 extra messages</span>
            <span className="rounded-full border border-slate-300 bg-white px-3 py-1.5">No usage charge during launch</span>
          </div>
        </div>

        <div className="mt-10 space-y-4">
          {phases.map((phase, idx) => (
            <MotionReveal key={phase.number} delayMs={idx * 80}>
              <section className="grid gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:shadow-md transition-shadow sm:grid-cols-[64px_1fr_auto] sm:items-start sm:p-6">
              <span className="text-2xl font-black text-blue-600">{phase.number}</span>
              <div>
                <h2 className="text-xl font-bold text-slate-950">{phase.title}</h2>
                <p className="mt-1 text-sm text-slate-600">{phase.summary}</p>
                <ul className="mt-4 grid gap-2 sm:grid-cols-3">
                  {phase.checks.map((check) => (
                    <li key={check} className="flex gap-2 text-sm text-slate-700">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      {check}
                    </li>
                  ))}
                </ul>
              </div>
              <Link href={phase.href} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50">
                {phase.cta}
                <ArrowRight className="h-4 w-4" />
              </Link>
              </section>
            </MotionReveal>
          ))}
        </div>

        <section className="mt-12 rounded-2xl bg-slate-950 p-6 text-white sm:p-8">
          <div className="flex items-center gap-2 text-sm font-semibold text-blue-300">
            <Play className="h-4 w-4" />
            Deep-dive operating plan
          </div>
          <h2 className="mt-2 text-2xl font-bold">A compact checklist for a reliable launch.</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {deepDive.map((section) => (
              <div key={section.title} className="rounded-xl border border-white/10 bg-white/[0.04] p-5">
                <section.icon className="h-5 w-5 text-emerald-400" />
                <h3 className="mt-3 font-semibold">{section.title}</h3>
                <ul className="mt-3 space-y-2 text-sm text-slate-300">
                  {section.items.map((item) => <li key={item}>• {item}</li>)}
                </ul>
              </div>
            ))}
          </div>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link href="/signup?plan=starter" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-white px-5 text-sm font-semibold text-slate-950">
              Start the tutorial in a workspace
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/demo" className="inline-flex min-h-11 items-center justify-center rounded-lg border border-white/30 px-5 text-sm font-semibold">
              Preview the final experience
            </Link>
          </div>
        </section>
      </main>
    </div>
  )
}
