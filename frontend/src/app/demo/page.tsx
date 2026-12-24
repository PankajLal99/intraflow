import Link from 'next/link'
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  MessageSquare,
  Play,
  ShieldCheck,
  Workflow,
} from 'lucide-react'

const workflowSteps = [
  { name: 'Incoming message', detail: '“I rate the service 2.”' },
  { name: 'Guard review', detail: 'Allowed feedback request' },
  { name: 'Score route', detail: 'Low score matched' },
  { name: 'Reply', detail: 'Ask what to improve' },
]

export default function DemoPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <span className="rounded-xl bg-emerald-500 p-2">
            <MessageSquare className="h-5 w-5" />
          </span>
          IntraFlow
        </Link>
        <div className="flex items-center gap-3">
          <Link href="/tutorial" className="text-sm font-medium text-slate-300 hover:text-white">Tutorial</Link>
          <Link href="/signup?plan=starter" className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-950">
            Start with Starter
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-16 pt-10">
        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            <Play className="h-3.5 w-3.5" />
            Three-minute product tour
          </span>
          <h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-6xl">
            See one OpenWA message become a visible workflow.
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-slate-300">
            Pair once, test safely, and see the same Yes/No branch, reply, and trace used in the live workspace.
          </p>
          <div className="mt-5 inline-flex flex-wrap gap-2 text-xs text-slate-300">
            <span className="rounded-full border border-white/15 px-3 py-1.5">Free during launch</span>
            <span className="rounded-full border border-white/15 px-3 py-1.5">50 included + 100 extra</span>
            <span className="rounded-full border border-white/15 px-3 py-1.5">No usage charge now</span>
          </div>
        </div>

        <div className="mt-12 grid gap-5 lg:grid-cols-[0.95fr_1.05fr]">
          <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold">
                <MessageSquare className="h-5 w-5 text-emerald-400" />
                WhatsApp simulator
              </div>
              <span className="rounded-full bg-emerald-400/10 px-2.5 py-1 text-xs text-emerald-300">Test mode</span>
            </div>
            <div className="mt-5 space-y-3 rounded-xl bg-[#efeae2] p-4 text-sm text-slate-900">
              <div className="max-w-[88%] rounded-xl rounded-tl-none bg-white px-3 py-2 shadow-sm">
                I would give your service a 2. The replies are too slow.
              </div>
              <div className="ml-auto max-w-[88%] rounded-xl rounded-tr-none bg-[#d9fdd3] px-3 py-2 shadow-sm">
                Sorry it missed the mark. What should we change?
                <p className="mt-1 text-right text-[10px] text-emerald-700">Delivered · 1s</p>
              </div>
            </div>
            <div className="mt-4 flex gap-2">
              <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300">No WhatsApp account needed</span>
              <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300">Persisted trace</span>
            </div>
          </section>

          <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <div className="flex items-center gap-2 font-semibold">
              <Workflow className="h-5 w-5 text-blue-400" />
              Workflow trace
            </div>
            <div className="mt-5 space-y-3">
              {workflowSteps.map((step, index) => (
                <div key={step.name} className="flex items-center gap-3 rounded-xl border border-white/10 bg-slate-900/70 p-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-500/15 text-sm font-semibold text-blue-300">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{step.name}</p>
                    <p className="text-sm text-slate-400">{step.detail}</p>
                  </div>
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-sm text-emerald-100">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              The parent agent reviewed the request before the workflow ran.
            </div>
          </section>
        </div>

        <section className="mt-8 rounded-2xl bg-white p-6 text-slate-900 sm:p-8">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2 text-sm font-semibold text-blue-700">
                <Bot className="h-4 w-4" />
                Your turn
              </div>
              <h2 className="mt-2 text-2xl font-bold">Create a workspace, choose a business, and run the first workflow.</h2>
              <p className="mt-2 text-sm text-slate-600">              Onboarding shows the full price and adds safe OpenWA draft workflows. You stay in control of when they go live.</p>
            </div>
            <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
              <Link href="/tutorial" className="inline-flex items-center justify-center rounded-lg border border-slate-300 px-4 py-3 text-sm font-semibold hover:bg-slate-50">
                Read tutorial
              </Link>
              <Link href="/signup?plan=starter" className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700">
                Create workspace
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
