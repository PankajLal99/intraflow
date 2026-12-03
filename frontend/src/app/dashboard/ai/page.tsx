'use client'

import { useEffect, useRef, useState } from 'react'
import axios from 'axios'
import {
  AlertTriangle,
  ArrowUp,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  GitBranch,
  Globe,
  Lightbulb,
  Loader2,
  MessageSquarePlus,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  Workflow as WorkflowIcon,
  XCircle,
} from 'lucide-react'
import Link from 'next/link'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface SessionSummary {
  id: string
  title: string
  user_email: string
  message_count: number
  created_at: string
  updated_at: string
}

interface TestCheck {
  name: string
  status: 'pass' | 'warn' | 'fail' | string
  detail: string
}

interface TestReport {
  passed: number
  total: number
  checks: TestCheck[]
}

interface LiveStep {
  step: string
  status: 'running' | 'ok' | 'warn' | 'error' | string
  label: string
}

interface WorkflowResult {
  id?: string
  name: string
  description?: string
  status: string
  nodes_count: number
  edges_count: number
  definition?: {
    nodes?: { id: string; type: string; data?: { label?: string } }[]
  }
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  intent?: string
  created_at?: string
  steps?: { step: string; status: string; error?: string }[]
  conflicts?: { severity: string; source: string; title: string; detail: string }[]
  workflows_checked?: number
  plan?: { method: string; path: string; summary?: string }
  openapi_matches?: { method: string; path: string; summary: string }[]
  result?: unknown
  rule?: { group_id: string; group_name: string; invite_link?: string; event: string; phones: string[] }
  workflow?: WorkflowResult
  feature_request?: { id: string; feasible: boolean; proposed_solution: string; status: string }
  test_report?: TestReport
  langgraph_trace?: { node: string; status: string; detail: string }[]
  rules_applied?: string[]
}

const STARTER_PROMPTS = [
  'Create a WhatsApp workflow for order confirmation and delivery updates',
  'Create group Staff Attendance with 919009747829, 918305486161 and always send attendance check-in and check-out there',
  'List my WhatsApp message templates',
  'Check my WhatsApp business profile',
  'Send daily GST invoice summary to my CA at 9 PM',
]

export default function AIChatWorkspacePage() {
  const [sessions, setSessions] = useState<SessionSummary[]>([])
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [previewOnly, setPreviewOnly] = useState(false)
  const [loading, setLoading] = useState(false)
  const [liveSteps, setLiveSteps] = useState<LiveStep[]>([])
  const [loadingSessions, setLoadingSessions] = useState(true)
  const [expandedDetails, setExpandedDetails] = useState<Record<string, boolean>>({})
  const [error, setError] = useState('')
  const bottomRef = useRef<HTMLDivElement | null>(null)

  const authHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem('token')}`,
  })

  const fetchSessions = async (selectId?: string) => {
    try {
      const resp = await axios.get(`${API}/api/v1/ai/sessions`, { headers: authHeaders() })
      const items: SessionSummary[] = resp.data?.items || []
      setSessions(items)
      if (selectId) {
        setActiveSessionId(selectId)
      } else if (!activeSessionId && items.length > 0) {
        await loadSession(items[0].id)
      }
    } catch {
      // ignore initial empty state error
    } finally {
      setLoadingSessions(false)
    }
  }

  const loadSession = async (sessionId: string) => {
    setActiveSessionId(sessionId)
    setError('')
    try {
      const resp = await axios.get(`${API}/api/v1/ai/sessions/${sessionId}`, {
        headers: authHeaders(),
      })
      setMessages(resp.data?.messages || [])
    } catch {
      setError('Could not load session history.')
    }
  }

  const startNewChat = () => {
    setActiveSessionId(null)
    setMessages([])
    setError('')
  }

  const deleteSession = async (sessionId: string) => {
    try {
      await axios.delete(`${API}/api/v1/ai/sessions/${sessionId}`, { headers: authHeaders() })
      const next = sessions.filter((s) => s.id !== sessionId)
      setSessions(next)
      if (activeSessionId === sessionId) {
        if (next.length > 0) {
          await loadSession(next[0].id)
        } else {
          startNewChat()
        }
      }
    } catch {
      setError('Could not delete session.')
    }
  }

  useEffect(() => {
    fetchSessions()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  const sendMessage = async (text?: string, overrideExecute?: boolean) => {
    const prompt = (text ?? input).trim()
    if (!prompt || loading) return
    setLoading(true)
    setLiveSteps([])
    setError('')
    if (!text) setInput('')

    const tempUserMsg: ChatMessage = {
      id: `temp-user-${Date.now()}`,
      role: 'user',
      content: prompt,
      created_at: new Date().toISOString(),
    }
    setMessages((prev) => [...prev, tempUserMsg])

    try {
      const execute = overrideExecute !== undefined ? overrideExecute : !previewOnly
      const token = localStorage.getItem('token')
      const response = await fetch(`${API}/api/v1/ai/command/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          prompt,
          execute,
          session_id: activeSessionId,
        }),
      })

      if (!response.ok || !response.body) {
        throw new Error(`Request failed (${response.status})`)
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let finalSid = activeSessionId

      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const parts = buffer.split('\n\n')
        buffer = parts.pop() || ''

        for (const part of parts) {
          const line = part.trim()
          if (!line.startsWith('data:')) continue
          const jsonStr = line.slice(5).trim()
          if (!jsonStr) continue
          const evt = JSON.parse(jsonStr)
          if (evt.type === 'step') {
            setLiveSteps((prev) => {
              const idx = prev.findIndex((s) => s.step === evt.step)
              const nextItem: LiveStep = { step: evt.step, status: evt.status, label: evt.label }
              if (idx >= 0) {
                const copy = [...prev]
                copy[idx] = nextItem
                return copy
              }
              return [...prev, nextItem]
            })
          } else if (evt.type === 'done' && evt.data) {
            finalSid = evt.data.session_id || activeSessionId
          } else if (evt.type === 'error') {
            throw new Error(evt.detail || 'Streaming command failed')
          }
        }
      }

      if (finalSid) {
        await fetchSessions(finalSid)
        await loadSession(finalSid)
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to execute AI command.')
    } finally {
      setLoading(false)
      setLiveSteps([])
    }
  }

  const activeSession = sessions.find((s) => s.id === activeSessionId)

  return (
    <div className="flex h-[calc(100vh-7.5rem)] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      {/* Left Sidebar: ChatGPT-style Session History */}
      <aside className="flex w-72 shrink-0 flex-col border-r border-gray-200 bg-slate-950 text-slate-100">
        <div className="p-3 border-b border-slate-800">
          <button
            type="button"
            onClick={startNewChat}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800"
          >
            <MessageSquarePlus className="h-4 w-4 text-emerald-400" />
            New AI Chat
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Session History ({sessions.length})
          </div>
          {loadingSessions ? (
            <div className="flex items-center gap-2 px-3 py-4 text-xs text-slate-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Loading sessions...
            </div>
          ) : sessions.length === 0 ? (
            <p className="px-3 py-4 text-xs text-slate-400">
              No saved sessions yet. Start a conversation on the right.
            </p>
          ) : (
            sessions.map((s) => (
              <div
                key={s.id}
                onClick={() => loadSession(s.id)}
                className={`group flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs transition ${
                  activeSessionId === s.id
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{s.title}</div>
                  <div className="mt-0.5 text-[10px] text-slate-400">
                    {s.message_count} msgs · {new Date(s.updated_at).toLocaleString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    deleteSession(s.id)
                  }}
                  title="Delete session"
                  className="rounded p-1 text-slate-500 opacity-0 transition hover:bg-slate-700 hover:text-rose-400 group-hover:opacity-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Main ChatGPT Canvas */}
      <div className="flex flex-1 flex-col bg-white">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-5 py-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-600" />
            <h1 className="text-sm font-semibold text-gray-900 truncate max-w-md">
              {activeSession ? activeSession.title : 'IntraFlow AI Command Workspace'}
            </h1>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100">
            <input
              type="checkbox"
              checked={previewOnly}
              onChange={(e) => setPreviewOnly(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-gray-300 text-emerald-600"
            />
            Dry-Run Preview First
          </label>
        </header>

        {/* Scrollable Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
          <div className="mx-auto max-w-3xl space-y-6">
            {messages.length === 0 ? (
              <div className="py-12 text-center space-y-5">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                  <Bot className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">
                    What can IntraFlow automate for you?
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Every command checks existing workflows for clashes, grounds against Meta OpenAPI v23.0, runs AI self-tests, and saves full history.
                  </p>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 text-left">
                  {STARTER_PROMPTS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => sendMessage(p)}
                      className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700 transition hover:border-emerald-300 hover:bg-emerald-50"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m, idx) =>
                m.role === 'user' ? (
                  <div key={m.id} className="flex justify-end">
                    <div className="max-w-[80%] rounded-2xl bg-slate-900 px-4 py-2.5 text-sm text-white shadow-sm">
                      {m.content}
                    </div>
                  </div>
                ) : (
                  <div key={m.id} className="flex items-start gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-3 rounded-2xl border border-gray-200 bg-white p-4 text-sm text-gray-800 shadow-sm">
                      {/* Conflicts (always visible if any) */}
                      {m.conflicts && m.conflicts.length > 0 && (
                        <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                          <div className="flex items-center gap-1.5 font-semibold">
                            {m.conflicts.some((c) => c.severity === 'error') ? (
                              <ShieldAlert className="h-4 w-4 text-rose-600" />
                            ) : (
                              <AlertTriangle className="h-4 w-4 text-amber-600" />
                            )}
                            Pre-Implementation Conflict Check ({m.conflicts.length})
                          </div>
                          {m.conflicts.map((c, cIdx) => (
                            <div key={cIdx} className="rounded bg-white/80 px-2.5 py-1.5">
                              <span className="font-semibold">[{c.source}] {c.title}:</span> {c.detail}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Human-Readable Reply First */}
                      <div className="whitespace-pre-wrap leading-relaxed text-gray-900">
                        {m.content
                          .replace(/⚠️ Pre-Implementation Conflict & Problem Check:[\s\S]*?(?:\n\n|$)/g, '')
                          .replace(/```json[\s\S]*?```/g, '')
                          .trim()}
                      </div>

                      {/* Key Actionable Cards (Group / Workflow / Feature Request) */}
                      {m.rule && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 text-xs space-y-1">
                          <div className="flex items-center gap-2 font-semibold text-emerald-900">
                            <Users className="h-3.5 w-3.5 text-emerald-600" />
                            <span>{m.rule.group_name}</span>
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px]">{m.rule.event}</span>
                          </div>
                          {m.rule.invite_link && (
                            <a href={m.rule.invite_link} target="_blank" rel="noreferrer" className="text-emerald-700 underline">
                              {m.rule.invite_link}
                            </a>
                          )}
                        </div>
                      )}

                      {m.feature_request && (
                        <div className="rounded-xl border border-violet-200 bg-violet-50/40 p-3 text-xs space-y-1">
                          <div className="flex items-center gap-1.5 font-semibold text-violet-900">
                            <Lightbulb className="h-3.5 w-3.5 text-violet-600" />
                            Logged Feature Request ({m.feature_request.status})
                          </div>
                          <p className="text-gray-700">{m.feature_request.proposed_solution}</p>
                        </div>
                      )}

                      {m.workflow && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 text-xs space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 font-semibold text-emerald-950">
                              <WorkflowIcon className="h-4 w-4 text-emerald-600" />
                              <span>{m.workflow.name}</span>
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] uppercase text-emerald-800">
                                {m.workflow.status}
                              </span>
                            </div>
                            <Link href="/dashboard/workflows" className="font-medium text-emerald-700 hover:underline">
                              Open Workflows →
                            </Link>
                          </div>
                          {m.workflow.definition?.nodes && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {m.workflow.definition.nodes.map((n, nIdx) => (
                                <span
                                  key={n.id || nIdx}
                                  className="rounded-md border border-gray-200 bg-white px-2 py-0.5 text-[11px] text-gray-700"
                                >
                                  {nIdx + 1}. {n.data?.label || n.type} ({n.type})
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Compact Footer + Expandable Technical Details */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-2">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedDetails((prev) => ({ ...prev, [m.id]: !prev[m.id] }))
                          }
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-900 transition"
                        >
                          {expandedDetails[m.id] ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {expandedDetails[m.id] ? 'Hide' : 'Show'} steps, API details &amp; AI tests
                            {m.test_report ? ` (${m.test_report.passed}/${m.test_report.total} passed)` : ''}
                          </span>
                        </button>

                        {m.steps?.some((s) => s.status === 'preview') &&
                          !m.conflicts?.some((c) => c.severity === 'error') &&
                          idx > 0 && (
                            <button
                              type="button"
                              onClick={() => sendMessage(messages[idx - 1]?.content, true)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                            >
                              <Play className="h-3 w-3" />
                              Execute Live
                            </button>
                          )}
                      </div>

                      {expandedDetails[m.id] && (
                        <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50/70 p-3">
                          <div className="flex flex-wrap items-center gap-2">
                            {m.intent && (
                              <span className="rounded bg-gray-900 px-2 py-0.5 text-xs font-medium text-white">
                                {m.intent}
                              </span>
                            )}
                            {typeof m.workflows_checked === 'number' && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2 py-0.5 text-xs text-gray-600">
                                <GitBranch className="h-3 w-3" />
                                {m.workflows_checked} workflows checked
                              </span>
                            )}
                            {(!m.conflicts || m.conflicts.length === 0) && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
                                <ShieldCheck className="h-3 w-3" />
                                No clashes
                              </span>
                            )}
                          </div>

                          {m.plan && (
                            <div className="rounded-lg border border-sky-200 bg-white p-2.5 text-xs space-y-1">
                              <div className="flex items-center gap-2 font-semibold text-sky-900">
                                <Globe className="h-3.5 w-3.5 text-sky-600" />
                                <span>{m.plan.method}</span>
                                <code className="rounded bg-gray-100 px-1.5 py-0.5 text-gray-800">{m.plan.path}</code>
                              </div>
                              {m.plan.summary && <p className="text-gray-600">{m.plan.summary}</p>}
                            </div>
                          )}

                          {m.result !== undefined && m.result !== null && (
                            <pre className="max-h-56 overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">
                              {JSON.stringify(m.result, null, 2)}
                            </pre>
                          )}

                          {m.steps && m.steps.length > 0 && (
                            <div className="space-y-1">
                              <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                                Steps Done
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {m.steps.map((s, sIdx) => (
                                  <span
                                    key={sIdx}
                                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                      s.status === 'ok'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : s.status === 'preview'
                                          ? 'bg-sky-100 text-sky-800'
                                          : 'bg-rose-100 text-rose-800'
                                    }`}
                                  >
                                    <CheckCircle2 className="h-3 w-3" />
                                    {s.step}: {s.status}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {m.langgraph_trace && m.langgraph_trace.length > 0 && (
                            <div className="space-y-1">
                              <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                                LangGraph Execution Path &amp; System Rules
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                {m.langgraph_trace.map((gt, gtIdx) => (
                                  <span
                                    key={gtIdx}
                                    className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-slate-700"
                                  >
                                    {gtIdx + 1}. <strong>{gt.node}</strong> ({gt.detail})
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {m.test_report && (
                            <div className="rounded-lg border border-indigo-200 bg-white p-2.5 text-xs space-y-1.5">
                              <div className="flex items-center justify-between font-semibold text-indigo-950">
                                <span className="inline-flex items-center gap-1.5">
                                  <FlaskConical className="h-3.5 w-3.5 text-indigo-600" />
                                  AI Self-Test Verification
                                </span>
                                <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-indigo-800">
                                  {m.test_report.passed}/{m.test_report.total} passed
                                </span>
                              </div>
                              <div className="space-y-1">
                                {m.test_report.checks.map((chk, chkIdx) => (
                                  <div key={chkIdx} className="flex items-start gap-2 rounded bg-gray-50 px-2 py-1">
                                    {chk.status === 'pass' ? (
                                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                    ) : chk.status === 'warn' ? (
                                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                                    ) : (
                                      <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                                    )}
                                    <div>
                                      <span className="font-semibold text-gray-800">{chk.name}:</span>{' '}
                                      <span className="text-gray-600">{chk.detail}</span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ),
              )
            )}
            {loading && (
              <div className="flex items-start gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </div>
                <div className="flex-1 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 text-xs space-y-2">
                  <div className="font-semibold text-emerald-950">
                    Processing request...
                  </div>
                  {liveSteps.length === 0 ? (
                    <div className="flex items-center gap-2 text-gray-600">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                      Connecting to IntraFlow AI Agent...
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {liveSteps.map((ls) => (
                        <div key={ls.step} className="flex items-center gap-2 rounded-lg bg-white px-2.5 py-1.5 border border-gray-200">
                          {ls.status === 'running' ? (
                            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-emerald-600" />
                          ) : ls.status === 'warn' ? (
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          )}
                          <span className="text-gray-800">{ls.label}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        </div>

        {error && (
          <div className="mx-6 mb-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            sendMessage()
          }}
          className="border-t border-gray-200 bg-white p-4"
        >
          <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-gray-300 bg-gray-50 px-3 py-2 focus-within:border-emerald-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-emerald-100">
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  sendMessage()
                }
              }}
              placeholder="Message IntraFlow AI (groups, WhatsApp templates/flows/profile, attendance, or new feature ideas)..."
              className="max-h-32 w-full resize-none bg-transparent py-1 text-sm text-gray-900 placeholder-gray-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white transition hover:bg-emerald-700 disabled:opacity-40"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
