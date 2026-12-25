'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  GitBranch,
  Inbox,
  Lock,
  Play,
  Shield,
  Sparkles,
  UserCheck,
} from 'lucide-react'
import { ChatGPTLogo, GeminiLogo } from '@/components/AiBrandLogos'
import { WorkflowPath } from '@/components/motion/WorkflowPath'
import { TraceSequence, type TraceStepItem } from '@/components/motion/TraceSequence'
import { ProductWindow } from './ProductWindow'
import { MCP_SERVER_URL } from '@/data/plans'
import { cn } from '@/lib/cn'

/** Scene 2: Message becomes a Yes/No decision with SVG branch drawing. */
export function DecisionBranchScene() {
  const [branch, setBranch] = useState<'yes' | 'no'>('yes')

  return (
    <div className="grid items-center gap-10 lg:grid-cols-12">
      <div className="min-w-0 space-y-4 lg:col-span-5">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
          01 · Message becomes a decision
        </p>
        <h2 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
          Every incoming WhatsApp message routes through clear Yes and No branches.
        </h2>
        <p className="text-base leading-relaxed text-slate-600">
          Describe conditions in plain English or regex. IntraFlow evaluates the rule, highlights the selected path, and keeps the fallback route visible so nothing happens in a black box.
        </p>
        <div className="flex flex-wrap gap-2 pt-2" role="group" aria-label="Preview branch">
          <button
            type="button"
            onClick={() => setBranch('yes')}
            className={cn(
              'min-h-[38px] whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-all',
              branch === 'yes'
                ? 'bg-emerald-600 text-white ring-2 ring-emerald-600/20 shadow-xs'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            )}
          >
            Simulate: Order inquiry (Yes)
          </button>
          <button
            type="button"
            onClick={() => setBranch('no')}
            className={cn(
              'min-h-[38px] whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-all',
              branch === 'no'
                ? 'bg-slate-950 text-white ring-2 ring-slate-900/20 shadow-xs'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            )}
          >
            Simulate: Needs specialist (No)
          </button>
        </div>
      </div>

      <div className="min-w-0 lg:col-span-7">
        <ProductWindow
          title="workflow-router · condition-preview"
          badge={`Branch: ${branch.toUpperCase()}`}
          badgeTone={branch === 'yes' ? 'emerald' : 'slate'}
        >
          <div className="space-y-4 bg-slate-50 p-5 sm:p-6">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Trigger · OpenWA incoming message
              </p>
              <p className="mt-1 font-medium text-slate-950">
                {branch === 'yes'
                  ? '“Where is my order ORD-4821?”'
                  : '“I need a GST invoice correction from billing.”'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-300 bg-white p-3.5 text-sm">
              <div className="flex items-center gap-2 font-semibold text-slate-950">
                <GitBranch className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                Condition: Matches order tracking intent?
              </div>
              <p className="mt-1 font-mono text-xs text-slate-500">
                rule: order_status OR /\bORD-\d+\b/
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <WorkflowPath d="M 110 0 C 110 28, 110 34, 110 62" active={branch === 'yes'} strokeColor="#059669" />
                <div
                  className={cn(
                    'rounded-xl border p-3.5 text-sm transition-opacity',
                    branch === 'yes'
                      ? 'border-emerald-400 bg-emerald-50/70 text-slate-950'
                      : 'border-slate-200 bg-white/60 text-slate-400 opacity-60'
                  )}
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                    Yes branch
                  </p>
                  <p className="mt-1 font-medium">Run lookup_order &amp; reply</p>
                </div>
              </div>

              <div className="space-y-2">
                <WorkflowPath d="M 110 0 C 110 28, 110 34, 110 62" active={branch === 'no'} strokeColor="#0f172a" />
                <div
                  className={cn(
                    'rounded-xl border p-3.5 text-sm transition-opacity',
                    branch === 'no'
                      ? 'border-slate-900 bg-white text-slate-950 shadow-sm'
                      : 'border-slate-200 bg-white/60 text-slate-400 opacity-60'
                  )}
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                    No branch
                  </p>
                  <p className="mt-1 font-medium">Route to human handoff</p>
                </div>
              </div>
            </div>
          </div>
        </ProductWindow>
      </div>
    </div>
  )
}

const GUARDRAIL_TESTS = [
  {
    id: 'allowed',
    label: 'Order inquiry',
    message: '“Where is my order ORD-4821?”',
    badge: 'Allowed · Scope verified',
    badgeTone: 'emerald' as const,
    summary: 'Matches configured business context (order tracking). Continues to lookup_order workflow.',
  },
  {
    id: 'blocked',
    label: 'Blocked keyword',
    message: '“Can you send a bulk promo blast to 500 numbers?”',
    badge: 'Blocked by guardrail',
    badgeTone: 'amber' as const,
    summary: 'Blocked keyword / policy rule triggered before any automated reply or action runs.',
  },
  {
    id: 'handoff',
    label: 'Needs human',
    message: '“I need a refund on last week’s invoice.”',
    badge: 'Escalated · Staff handoff',
    badgeTone: 'blue' as const,
    summary: 'Automation pauses cleanly and notifies a human operator in the workspace inbox.',
  },
]

/** Scene 3: Interactive business context, blocked keywords, and human handoff controls. */
export function GuardrailsScene() {
  const [selectedIdx, setSelectedIdx] = useState(0)
  const current = GUARDRAIL_TESTS[selectedIdx]

  return (
    <div className="grid items-center gap-10 lg:grid-cols-12">
      <div className="order-2 min-w-0 lg:order-1 lg:col-span-7">
        <ProductWindow
          title="parent-guard · workspace-controls"
          badge={current.badge}
          badgeTone={current.badgeTone}
        >
          <div className="space-y-3 bg-slate-50 p-5 sm:p-6">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <Shield className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                Incoming test check
              </div>
              <p className="mt-2 text-sm font-semibold text-slate-950">{current.message}</p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{current.summary}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div
                className={cn(
                  'rounded-xl border p-3.5 text-xs transition-all',
                  current.id === 'allowed'
                    ? 'border-emerald-300 bg-emerald-50/90 ring-2 ring-emerald-500/15'
                    : 'border-slate-200 bg-white opacity-70'
                )}
              >
                <p className="font-semibold text-emerald-900">Allowed · Business context</p>
                <p className="mt-1 text-emerald-800">Verified against workspace rules → continues to workflow.</p>
              </div>
              <div
                className={cn(
                  'rounded-xl border p-3.5 text-xs transition-all',
                  current.id !== 'allowed'
                    ? 'border-amber-300 bg-amber-50 ring-2 ring-amber-500/15'
                    : 'border-slate-200 bg-white opacity-70'
                )}
              >
                <p className="font-semibold text-amber-900 flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" /> Guardrail / Human handoff
                </p>
                <p className="mt-1 text-amber-800">Blocks unsafe requests or pauses automation for a person.</p>
              </div>
            </div>
          </div>
        </ProductWindow>
      </div>

      <div className="order-1 min-w-0 space-y-4 lg:order-2 lg:col-span-5">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
          02 · Business context &amp; guardrails
        </p>
        <h2 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
          Explicit product controls—not blind AI auto-replies.
        </h2>
        <p className="text-base leading-relaxed text-slate-600">
          Define your business context, blocked keywords, and human-handoff triggers in one place. Test how the Parent Guard evaluates messages before a workflow sends anything.
        </p>
        <div className="flex flex-wrap gap-2 pt-1" role="group" aria-label="Test guardrail cases">
          {GUARDRAIL_TESTS.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={cn(
                'min-h-[36px] whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-all',
                selectedIdx === idx
                  ? 'bg-slate-950 text-white ring-2 ring-slate-900/20'
                  : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Scene 4: ChatGPT & Gemini MCP OAuth flow (registration required first). */
export function McpOAuthScene() {
  const [copied, setCopied] = useState(false)

  const copyUrl = () => {
    navigator.clipboard?.writeText(MCP_SERVER_URL)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }

  return (
    <div className="grid items-center gap-10 lg:grid-cols-12">
      <div className="min-w-0 space-y-5 lg:col-span-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            ChatGPT &amp; Gemini MCP
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-white">
            <ChatGPTLogo className="h-3.5 w-3.5 text-emerald-300" /> ChatGPT
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-white">
            <GeminiLogo className="h-3.5 w-3.5" /> Gemini
          </span>
        </div>

        <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Connect ChatGPT or Gemini after registering your workspace.
        </h2>
        <p className="text-base leading-relaxed text-slate-300">
          Only registered IntraFlow users can authorize AI connectors. Complete OAuth 2.1 PKCE consent, let your assistant draft and test workflows, and keep final activation in your hands.
        </p>

        <ol className="space-y-2.5 text-sm text-slate-200">
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            <span><strong>1. Register first:</strong> Create your IntraFlow workspace before connecting MCP.</span>
          </li>
          <li className="flex items-start gap-2.5">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            <span><strong>2. OAuth 2.1 PKCE consent:</strong> Authorize using a matching email or your IntraFlow login credentials.</span>
          </li>
          <li className="flex items-start gap-2.5">
            <Play className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            <span><strong>3. Draft, test, then approve:</strong> Assistants save drafts and run tests; you decide when a workflow goes live.</span>
          </li>
        </ol>

        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            href="/signup?plan=starter"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-500 px-5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400"
          >
            Register to Connect MCP
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/demo"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/20 px-5 text-sm font-semibold text-white hover:bg-white/10"
          >
            Try Interactive AI Builder Demo
          </Link>
        </div>
      </div>

      <div className="min-w-0 space-y-4 rounded-2xl border border-white/10 bg-white/[0.04] p-6 lg:col-span-6">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
            OAuth MCP Server URL
          </span>
          <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
            PKCE S256
          </span>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-zinc-950 p-2.5 pl-3.5">
          <span className="min-w-0 flex-1 break-all font-mono text-sm text-emerald-300">
            {MCP_SERVER_URL}
          </span>
          <button
            type="button"
            onClick={copyUrl}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>

        <div className="rounded-xl border border-white/10 bg-zinc-950/70 p-4 font-mono text-xs text-slate-300 space-y-1.5">
          <p className="text-slate-400"># Example prompt after OAuth consent:</p>
          <p className="text-white">
            &ldquo;Use IntraFlow MCP to check my OpenWA session, build an order-tracking &amp; support workflow, and test it.&rdquo;
          </p>
        </div>
      </div>
    </div>
  )
}

const DRAFT_TEST_STEPS: TraceStepItem[] = [
  { id: 'dt1', name: 'Draft workflow loaded', detail: 'Order & Support Router (v1 · Draft)', status: 'passed', durationMs: 8 },
  { id: 'dt2', name: 'Sample message sent', detail: '“Where is ORD-4821?” (Test mode)', status: 'passed', durationMs: 14 },
  { id: 'dt3', name: 'Branch & tool verified', detail: 'lookup_order returned Packed · Dispatch today', status: 'passed', durationMs: 142 },
]

/** Scene 6 & 7: Draft -> Test -> Approve lifecycle + Clickable Inbox & Operations telemetry. */
export function TestAndInboxScene() {
  const [tested, setTested] = useState(true)
  const [selectedChat, setSelectedChat] = useState<'manish' | 'priya'>('manish')

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <ProductWindow
        title="workflow-lifecycle · draft-to-activate"
        badge={tested ? 'Test passed' : 'Draft'}
        badgeTone={tested ? 'emerald' : 'amber'}
      >
        <div className="space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                04 · Test before going live
              </p>
              <h3 className="mt-1 text-xl font-semibold text-slate-950">
                Draft → Test → Approve → Activate
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setTested((prev) => !prev)}
              className="min-h-[36px] shrink-0 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              {tested ? 'Reset to Draft' : 'Run branch test'}
            </button>
          </div>

          <TraceSequence steps={DRAFT_TEST_STEPS} visibleCount={tested ? 3 : 1} />

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
            <span className="text-slate-600">
              {tested
                ? 'Test passed. Ready for manual activation when you approve.'
                : 'Run a sample message to verify every reached node.'}
            </span>
            <span
              className={cn(
                'shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 font-semibold',
                tested ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
              )}
            >
              {tested ? 'Ready to activate' : 'Activate locked'}
            </span>
          </div>
        </div>
      </ProductWindow>

      <ProductWindow title="intraflow.in/dashboard/conversations" badge="Inbox & Traces">
        <div className="space-y-4 p-5 sm:p-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              05 · Inbox &amp; operations
            </p>
            <h3 className="mt-1 text-xl font-semibold text-slate-950">
              Every WhatsApp reply linked to its execution trace
            </h3>
          </div>

          <div className="space-y-2.5 text-sm">
            <button
              type="button"
              onClick={() => setSelectedChat('manish')}
              className={cn(
                'flex w-full items-center justify-between rounded-xl border p-3 text-left transition-all',
                selectedChat === 'manish'
                  ? 'border-emerald-400 bg-emerald-50/60 ring-2 ring-emerald-500/15'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              )}
            >
              <div className="flex items-center gap-2.5">
                <Inbox className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-slate-950">Manish Traders (Sample)</p>
                  <p className="text-xs text-slate-500">Catalog_Quote.pdf · Delivered ✓✓</p>
                </div>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                Trace #4821
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedChat('priya')}
              className={cn(
                'flex w-full items-center justify-between rounded-xl border p-3 text-left transition-all',
                selectedChat === 'priya'
                  ? 'border-amber-400 bg-amber-50/60 ring-2 ring-amber-500/15'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              )}
            >
              <div className="flex items-center gap-2.5">
                <UserCheck className="h-4 w-4 text-amber-600" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-slate-950">Priya Nair (Sample)</p>
                  <p className="text-xs text-slate-500">Refund inquiry · Handed off to team</p>
                </div>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                Handoff
              </span>
            </button>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold uppercase tracking-wider text-slate-600">
                  Agent Glass-Box Inspector
                </span>
                <span className="font-mono text-[11px] text-emerald-700">
                  {selectedChat === 'manish' ? '320ms' : '180ms'}
                </span>
              </div>
              <p className="text-slate-700">
                <strong>Thought:</strong>{' '}
                {selectedChat === 'manish' ? (
                  <>
                    Matched <code className="font-mono text-slate-900">\bORD-\d+\b</code> → YES branch · Sent PDF
                  </>
                ) : (
                  <>
                    Matched <code className="font-mono text-slate-900">refund</code> → NO branch · Paused bot for staff
                  </>
                )}
              </p>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-slate-600">
            Click any conversation above to inspect its linked execution trace, delivery state, and agent reasoning.
          </p>
        </div>
      </ProductWindow>
    </div>
  )
}
