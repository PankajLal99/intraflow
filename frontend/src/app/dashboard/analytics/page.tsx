'use client'

import { useEffect, useState } from 'react'
import axios from 'axios'
import { GitBranch, MessageSquare, Workflow } from 'lucide-react'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface Analytics {
  workflows: { total: number; draft: number; active: number; paused: number }
  conversations: { total: number; steered: number; completed: number }
  messages: { inbound: number; outbound: number }
  by_workflow: { name: string; count: number }[]
}

export default function AnalyticsPage() {
  const [data, setData] = useState<Analytics | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const token = localStorage.getItem('token')
    axios
      .get(`${API}/api/v1/analytics/`, { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => setData(response.data))
      .catch(() => setError('Could not load analytics.'))
  }, [])

  const max = Math.max(1, ...(data?.by_workflow.map((row) => row.count) || [1]))

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Analytics</h1>
        <p className="text-gray-600 mt-1 text-sm sm:text-base">Counts from this workspace, including workflow tests.</p>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {!data && !error && <p className="text-gray-600">Loading analytics…</p>}
      {data && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <article className="bg-white rounded-xl border shadow-sm p-4">
              <Workflow className="h-5 w-5 text-blue-600" />
              <p className="mt-3 text-2xl font-bold text-gray-900">{data.workflows.total}</p>
              <p className="text-sm text-gray-600">Workflows</p>
              <p className="mt-2 text-xs text-gray-500">{data.workflows.active} active · {data.workflows.draft} draft</p>
            </article>
            <article className="bg-white rounded-xl border shadow-sm p-4">
              <MessageSquare className="h-5 w-5 text-green-600" />
              <p className="mt-3 text-2xl font-bold text-gray-900">{data.conversations.total}</p>
              <p className="text-sm text-gray-600">Conversations</p>
              <p className="mt-2 text-xs text-gray-500">{data.conversations.completed} completed · {data.conversations.steered} steered back</p>
            </article>
            <article className="bg-white rounded-xl border shadow-sm p-4">
              <GitBranch className="h-5 w-5 text-purple-600" />
              <p className="mt-3 text-2xl font-bold text-gray-900">{data.messages.inbound + data.messages.outbound}</p>
              <p className="text-sm text-gray-600">Messages</p>
              <p className="mt-2 text-xs text-gray-500">{data.messages.inbound} in · {data.messages.outbound} out</p>
            </article>
          </div>
          <section className="bg-white rounded-xl border shadow-sm p-4 sm:p-5">
            <h2 className="font-semibold text-gray-900">By workflow</h2>
            {data.by_workflow.length === 0 ? (
              <p className="mt-3 text-sm text-gray-600">No conversations yet. Run a workflow test and the count will show here.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {data.by_workflow.map((row) => (
                  <li key={row.name}>
                    <div className="flex justify-between text-sm text-gray-900 mb-1">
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
          </section>
        </>
      )}
    </div>
  )
}
