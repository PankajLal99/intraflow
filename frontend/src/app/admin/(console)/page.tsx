'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import axios from 'axios'
import { API, planLabel } from '@/lib/workspace'

interface Overview {
  clients: number
  by_plan: Record<string, number>
  by_status: Record<string, number>
  workflows: number
  conversations: number
  messages: number
}

const PLAN_ORDER = ['free', 'starter', 'business', 'enterprise']

export default function AdminOverviewPage() {
  const [data, setData] = useState<Overview | null>(null)
  const [health, setHealth] = useState('checking')
  const [error, setError] = useState('')

  useEffect(() => {
    const headers = { Authorization: `Bearer ${localStorage.getItem('platform_token')}` }
    axios
      .get(`${API}/api/v1/platform/overview`, { headers })
      .then((response) => setData(response.data))
      .catch(() => setError('Could not load the client overview.'))
    axios
      .get(`${API}/health`)
      .then((response) => setHealth(response.data?.status === 'healthy' ? 'healthy' : 'unhealthy'))
      .catch(() => setHealth('unreachable'))
  }, [])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">Overview</h1>
        <p className="mt-1 text-slate-600">Every client workspace, and whether the app is up.</p>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <article className="rounded-xl border bg-white p-5">
          <p className="text-sm text-slate-500">API</p>
          <p className="mt-2 text-2xl font-bold capitalize text-slate-900">{health}</p>
        </article>
        <article className="rounded-xl border bg-white p-5">
          <p className="text-sm text-slate-500">Clients</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">{data?.clients ?? '—'}</p>
        </article>
        <article className="rounded-xl border bg-white p-5">
          <p className="text-sm text-slate-500">Workflows</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">{data?.workflows ?? '—'}</p>
        </article>
        <article className="rounded-xl border bg-white p-5">
          <p className="text-sm text-slate-500">Messages</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">{data?.messages ?? '—'}</p>
          <p className="mt-1 text-xs text-slate-500">{data ? `${data.conversations} conversations` : ''}</p>
        </article>
      </div>
      {data && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-xl border bg-white p-5">
            <h2 className="font-semibold text-slate-900">Plans</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {PLAN_ORDER.filter((key) => data.by_plan[key]).map((key) => (
                <li key={key} className="flex justify-between">
                  <span>{planLabel({ plan: key })}</span>
                  <span className="font-semibold">{data.by_plan[key]}</span>
                </li>
              ))}
              {Object.keys(data.by_plan).length === 0 && <li className="text-slate-500">No clients yet.</li>}
            </ul>
          </section>
          <section className="rounded-xl border bg-white p-5">
            <h2 className="font-semibold text-slate-900">Status</h2>
            <ul className="mt-3 space-y-2 text-sm capitalize">
              {Object.entries(data.by_status).map(([key, count]) => (
                <li key={key} className="flex justify-between">
                  <span>{key}</span>
                  <span className="font-semibold">{count}</span>
                </li>
              ))}
            </ul>
            <Link href="/admin/clients" className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-blue-700">
              Open client list
            </Link>
          </section>
        </div>
      )}
    </div>
  )
}
