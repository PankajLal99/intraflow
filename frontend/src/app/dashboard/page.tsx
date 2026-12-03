'use client'

import { useEffect, useState } from 'react'
import axios from 'axios'
import { Activity, MessageCircle, Users, Workflow } from 'lucide-react'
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
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">{workspace || 'Dashboard'}</h1>
        <p className="mt-1 text-gray-600">Your workspace. Counts come from your workflows and conversations.</p>
      </div>
      <CommandBar />
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {!data && !error && <p className="text-gray-600">Loading your workspace…</p>}
      {data && (
        <>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border bg-white p-6">
              <div className="mb-4 w-fit rounded-lg bg-blue-100 p-3">
                <MessageCircle className="h-6 w-6 text-blue-600" />
              </div>
              <p className="text-2xl font-bold text-gray-900">{messages}</p>
              <p className="mt-1 text-sm text-gray-600">Messages</p>
              <p className="mt-2 text-xs text-gray-500">{data.messages.inbound} in · {data.messages.outbound} out</p>
            </div>
            <div className="rounded-xl border bg-white p-6">
              <div className="mb-4 w-fit rounded-lg bg-green-100 p-3">
                <Workflow className="h-6 w-6 text-green-600" />
              </div>
              <p className="text-2xl font-bold text-gray-900">{data.workflows.active}</p>
              <p className="mt-1 text-sm text-gray-600">Active workflows</p>
              <p className="mt-2 text-xs text-gray-500">{data.workflows.total} total · {data.workflows.draft} draft</p>
            </div>
            <div className="rounded-xl border bg-white p-6">
              <div className="mb-4 w-fit rounded-lg bg-purple-100 p-3">
                <Users className="h-6 w-6 text-purple-600" />
              </div>
              <p className="text-2xl font-bold text-gray-900">{data.conversations.total}</p>
              <p className="mt-1 text-sm text-gray-600">Conversations</p>
              <p className="mt-2 text-xs text-gray-500">{data.conversations.completed} completed</p>
            </div>
            <div className="rounded-xl border bg-white p-6">
              <div className="mb-4 w-fit rounded-lg bg-orange-100 p-3">
                <Activity className="h-6 w-6 text-orange-600" />
              </div>
              <p className="text-2xl font-bold text-gray-900">{data.conversations.steered}</p>
              <p className="mt-1 text-sm text-gray-600">Steered back</p>
              <p className="mt-2 text-xs text-gray-500">Messages the parent agent stopped</p>
            </div>
          </div>
          <div className="rounded-xl border bg-white p-6">
            <h2 className="text-lg font-semibold text-gray-900">Conversations by workflow</h2>
            {data.by_workflow.length === 0 ? (
              <p className="mt-3 text-sm text-gray-600">No conversations yet. Run a workflow test and it will show up here.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {data.by_workflow.map((row) => (
                  <li key={row.name}>
                    <div className="mb-1 flex justify-between text-sm text-gray-900">
                      <span className="truncate pr-3">{row.name}</span>
                      <span>{row.count}</span>
                    </div>
                    <div className="h-2 rounded-full bg-gray-100">
                      <div className="h-2 rounded-full bg-blue-600" style={{ width: `${Math.round((row.count / max) * 100)}%` }} />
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
