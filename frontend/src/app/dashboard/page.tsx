'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import axios from 'axios'
import {
  Activity,
  ArrowUpRight,
  Bot,
  FileText,
  MessageCircle,
  Settings,
  Sparkles,
  Users,
  Workflow,
} from 'lucide-react'
import CommandBar from '@/components/CommandBar'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface Analytics {
  workflows: { total: number; draft: number; active: number; paused: number }
  conversations: { total: number; steered: number; completed: number }
  messages: { inbound: number; outbound: number }
  by_workflow: { name: string; count: number }[]
}

export default function DashboardPage() {
  const [data, setData] = useState<Analytics | null>(null)
  const [error, setError] = useState('')
  const [workspace, setWorkspace] = useState('')

  useEffect(() => {
    const tenant = JSON.parse(localStorage.getItem('tenant') || '{}')
    setWorkspace(tenant.name || '')
    const token = localStorage.getItem('token')
    axios
      .get(`${API}/api/v1/analytics/`, { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => setData(response.data))
      .catch(() => setError('Could not load this workspace.'))
  }, [])

  const messages = (data?.messages.inbound || 0) + (data?.messages.outbound || 0)
  const max = Math.max(1, ...(data?.by_workflow.map((row) => row.count) || [1]))

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header + Quick Actions */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
            Workspace Overview
          </p>
          <h1 className="mt-0.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            {workspace || 'Dashboard'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Monitor WhatsApp automation, run agentic commands, and manage live workflows.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/dashboard/ai"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-medium text-white shadow-sm hover:bg-slate-800 transition"
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            AI Chat Workspace
          </Link>
          <Link
            href="/dashboard/workflows"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
          >
            <Workflow className="h-3.5 w-3.5 text-slate-500" />
            Workflows
          </Link>
          <Link
            href="/dashboard/templates"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
          >
            <FileText className="h-3.5 w-3.5 text-slate-500" />
            Templates
          </Link>
          <Link
            href="/dashboard/agents"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
          >
            <Bot className="h-3.5 w-3.5 text-slate-500" />
            Agents
          </Link>
          <Link
            href="/dashboard/settings"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
          >
            <Settings className="h-3.5 w-3.5 text-slate-500" />
            Settings
          </Link>
        </div>
      </div>

      {/* AI Command Bar */}
      <CommandBar />

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {!data && !error && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white p-6" />
          ))}
        </div>
      )}

      {data && (
        <>
          {/* KPI Grid */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Link
              href="/dashboard/conversations"
              className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:border-slate-300 hover:shadow"
            >
              <div className="flex items-center justify-between">
                <div className="rounded-xl bg-sky-50 p-2.5 text-sky-600">
                  <MessageCircle className="h-5 w-5" />
                </div>
                <ArrowUpRight className="h-4 w-4 text-slate-300 transition group-hover:text-slate-600" />
              </div>
              <p className="mt-4 text-2xl font-bold tracking-tight text-slate-900">{messages}</p>
              <p className="text-sm font-medium text-slate-600">Total Messages</p>
              <p className="mt-1.5 text-xs text-slate-400">
                {data.messages.inbound} inbound · {data.messages.outbound} outbound
              </p>
            </Link>

            <Link
              href="/dashboard/workflows"
              className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:border-slate-300 hover:shadow"
            >
              <div className="flex items-center justify-between">
                <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600">
                  <Workflow className="h-5 w-5" />
                </div>
                <ArrowUpRight className="h-4 w-4 text-slate-300 transition group-hover:text-slate-600" />
              </div>
              <p className="mt-4 text-2xl font-bold tracking-tight text-slate-900">{data.workflows.active}</p>
              <p className="text-sm font-medium text-slate-600">Active Workflows</p>
              <p className="mt-1.5 text-xs text-slate-400">
                {data.workflows.total} total · {data.workflows.draft} draft · {data.workflows.paused} paused
              </p>
            </Link>

            <Link
              href="/dashboard/conversations"
              className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:border-slate-300 hover:shadow"
            >
              <div className="flex items-center justify-between">
                <div className="rounded-xl bg-violet-50 p-2.5 text-violet-600">
                  <Users className="h-5 w-5" />
                </div>
                <ArrowUpRight className="h-4 w-4 text-slate-300 transition group-hover:text-slate-600" />
              </div>
              <p className="mt-4 text-2xl font-bold tracking-tight text-slate-900">{data.conversations.total}</p>
              <p className="text-sm font-medium text-slate-600">Conversations</p>
              <p className="mt-1.5 text-xs text-slate-400">
                {data.conversations.completed} completed
              </p>
            </Link>

            <Link
              href="/dashboard/analytics"
              className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:border-slate-300 hover:shadow"
            >
              <div className="flex items-center justify-between">
                <div className="rounded-xl bg-amber-50 p-2.5 text-amber-600">
                  <Activity className="h-5 w-5" />
                </div>
                <ArrowUpRight className="h-4 w-4 text-slate-300 transition group-hover:text-slate-600" />
              </div>
              <p className="mt-4 text-2xl font-bold tracking-tight text-slate-900">{data.conversations.steered}</p>
              <p className="text-sm font-medium text-slate-600">Guardrail Interventions</p>
              <p className="mt-1.5 text-xs text-slate-400">
                Steered back by parent agent
              </p>
            </Link>
          </div>

          {/* Workflow Breakdown */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Conversations by Workflow</h2>
                <p className="text-xs text-slate-500">Distribution across your configured WhatsApp automations</p>
              </div>
              <Link
                href="/dashboard/workflows/builder"
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
              >
                + Build Workflow
              </Link>
            </div>
            {data.by_workflow.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
                <p className="text-sm text-slate-600">
                  No workflow conversations recorded yet. Try creating or testing one in{' '}
                  <Link href="/dashboard/ai" className="font-medium text-emerald-700 hover:underline">
                    AI Chat
                  </Link>
                  .
                </p>
              </div>
            ) : (
              <ul className="mt-5 space-y-3.5">
                {data.by_workflow.map((row) => (
                  <li key={row.name}>
                    <div className="mb-1.5 flex justify-between text-sm font-medium text-slate-800">
                      <span className="truncate pr-3">{row.name}</span>
                      <span className="text-slate-500">{row.count}</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-2 rounded-full bg-emerald-500 transition-all"
                        style={{ width: `${Math.round((row.count / max) * 100)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  )
}
