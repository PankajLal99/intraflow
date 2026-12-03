'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import axios from 'axios'
import { API, limitLabel } from '@/lib/workspace'

interface ClientRow {
  id: string
  name: string
  email: string
  plan_label: string
  status: string
  team_size: number
  workflows: number
  conversations: number
  messages: number
  max_workflows: number | null
  max_messages_per_month: number | null
}

export default function AdminClientsPage() {
  const [clients, setClients] = useState<ClientRow[]>([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [error, setError] = useState('')

  useEffect(() => {
    axios
      .get(`${API}/api/v1/platform/clients`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('platform_token')}` },
      })
      .then((response) => setClients(response.data))
      .catch(() => setError('Could not load clients.'))
  }, [])

  const filtered = clients.filter((c) => {
    const matchesSearch =
      !search.trim() ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.email.toLowerCase().includes(search.toLowerCase())
    const matchesStatus = statusFilter === 'all' || c.status.toLowerCase() === statusFilter
    return matchesSearch && matchesStatus
  })

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
            Platform Console
          </p>
          <h1 className="mt-0.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Clients
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Each row is an isolated customer workspace. Click a client to inspect or enter their workspace.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search workspace or email..."
            className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
          />
          {(['all', 'active', 'suspended'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`h-9 rounded-xl px-3 text-xs font-medium capitalize transition ${
                statusFilter === st
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>
      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/80 text-xs uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Workspace</th>
              <th className="px-4 py-3 font-medium">Plan</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Team</th>
              <th className="px-4 py-3 font-medium">Workflows</th>
              <th className="px-4 py-3 font-medium">Messages</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((client) => (
              <tr key={client.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60 transition">
                <td className="px-4 py-3">
                  <Link href={`/admin/clients/${client.id}`} className="font-medium text-slate-900 hover:text-blue-700">
                    {client.name}
                  </Link>
                  <p className="text-xs text-slate-500">{client.email}</p>
                </td>
                <td className="px-4 py-3">
                  {client.plan_label}
                  <p className="text-xs text-slate-500">
                    {limitLabel(client.max_workflows)} workflows · {limitLabel(client.max_messages_per_month)} msgs
                  </p>
                </td>
                <td className="px-4 py-3 capitalize">{client.status}</td>
                <td className="px-4 py-3">{client.team_size}</td>
                <td className="px-4 py-3">{client.workflows}</td>
                <td className="px-4 py-3">
                  {client.messages}
                  <p className="text-xs text-slate-500">{client.conversations} conversations</p>
                </td>
              </tr>
            ))}
            {clients.length === 0 && !error && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-slate-500">No clients yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
