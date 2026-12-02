'use client'

import { useEffect, useState } from 'react'
import axios from 'axios'
import { Bot, Loader2 } from 'lucide-react'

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

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Agents</h1>
        <p className="mt-1 text-sm text-gray-600 sm:text-base">
          These assistants answer WhatsApp messages when no workflow is running. Turn off any you do not want for this workspace.
        </p>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {notice && <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{notice}</div>}
      {loading && <p className="text-gray-600">Loading agents…</p>}
      <div className="grid gap-4">
        {agents.map((agent) => (
          <article key={agent.id} className="flex items-center justify-between gap-4 rounded-xl border bg-white p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-blue-100 p-2">
                <Bot className="h-5 w-5 text-blue-700" />
              </div>
              <div>
                <h2 className="font-semibold text-gray-900">{agent.name}</h2>
                <p className="mt-1 text-sm text-gray-600">{agent.description}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => toggle(agent)}
              disabled={busyId === agent.id}
              className={`inline-flex min-h-11 min-w-[88px] items-center justify-center rounded-full px-4 text-sm font-semibold ${
                agent.enabled ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
              }`}
              aria-pressed={agent.enabled}
            >
              {busyId === agent.id ? <Loader2 className="h-4 w-4 animate-spin" /> : agent.enabled ? 'On' : 'Off'}
            </button>
          </article>
        ))}
      </div>
    </div>
  )
}
