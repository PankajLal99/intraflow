'use client'

import Link from 'next/link'
import { useState } from 'react'
import axios from 'axios'
import {
  AlertCircle,
  AlertTriangle,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  GitBranch,
  Globe,
  Lightbulb,
  Loader2,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface CommandStep {
  step: string
  status: string
  group_id?: string
  invite_link?: string
  error?: string
}

interface CommandConflict {
  severity: string
  source: string
  title: string
  detail: string
}

interface OpenApiMatch {
  method: string
  path: string
  summary: string
  tags?: string[]
}

interface CommandPlan {
  method: string
  path: string
  summary?: string
  params?: Record<string, unknown>
  json_body?: Record<string, unknown> | null
}

interface GroupRule {
  group_id: string
  group_name: string
  invite_link?: string
  event: string
  phones: string[]
  enabled?: boolean
}

interface FeatureRequestResult {
  id: string
  prompt: string
  feasible: boolean
  proposed_solution: string
  status: string
  created_at: string
}

interface CommandResponse {
  intent: string
  reply: string
  steps?: CommandStep[]
  conflicts?: CommandConflict[]
  workflows_checked?: number
  plan?: CommandPlan
  openapi_matches?: OpenApiMatch[]
  result?: unknown
  rule?: GroupRule
  invites?: { phone: string; sent: boolean; error?: string; reason?: string }[]
  automations?: GroupRule[]
  live_groups?: Record<string, unknown>[]
  feature_request?: FeatureRequestResult
}

const EXAMPLES = [
  'Create group Staff Attendance with 919009747829, 918305486161 and always send attendance check-in and check-out there',
  'List my WhatsApp message templates',
  'Check my WhatsApp business profile',
  'Show my groups',
  'Send daily GST invoice summary to my CA at 9 PM',
]

function methodBadgeClass(method: string) {
  switch ((method || '').toUpperCase()) {
    case 'GET':
      return 'bg-sky-100 text-sky-800 border-sky-200'
    case 'POST':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200'
    case 'PUT':
    case 'PATCH':
      return 'bg-amber-100 text-amber-800 border-amber-200'
    case 'DELETE':
      return 'bg-rose-100 text-rose-800 border-rose-200'
    default:
      return 'bg-gray-100 text-gray-800 border-gray-200'
  }
}

export default function CommandBar() {
  const [prompt, setPrompt] = useState('')
  const [lastPrompt, setLastPrompt] = useState('')
  const [previewOnly, setPreviewOnly] = useState(false)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<CommandResponse | null>(null)
  const [error, setError] = useState('')
  const [showOpenApi, setShowOpenApi] = useState(false)
  const [copiedKey, setCopiedKey] = useState('')

  const copyText = (key: string, value: string) => {
    navigator.clipboard?.writeText(value)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(''), 1500)
  }

  const runCommand = async (text?: string, overrideExecute?: boolean) => {
    const q = (text ?? prompt).trim()
    if (!q || loading) return
    setLoading(true)
    setError('')
    setLastPrompt(q)
    try {
      const token = localStorage.getItem('token')
      const execute = overrideExecute !== undefined ? overrideExecute : !previewOnly
      const resp = await axios.post(
        `${API}/api/v1/ai/command`,
        { prompt: q, execute },
        { headers: { Authorization: `Bearer ${token}` } },
      )
      setResult(resp.data)
      setShowOpenApi(false)
      if (!text && overrideExecute === undefined) setPrompt('')
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not run AI command.')
    } finally {
      setLoading(false)
    }
  }

  const hasBlockingError = Boolean(result?.conflicts?.some((c) => c.severity === 'error'))
  const wasPreview = Boolean(result?.steps?.some((s) => s.status === 'preview'))
  const cleanReply = result?.reply
    ? result.reply
        .replace(/⚠️ Pre-Implementation Conflict & Problem Check:[\s\S]*?(?:\n\n|$)/g, '')
        .replace(/```json[\s\S]*?```/g, '')
        .trim()
    : ''

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      {/* Header */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-gray-800">
          <Sparkles className="h-4 w-4 text-emerald-600" />
          <span>IntraFlow AI Command Bar</span>
          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
            Agentic · Conflict-Aware · All WhatsApp Ops
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/dashboard/ai"
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
          >
            Open Full AI Chat
            <ExternalLink className="h-3 w-3" />
          </Link>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100">
          <input
            type="checkbox"
            checked={previewOnly}
            onChange={(e) => setPreviewOnly(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
          />
          <span>Dry-Run Preview First</span>
        </label>
        </div>
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          runCommand()
        }}
        className="flex items-center gap-2 rounded-xl border border-gray-300 bg-gray-50 px-3 py-2 focus-within:border-emerald-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-emerald-100"
      >
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ask anything or run any WhatsApp operation (groups, templates, flows, profile, attendance, or new feature ideas)..."
          className="w-full bg-transparent text-sm text-gray-900 placeholder-gray-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !prompt.trim()}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white transition hover:bg-emerald-700 disabled:opacity-40"
          title="Run command"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
        </button>
      </form>

      {/* Example Chips */}
      <div className="mt-2.5 flex flex-wrap gap-2">
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            type="button"
            onClick={() => {
              setPrompt(ex)
              runCommand(ex)
            }}
            className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-xs text-gray-600 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800"
          >
            {ex}
          </button>
        ))}
      </div>

      {error && (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="mt-4 space-y-3 rounded-2xl border border-gray-200 bg-gray-50/70 p-4 text-sm text-gray-800">
          {/* Status & Metadata Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 pb-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-gray-900 px-2 py-0.5 text-xs font-medium text-white">
                {result.intent}
              </span>
              {typeof result.workflows_checked === 'number' && (
                <span className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2.5 py-0.5 text-xs text-gray-600">
                  <GitBranch className="h-3 w-3 text-gray-500" />
                  {result.workflows_checked} workflow{result.workflows_checked === 1 ? '' : 's'} checked
                </span>
              )}
              {(!result.conflicts || result.conflicts.length === 0) && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                  <ShieldCheck className="h-3 w-3" />
                  No conflicts detected
                </span>
              )}
            </div>

            {wasPreview && !hasBlockingError && lastPrompt && (
              <button
                type="button"
                disabled={loading}
                onClick={() => runCommand(lastPrompt, true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-medium text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
              >
                <Play className="h-3 w-3" />
                Execute Live
              </button>
            )}
          </div>

          {/* Pre-Implementation Conflict & Problem Check */}
          {result.conflicts && result.conflicts.length > 0 && (
            <div
              className={`space-y-2 rounded-xl border p-3 text-xs ${
                hasBlockingError
                  ? 'border-rose-200 bg-rose-50 text-rose-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <div className="flex items-center gap-1.5 font-semibold">
                {hasBlockingError ? (
                  <ShieldAlert className="h-4 w-4 text-rose-600" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                )}
                <span>
                  Pre-Implementation Conflict &amp; Problem Check ({result.conflicts.length})
                </span>
              </div>
              <div className="space-y-1.5">
                {result.conflicts.map((c, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-black/5 bg-white/80 px-2.5 py-2"
                  >
                    <div className="flex items-center gap-1.5 font-semibold">
                      <span className="rounded bg-black/5 px-1.5 py-0.5 text-[10px] uppercase tracking-wide">
                        {c.source}
                      </span>
                      <span>{c.title}</span>
                    </div>
                    <p className="mt-0.5 text-gray-700">{c.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Main Reply */}
          {cleanReply && (
            <div className="rounded-xl border border-gray-200 bg-white p-3.5 whitespace-pre-wrap leading-relaxed text-gray-800">
              {cleanReply}
            </div>
          )}

          {/* Dynamic Meta OpenAPI Plan Card */}
          {result.plan && (
            <div className="rounded-xl border border-sky-200 bg-white p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Globe className="h-4 w-4 text-sky-600" />
                  <span className="text-xs font-semibold uppercase tracking-wide text-sky-900">
                    Meta Graph API Operation
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded border px-2 py-0.5 text-xs font-bold ${methodBadgeClass(
                      result.plan.method,
                    )}`}
                  >
                    {result.plan.method}
                  </span>
                  <code className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-800">
                    {result.plan.path}
                  </code>
                </div>
              </div>
              {result.plan.summary && (
                <p className="text-xs text-gray-600">{result.plan.summary}</p>
              )}

              {result.openapi_matches && result.openapi_matches.length > 0 && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowOpenApi((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:text-sky-900"
                  >
                    {showOpenApi ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                    {showOpenApi ? 'Hide' : 'View'} matched OpenAPI v23.0 endpoints (
                    {result.openapi_matches.length})
                  </button>
                  {showOpenApi && (
                    <div className="mt-2 space-y-1.5">
                      {result.openapi_matches.map((m, idx) => (
                        <div
                          key={idx}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-100 bg-gray-50 px-2.5 py-1.5 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${methodBadgeClass(
                                m.method,
                              )}`}
                            >
                              {m.method}
                            </span>
                            <code className="text-gray-800">{m.path}</code>
                          </div>
                          <span className="text-gray-500">{m.summary}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Group & Attendance Rule Card */}
          {result.rule && (
            <div className="rounded-xl border border-emerald-200 bg-white p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-emerald-600" />
                  <span className="font-semibold text-gray-900">{result.rule.group_name}</span>
                  <code className="rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-600">
                    {result.rule.group_id}
                  </code>
                </div>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                  {result.rule.event}
                </span>
              </div>
              {result.rule.invite_link && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <a
                    href={result.rule.invite_link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    {result.rule.invite_link}
                  </a>
                  <button
                    type="button"
                    onClick={() => copyText('invite', result.rule!.invite_link!)}
                    className="inline-flex items-center gap-1 rounded border border-gray-200 px-1.5 py-0.5 text-gray-600 hover:bg-gray-50"
                  >
                    <Copy className="h-3 w-3" />
                    {copiedKey === 'invite' ? 'Copied' : 'Copy'}
                  </button>
                </div>
              )}
              {result.invites && result.invites.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {result.invites.map((inv, idx) => (
                    <span
                      key={idx}
                      className={`rounded-full px-2 py-0.5 text-xs ${
                        inv.sent
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {inv.phone}: {inv.sent ? 'invite sent' : inv.reason || inv.error || 'skipped'}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Group Automations List */}
          {result.automations && (
            <div className="rounded-xl border border-gray-200 bg-white p-3.5 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-gray-600">
                Configured Group Automations ({result.automations.length})
              </div>
              {result.automations.length === 0 ? (
                <p className="text-xs text-gray-500">No group automations configured yet.</p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {result.automations.map((auto, idx) => (
                    <div
                      key={`${auto.group_id}-${idx}`}
                      className="rounded-lg border border-gray-200 bg-gray-50 p-2.5 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-gray-900">{auto.group_name}</span>
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                          {auto.event}
                        </span>
                      </div>
                      <div className="text-gray-500 truncate">{auto.group_id}</div>
                      {auto.phones?.length > 0 && (
                        <div className="text-gray-600">Members: {auto.phones.join(', ')}</div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Feature Request & Proposed Solution Card */}
          {result.feature_request && (
            <div className="rounded-xl border border-violet-200 bg-white p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-violet-900">
                  <Lightbulb className="h-4 w-4 text-violet-600" />
                  <span>Logged to Platform Admin &amp; Database</span>
                </div>
                <div className="flex items-center gap-1.5 text-xs">
                  <span
                    className={`rounded-full px-2 py-0.5 font-medium ${
                      result.feature_request.feasible
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {result.feature_request.feasible ? 'Feasible' : 'Needs Review'}
                  </span>
                  <span className="rounded-full bg-violet-100 px-2 py-0.5 font-medium capitalize text-violet-800">
                    {result.feature_request.status}
                  </span>
                </div>
              </div>
              <div className="rounded-lg border border-violet-100 bg-violet-50/50 p-2.5 text-xs text-gray-800">
                <span className="font-semibold">Proposed Solution: </span>
                {result.feature_request.proposed_solution}
              </div>
            </div>
          )}

          {/* Live JSON / API Result Card */}
          {result.result !== undefined && result.result !== null && (
            <div className="rounded-xl border border-gray-200 bg-white p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-gray-600">
                  Execution Result
                </span>
                <button
                  type="button"
                  onClick={() => copyText('json', JSON.stringify(result.result, null, 2))}
                  className="inline-flex items-center gap-1 rounded border border-gray-200 px-2 py-0.5 text-xs text-gray-600 hover:bg-gray-50"
                >
                  <Copy className="h-3 w-3" />
                  {copiedKey === 'json' ? 'Copied JSON' : 'Copy JSON'}
                </button>
              </div>
              <pre className="max-h-64 overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">
                {JSON.stringify(result.result, null, 2)}
              </pre>
            </div>
          )}

          {/* Execution Steps Strip */}
          {result.steps && result.steps.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {result.steps.map((s, idx) => (
                <span
                  key={`${s.step}-${idx}`}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    s.status === 'ok'
                      ? 'bg-emerald-100 text-emerald-800'
                      : s.status === 'preview'
                        ? 'bg-sky-100 text-sky-800'
                        : s.status === 'blocked' || s.status === 'error'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  <CheckCircle2 className="h-3 w-3" />
                  {s.step}: {s.status}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
