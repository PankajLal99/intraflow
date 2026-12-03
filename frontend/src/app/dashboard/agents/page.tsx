'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import axios from 'axios'
import { Bot, Loader2, Sparkles } from 'lucide-react'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface Agent {
  id: string
  name: string
  description: string
  enabled: boolean
}

export default function AgentsPage() {
  const [agents, setAgents] = useState<Agent[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')

  const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` })

  useEffect(() => {
    axios
      .get(`${API}/api/v1/agents/`, { headers: headers() })
      .then((response) => setAgents(response.data))
      .catch(() => setError('Could not load agents.'))
      .finally(() => setLoading(false))
  }, [])

  const toggle = async (agent: Agent) => {
    setBusyId(agent.id)
    setError('')
    setNotice('')
    try {
      const response = await axios.put(
        `${API}/api/v1/agents/`,
        { agents: { [agent.id]: !agent.enabled } },
        { headers: headers() },
      )
      setAgents(response.data)
      setNotice(`${agent.name} is now ${agent.enabled ? 'off' : 'on'}.`)
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not update that agent.')
    } finally {
      setBusyId('')
    }
  }

  const enabledCount = agents.filter((a) => a.enabled).length

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
            Specialist Assistants
          </p>
          <h1 className="mt-0.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            AI Agents
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Fallback specialists that handle WhatsApp messages when no workflow is matched.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {!loading && (
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700">
              {enabledCount} of {agents.length} active
            </span>
          )}
          <Link
            href="/dashboard/ai"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition"
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            Test in AI Chat
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white p-5" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {agents.map((agent) => (
            <article
              key={agent.id}
              className="flex items-start justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:border-slate-300"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div
                  className={`rounded-xl p-2.5 shrink-0 ${
                    agent.enabled ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-400'
                  }`}
                >
                  <Bot className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-semibold text-slate-900 truncate">{agent.name}</h2>
                    <span
                      className={`h-2 w-2 rounded-full ${
                        agent.enabled ? 'bg-emerald-500' : 'bg-slate-300'
                      }`}
                    />
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">{agent.description}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => toggle(agent)}
                disabled={busyId === agent.id}
                className={`inline-flex h-9 min-w-[76px] shrink-0 items-center justify-center rounded-xl px-3 text-xs font-semibold transition ${
                  agent.enabled
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
                aria-pressed={agent.enabled}
              >
                {busyId === agent.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : agent.enabled ? (
                  'Enabled'
                ) : (
                  'Disabled'
                )}
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
