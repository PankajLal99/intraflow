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
  const [error, setError] = useState('')

  useEffect(() => {
    axios
      .get(`${API}/api/v1/platform/clients`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('platform_token')}` },
      })
      .then((response) => setClients(response.data))
      .catch(() => setError('Could not load clients.'))
  }, [])

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">Clients</h1>
        <p className="mt-1 text-slate-600">Each row is a customer workspace, separate from this console.</p>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-slate-500">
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
            {clients.map((client) => (
              <tr key={client.id} className="border-b last:border-0">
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
