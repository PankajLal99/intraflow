'use client'

import { useEffect, useState } from 'react'
import axios from 'axios'
import {
  Activity, ArrowRight, Bot, Brain, CheckCircle2, ChevronDown, ChevronRight,
  Cpu, Eye, MessageSquare, Play, Radio, RefreshCw, ShieldAlert, Users, Workflow, Zap,
} from 'lucide-react'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface SummaryData {
  workflows: { total: number; draft: number; active: number; paused: number }
  conversations: { total: number; steered: number; completed: number }
  messages: { inbound: number; outbound: number }
  by_workflow: { name: string; count: number }[]
  guardrails?: { total_blocked: number; by_reason: Record<string, number> }
  ai_workspace?: {
    sessions: number
    commands: number
    self_tests_passed: number
    self_tests_total: number
    pass_rate_pct: number
    feature_requests: { total: number; pending: number; planned: number; implemented: number }
  }
  executions_summary?: {
    total: number
    completed: number
    paused: number
    blocked: number
    failed: number
    templates_dispatched: number
    avg_duration_ms: number
  }
}

interface AgentMetric {
  id: string
  name: string
  type: string
  status: 'active' | 'standby'
  runs: number
  last_step: string
}

interface TraceStep {
  id: string
  type: string
  label: string
  input?: string
  thought?: string
  output?: string
  method?: string
  matched?: boolean
  agent_type?: string
  action?: string
  waiting_for_reply?: boolean
  options?: string[]
}

interface LiveRun {
  id: string
  workflow_id: string
  workflow_name: string
  status: string
  from: string
  message: string
  reply: string
  steps_count: number
  duration_ms: number | null
  started_at: string | null
  trace: TraceStep[]
}

interface LiveTelemetry {
  timestamp: string
  people_messaging: number
  active_people_15m: number
  working_agents: number
  total_agents: number
  active_workflows: number
  gateways: {
    meta_configured: boolean
    openwa_configured: boolean
    sessions: { session_id: string; phone: string; status: string }[]
  }
  agents: AgentMetric[]
  recent_runs: LiveRun[]
}

const PIPELINE_STAGES = [
  { id: 'gateway', label: 'WhatsApp Gateway', sub: 'Cloud / Web' },
  { id: 'queue', label: 'Redis Queue', sub: 'Async Worker' },
  { id: 'parent', label: 'Parent Agent', sub: 'Safety & Scope' },
  { id: 'router', label: 'AI Flow Router', sub: 'Multi-Flow Match' },
  { id: 'steps', label: 'Workflow Steps', sub: 'API / Agent / Regex' },
  { id: 'reply', label: 'Outbound Reply', sub: 'Delivered' },
]

function stepBadgeClass(type: string) {
  if (type === 'agent') return 'bg-indigo-50 text-indigo-700 border-indigo-200'
  if (type === 'condition') return 'bg-amber-50 text-amber-700 border-amber-200'
  if (type === 'api') return 'bg-cyan-50 text-cyan-700 border-cyan-200'
  if (type === 'message' || type === 'menu') return 'bg-emerald-50 text-emerald-700 border-emerald-200'
  return 'bg-slate-100 text-slate-700 border-slate-200'
}

export default function AnalyticsPage() {
  const [summary, setSummary] = useState<SummaryData | null>(null)
  const [live, setLive] = useState<LiveTelemetry | null>(null)
  const [loading, setLoading] = useState(true)
  const [autoRefresh, setAutoRefresh] = useState(true)
  const [error, setError] = useState('')
  const [simInput, setSimInput] = useState('Do you have iPhone 15 display in stock?')
  const [simBusy, setSimBusy] = useState(false)
  const [activeStage, setActiveStage] = useState(5)
  const [selectedRunId, setSelectedRunId] = useState<string>('')
  const [agentFilter, setAgentFilter] = useState<string>('')

  const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` })

  const fetchAll = async () => {
    try {
      setError('')
      const [sumRes, liveRes] = await Promise.all([
        axios.get(`${API}/api/v1/analytics/`, { headers: headers() }),
        axios.get(`${API}/api/v1/analytics/live`, { headers: headers() }),
      ])
      setSummary(sumRes.data)
      setLive(liveRes.data)
      if (!selectedRunId && liveRes.data?.recent_runs?.[0]?.id) {
        setSelectedRunId(liveRes.data.recent_runs[0].id)
      }
    } catch {
      setError('Could not load live telemetry.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchAll()
  }, [])

  useEffect(() => {
    if (!autoRefresh) return
    const timer = setInterval(fetchAll, 2500)
    return () => clearInterval(timer)
  }, [autoRefresh, selectedRunId])

  const runLiveSim = async () => {
    if (!simInput.trim()) return
    setSimBusy(true)
    setActiveStage(0)
    const stepTimer = setInterval(() => {
      setActiveStage((s) => (s < 5 ? s + 1 : 5))
    }, 200)
    try {
      await axios.post(
        `${API}/api/v1/whatsapp/simulate`,
        { message: simInput, session_id: live?.gateways.sessions[0]?.session_id || 'simulator' },
        { headers: headers() }
      )
      const liveRes = await axios.get(`${API}/api/v1/analytics/live`, { headers: headers() })
      setLive(liveRes.data)
      if (liveRes.data?.recent_runs?.[0]?.id) {
        setSelectedRunId(liveRes.data.recent_runs[0].id)
      }
      setActiveStage(5)
    } catch {
      setError('Simulation failed.')
    } finally {
      clearInterval(stepTimer)
      setSimBusy(false)
    }
  }

  const allRuns = live?.recent_runs || []
  const filteredRuns = agentFilter
    ? allRuns.filter((run) =>
        agentFilter === 'parent_agent'
          ? true
          : run.trace.some((s) => s.agent_type === agentFilter || s.action === agentFilter)
      )
    : allRuns
  const inspectedRun =
    filteredRuns.find((r) => r.id === selectedRunId) || filteredRuns[0] || allRuns[0] || null

  return (
    <div className="space-y-6">
      {/* Header matching IntraFlow Light Theme */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Live Operations & Analytics
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              LIVE
            </span>
          </div>
          <p className="text-sm text-slate-600 mt-1">
            Real-time people messaging, active agents, pipeline simulation, and full glass-box agent reasoning trace.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
              autoRefresh
                ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                : 'border-slate-300 bg-white text-slate-600'
            }`}
          >
            <Radio className={`h-3.5 w-3.5 ${autoRefresh ? 'animate-pulse' : ''}`} />
            {autoRefresh ? 'Auto-sync · 2.5s' : 'Sync Paused'}
          </button>
          <button
            type="button"
            onClick={fetchAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading && !live ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Connecting to live telemetry…
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>People Messaging</span>
                <Users className="h-4 w-4 text-teal-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">{live?.people_messaging ?? 0}</p>
              <p className="mt-1 text-xs text-teal-700">{live?.active_people_15m ?? 0} active in 15m</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Agents Working</span>
                <Bot className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {live?.working_agents ?? 0}
                <span className="text-sm font-normal text-slate-400"> / {live?.total_agents ?? 5}</span>
              </p>
              <p className="mt-1 text-xs text-emerald-700">Parent + Specialist Agents</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Active Workflows</span>
                <Workflow className="h-4 w-4 text-indigo-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">{live?.active_workflows ?? 0}</p>
              <p className="mt-1 text-xs text-slate-500">{summary?.workflows.total ?? 0} total configured</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Messages Handled</span>
                <MessageSquare className="h-4 w-4 text-sky-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {(summary?.messages.inbound ?? 0) + (summary?.messages.outbound ?? 0)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {summary?.messages.inbound ?? 0} in · {summary?.messages.outbound ?? 0} out
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm col-span-2 lg:col-span-1">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Gateways</span>
                <Zap className="h-4 w-4 text-amber-500" />
              </div>
              <div className="mt-2 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Meta Cloud API</span>
                  <span className={`font-semibold ${live?.gateways.meta_configured ? 'text-emerald-600' : 'text-slate-400'}`}>
                    {live?.gateways.meta_configured ? 'ONLINE' : 'OFF'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">WhatsApp Web</span>
                  <span className={`font-semibold ${live?.gateways.openwa_configured ? 'text-emerald-600' : 'text-slate-400'}`}>
                    {live?.gateways.openwa_configured ? 'READY' : 'OFF'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Guardrails, AI Self-Tests & Template Reuse Metrics */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Parent Layer &amp; Scope Guard</span>
                <ShieldAlert className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {summary?.guardrails?.total_blocked ?? summary?.conversations.steered ?? 0}
                <span className="ml-1.5 text-xs font-normal text-slate-500">off-topic / unsafe blocked</span>
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                {Object.entries(summary?.guardrails?.by_reason || {}).length === 0 ? (
                  <span className="text-emerald-700 font-medium">All recent traffic within business scope</span>
                ) : (
                  Object.entries(summary?.guardrails?.by_reason || {}).map(([k, v]) => (
                    <span key={k} className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-amber-800">
                      {k}: {v}
                    </span>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>AI Workspace &amp; Self-Tests</span>
                <Brain className="h-4 w-4 text-indigo-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {summary?.ai_workspace?.pass_rate_pct ?? 100}%
                <span className="ml-1.5 text-xs font-normal text-slate-500">
                  ({summary?.ai_workspace?.self_tests_passed ?? 0}/{summary?.ai_workspace?.self_tests_total ?? 0} checks)
                </span>
              </p>
              <p className="mt-2 text-xs text-slate-500">
                {summary?.ai_workspace?.sessions ?? 0} sessions · {summary?.ai_workspace?.commands ?? 0} commands ·{' '}
                {summary?.ai_workspace?.feature_requests?.total ?? 0} feature requests
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Template &amp; Flow Execution Health</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {summary?.executions_summary?.templates_dispatched ?? 0}
                <span className="ml-1.5 text-xs font-normal text-slate-500">templates dispatched</span>
              </p>
              <p className="mt-2 text-xs text-slate-500">
                {summary?.executions_summary?.completed ?? 0} completed · {summary?.executions_summary?.paused ?? 0} waiting ·{' '}
                avg {summary?.executions_summary?.avg_duration_ms ?? 0}ms
              </p>
            </div>
          </div>

          {/* Live Execution Pipeline Simulation */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-semibold text-slate-900">Live Pipeline Simulation</h2>
                {inspectedRun && (
                  <span className="text-xs text-slate-500">
                    Viewing: <strong className="text-slate-800">{inspectedRun.workflow_name}</strong> ({inspectedRun.steps_count} steps
                    {inspectedRun.duration_ms !== null ? ` · ${inspectedRun.duration_ms}ms` : ''})
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <input
                  value={simInput}
                  onChange={(e) => setSimInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && runLiveSim()}
                  placeholder="Simulate a live WhatsApp message..."
                  className="h-9 w-64 sm:w-80 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={runLiveSim}
                  disabled={simBusy}
                  className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  {simBusy ? 'Simulating…' : 'Simulate'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {PIPELINE_STAGES.map((stage, idx) => {
                const active = idx <= activeStage
                const current = simBusy && idx === activeStage
                return (
                  <div
                    key={stage.id}
                    className={`rounded-lg border p-3 transition-all ${
                      current
                        ? 'border-emerald-500 bg-emerald-50 shadow-sm'
                        : active
                          ? 'border-emerald-200 bg-emerald-50/40'
                          : 'border-slate-200 bg-slate-50 opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-mono text-slate-400">0{idx + 1}</span>
                      <span className={`h-2 w-2 rounded-full ${current ? 'bg-emerald-500 animate-ping' : active ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                    </div>
                    <p className="mt-1.5 text-xs font-semibold text-slate-900">{stage.label}</p>
                    <p className="text-[11px] text-slate-500">{stage.sub}</p>
                  </div>
                )
              })}
            </div>
          </section>

          {/* Agents Status + Execution Stream */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Bot className="h-4 w-4 text-emerald-600" />
                  Live Agents Status
                </h2>
                {agentFilter ? (
                  <button
                    type="button"
                    onClick={() => setAgentFilter('')}
                    className="text-xs font-medium text-emerald-700 hover:underline"
                  >
                    Show all
                  </button>
                ) : (
                  <span className="text-xs text-slate-500">{live?.working_agents ?? 0} active</span>
                )}
              </div>
              <div className="space-y-2">
                {(live?.agents || []).map((agent) => {
                  const selected = agentFilter === agent.type || agentFilter === agent.id
                  return (
                    <button
                      key={agent.id}
                      type="button"
                      onClick={() => setAgentFilter(selected ? '' : agent.id === 'parent_agent' ? 'parent_agent' : agent.type)}
                      className={`w-full text-left rounded-lg border p-3 flex items-center justify-between gap-2 transition ${
                        selected
                          ? 'border-emerald-400 bg-emerald-50/70'
                          : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${agent.status === 'active' ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'}`} />
                          <p className="text-xs font-semibold text-slate-900 truncate">{agent.name}</p>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {agent.last_step ? `Last step: ${agent.last_step}` : 'Standby — waiting for flow'}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                          agent.status === 'active'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}>
                          {agent.status}
                        </span>
                        <p className="text-[11px] text-slate-500 mt-1 font-mono">{agent.runs} runs</p>
                      </div>
                    </button>
                  )
                })}
              </div>
            </section>

            <section className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Activity className="h-4 w-4 text-indigo-600" />
                  Live Execution Stream
                  <span className="text-xs font-normal text-slate-500">(Click any run to inspect agent reasoning)</span>
                </h2>
                <span className="text-xs text-slate-500">{filteredRuns.length} events</span>
              </div>
              <div className="divide-y divide-slate-100 max-h-[340px] overflow-y-auto">
                {filteredRuns.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">No executions yet. Click Simulate above to watch a live run.</p>
                ) : (
                  filteredRuns.map((run) => {
                    const isSelected = inspectedRun?.id === run.id
                    return (
                      <button
                        key={run.id}
                        type="button"
                        onClick={() => setSelectedRunId(run.id)}
                        className={`w-full text-left py-2.5 px-2.5 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition ${
                          isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {isSelected ? (
                              <ChevronDown className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            )}
                            {run.status === 'blocked' ? (
                              <ShieldAlert className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                            )}
                            <span className="text-xs font-semibold text-slate-900">{run.workflow_name}</span>
                            <span className="text-[11px] font-mono text-indigo-600">{run.from}</span>
                            <span className="text-[11px] text-slate-500">{run.steps_count} steps</span>
                            {run.duration_ms !== null && (
                              <span className="text-[10px] font-mono text-slate-400">{run.duration_ms}ms</span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 truncate pl-5">
                            <span className="font-medium text-slate-500">In:</span> {run.message}{' '}
                            <span className="text-slate-300">|</span>{' '}
                            <span className="font-medium text-slate-500">Out:</span> {run.reply}
                          </p>
                        </div>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          {run.started_at ? new Date(run.started_at).toLocaleTimeString() : ''}
                        </span>
                      </button>
                    )
                  })
                )}
              </div>
            </section>
          </div>

          {/* Agent Glass-Box Inspector */}
          {inspectedRun && (
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Brain className="h-5 w-5 text-indigo-600" />
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Agent Glass-Box Inspector — {inspectedRun.workflow_name}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Exact input received, step-by-step evaluation & agent thoughts, and final output sent.
                    </p>
                  </div>
                </div>
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold border ${
                  inspectedRun.status === 'blocked'
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}>
                  <Eye className="h-3 w-3" />
                  {inspectedRun.status.toUpperCase()}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    1. Received from {inspectedRun.from}
                  </p>
                  <p className="mt-1 text-sm font-medium text-slate-900 whitespace-pre-wrap">
                    {inspectedRun.message || '(empty)'}
                  </p>
                </div>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                    2. Final Reply Sent
                  </p>
                  <p className="mt-1 text-sm text-slate-900 whitespace-pre-wrap">
                    {inspectedRun.reply || '(no reply)'}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  3. Step-by-Step Reasoning & Execution Trace ({inspectedRun.trace.length} steps)
                </p>
                {inspectedRun.trace.length === 0 ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                    Intercepted by <strong>Parent Agent Guardrails</strong> before workflow steps ran.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {inspectedRun.trace.map((step, idx) => (
                      <div key={`${step.id}-${idx}`} className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-slate-400">#{idx + 1}</span>
                            <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${stepBadgeClass(step.type)}`}>
                              {step.type}
                            </span>
                            <span className="text-xs font-semibold text-slate-900">{step.label}</span>
                            {step.method && (
                              <span className="text-[10px] font-mono bg-white border border-slate-200 rounded px-1.5 py-0.5 text-slate-600">
                                method: {step.method}
                              </span>
                            )}
                            {step.agent_type && (
                              <span className="text-[10px] font-mono bg-indigo-50 border border-indigo-200 rounded px-1.5 py-0.5 text-indigo-700">
                                agent: {step.agent_type}
                              </span>
                            )}
                            {step.waiting_for_reply && (
                              <span className="text-[10px] font-semibold bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5 text-amber-700">
                                PAUSED · WAITING FOR REPLY
                              </span>
                            )}
                          </div>
                          {(step.output === 'yes' || step.output === 'no') && (
                            <span className={`text-xs font-bold ${step.output === 'yes' ? 'text-emerald-600' : 'text-amber-600'}`}>
                              {step.output.toUpperCase()}
                            </span>
                          )}
                        </div>
                        {step.thought && (
                          <p className="text-xs text-slate-700">
                            <span className="font-semibold text-indigo-700">Thought / Action:</span> {step.thought}
                          </p>
                        )}
                        {step.output && step.output !== 'yes' && step.output !== 'no' && (
                          <p className="text-xs text-slate-600 bg-white rounded border border-slate-200 px-2.5 py-1.5 whitespace-pre-wrap">
                            <span className="font-semibold text-slate-500">Output:</span> {step.output}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}
