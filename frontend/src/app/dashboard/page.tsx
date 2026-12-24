'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import axios from 'axios'
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Circle,
  MessageCircle,
  MessageSquare,
  Plus,
  QrCode,
  RefreshCw,
  Settings,
  Sparkles,
  Workflow as WorkflowIcon,
  Zap,
} from 'lucide-react'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface OpenWASession {
  id: string
  session_id: string
  phone_number: string
  status: string
}

interface Analytics {
  workflows: { total: number; draft: number; active: number; paused: number }
  conversations: { total: number; steered: number; completed: number }
  messages: { inbound: number; outbound: number }
}

interface WorkflowSummary {
  id: string
  name: string
  description?: string | null
  status: string
  updated_at: string
  definition?: { nodes?: unknown[] }
}

export default function DashboardPage() {
  const [workspace, setWorkspace] = useState('')
  const [sessions, setSessions] = useState<OpenWASession[]>([])
  const [analytics, setAnalytics] = useState<Analytics | null>(null)
  const [workflows, setWorkflows] = useState<WorkflowSummary[]>([])
  const [loading, setLoading] = useState(true)

  const loadWorkspaceData = () => {
    const token = localStorage.getItem('token')
    if (!token) return
    const headers = { Authorization: `Bearer ${token}` }
    setLoading(true)

    Promise.all([
      axios.get(`${API}/api/v1/whatsapp/sessions`, { headers }).catch(() => ({ data: [] })),
      axios.get(`${API}/api/v1/analytics/`, { headers }).catch(() => ({ data: null })),
      axios.get(`${API}/api/v1/workflows/`, { headers }).catch(() => ({ data: [] })),
    ])
      .then(([sessionResponse, analyticsResponse, workflowResponse]) => {
        const rows = Array.isArray(sessionResponse.data) ? sessionResponse.data : []
        setSessions(rows.filter((session: OpenWASession) => !/^\d+$/.test(session.session_id)))
        setAnalytics(analyticsResponse.data || null)
        setWorkflows(Array.isArray(workflowResponse.data) ? workflowResponse.data : [])
      })
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    const tenant = JSON.parse(localStorage.getItem('tenant') || '{}')
    setWorkspace(tenant.name || '')
    loadWorkspaceData()
  }, [])

  const isConnected = sessions.some((session) => session.status === 'connected')
  const primarySession = sessions[0]
  const activeWorkflows = analytics?.workflows.active || 0
  const draftWorkflows = analytics?.workflows.draft || 0
  const conversations = analytics?.conversations.total || 0
  const messages = (analytics?.messages.inbound || 0) + (analytics?.messages.outbound || 0)
  const setupSteps = [
    {
      title: 'Starter workflows added',
      detail: 'A safe draft set is ready for your business.',
      done: (analytics?.workflows.total || 0) > 0,
      href: '/dashboard/workflows',
      cta: 'Review',
    },
    {
      title: 'One workflow tested',
      detail: 'Run a customer message and inspect the trace.',
      done: conversations > 0,
      href: '/dashboard/workflows',
      cta: 'Test',
    },
    {
      title: 'One workflow active',
      detail: 'Activate only after the test reply is right.',
      done: activeWorkflows > 0,
      href: '/dashboard/workflows',
      cta: 'Activate',
    },
    {
      title: 'WhatsApp connected',
      detail: 'Pair the business number when you are ready.',
      done: isConnected,
      href: '/dashboard/settings#openwa-qr',
      cta: 'Connect',
    },
  ]
  const completedSteps = setupSteps.filter((step) => step.done).length

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-600">Workspace overview</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            {workspace || 'Dashboard'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {isConnected ? 'Your WhatsApp automation is ready to run.' : 'Your workflows are ready. Connect WhatsApp when testing is complete.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={loadWorkspaceData}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <Link
            href={isConnected ? '/dashboard/conversations' : '/dashboard/workflows'}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#008f6f] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#007c61]"
          >
            {isConnected ? <MessageSquare className="h-4 w-4" /> : <WorkflowIcon className="h-4 w-4" />}
            {isConnected ? 'Open conversations' : 'Test workflows'}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </header>

      <section className={`overflow-hidden rounded-2xl border p-5 text-white shadow-lg sm:p-6 ${
        isConnected
          ? 'border-emerald-700 bg-gradient-to-br from-emerald-800 to-emerald-950'
          : 'border-slate-700 bg-gradient-to-br from-slate-800 to-slate-950'
      }`}>
        <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="flex items-start gap-4">
            <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
              isConnected ? 'bg-emerald-400/15 text-emerald-300' : 'bg-amber-400/15 text-amber-300'
            }`}>
              {isConnected ? <MessageCircle className="h-6 w-6" /> : <QrCode className="h-6 w-6" />}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold">
                  {isConnected ? 'WhatsApp is connected' : 'Finish your WhatsApp setup'}
                </h2>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  isConnected ? 'bg-emerald-400/15 text-emerald-200' : 'bg-amber-400/15 text-amber-200'
                }`}>
                  {isConnected ? 'Live' : 'Not connected'}
                </span>
              </div>
              <p className="mt-1 max-w-xl text-sm text-slate-300">
                {isConnected
                  ? `${primarySession?.phone_number || primarySession?.session_id || 'Your business number'} is ready for incoming conversations.`
                  : 'Your workspace is safe to explore now. Pair a number only after a workflow test looks right.'}
              </p>
            </div>
          </div>
          <Link
            href={isConnected ? '/dashboard/conversations' : '/dashboard/settings#openwa-qr'}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-slate-950 hover:bg-slate-100"
          >
            {isConnected ? 'Open inbox' : 'Connect WhatsApp'}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Active workflows', value: activeWorkflows, icon: Zap, tone: 'text-emerald-700 bg-emerald-50', href: '/dashboard/workflows' },
          { label: 'Draft workflows', value: draftWorkflows, icon: WorkflowIcon, tone: 'text-blue-700 bg-blue-50', href: '/dashboard/workflows' },
          { label: 'Conversations', value: conversations, icon: MessageSquare, tone: 'text-violet-700 bg-violet-50', href: '/dashboard/conversations' },
          { label: 'Messages', value: messages, icon: MessageCircle, tone: 'text-amber-700 bg-amber-50', href: '/dashboard/delivery-report' },
        ].map((item) => (
          <Link key={item.label} href={item.href} className="group rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:border-slate-300 hover:shadow-md sm:p-5">
            <div className="flex items-center justify-between">
              <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${item.tone}`}>
                <item.icon className="h-4 w-4" />
              </span>
              <ArrowUpRight className="h-4 w-4 text-slate-300 transition group-hover:text-slate-600" />
            </div>
            <p className="mt-4 text-2xl font-bold text-slate-950">{item.value}</p>
            <p className="mt-0.5 text-sm font-medium text-slate-600">{item.label}</p>
          </Link>
        ))}
      </section>

      <div className="grid gap-5 xl:grid-cols-[1.05fr_0.95fr]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-950">Launch checklist</h2>
              <p className="mt-1 text-sm text-slate-500">Complete these before enabling customer replies.</p>
            </div>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              {completedSteps} / {setupSteps.length}
            </span>
          </div>
          <div className="mt-5 divide-y divide-slate-100">
            {setupSteps.map((step) => (
              <div key={step.title} className="flex items-center gap-3 py-3.5 first:pt-0 last:pb-0">
                {step.done ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                ) : (
                  <Circle className="h-5 w-5 shrink-0 text-slate-300" />
                )}
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-semibold ${step.done ? 'text-slate-500' : 'text-slate-900'}`}>{step.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{step.detail}</p>
                </div>
                {!step.done && (
                  <Link href={step.href} className="shrink-0 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                    {step.cta}
                  </Link>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-950">Your automation</h2>
              <p className="mt-1 text-sm text-slate-500">The workflows currently in this workspace.</p>
            </div>
            <Link href="/dashboard/workflows/builder" className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800">
              <Plus className="h-3.5 w-3.5" />
              New
            </Link>
          </div>
          <div className="mt-5 space-y-2.5">
            {workflows.slice(0, 4).map((workflow) => (
              <Link
                key={workflow.id}
                href={`/dashboard/workflows/builder?id=${workflow.id}`}
                className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 hover:border-blue-200 hover:bg-blue-50/30"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                  <WorkflowIcon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900">{workflow.name}</p>
                  <p className="truncate text-xs text-slate-500">
                    {workflow.definition?.nodes?.length || 0} steps · {workflow.status}
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
              </Link>
            ))}
            {!loading && workflows.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center">
                <Sparkles className="mx-auto h-6 w-6 text-slate-400" />
                <p className="mt-2 text-sm font-semibold text-slate-700">No workflows yet</p>
                <Link href="/dashboard/workflows/builder" className="mt-1 inline-block text-xs font-semibold text-blue-700 hover:text-blue-800">
                  Build the first workflow
                </Link>
              </div>
            )}
          </div>
          {workflows.length > 4 && (
            <Link href="/dashboard/workflows" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700">
              View all {workflows.length} workflows
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-950">Quick actions</h2>
            <p className="mt-0.5 text-xs text-slate-500">The places you will use most.</p>
          </div>
          <Link href="/tutorial" className="text-xs font-semibold text-blue-700 hover:text-blue-800">Open tutorial</Link>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {[
            { href: '/dashboard/workflows', icon: WorkflowIcon, label: 'Manage workflows', tone: 'text-blue-600 bg-blue-50' },
            { href: '/dashboard/conversations', icon: MessageSquare, label: 'Open conversations', tone: 'text-emerald-600 bg-emerald-50' },
            { href: '/dashboard/settings', icon: Settings, label: 'Workspace settings', tone: 'text-slate-600 bg-slate-100' },
          ].map((action) => (
            <Link key={action.href} href={action.href} className="flex min-h-12 items-center gap-3 rounded-xl border border-slate-200 px-3.5 py-3 text-sm font-semibold text-slate-800 hover:border-slate-300 hover:bg-slate-50">
              <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${action.tone}`}>
                <action.icon className="h-4 w-4" />
              </span>
              {action.label}
              <ArrowRight className="ml-auto h-4 w-4 text-slate-400" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}
