'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import axios from 'axios'
import { Loader2 } from 'lucide-react'
import { API, limitLabel, storeCustomerSession } from '@/lib/workspace'

interface Plan {
  id: string
  label: string
}

interface ClientDetail {
  id: string
  name: string
  email: string
  plan: string
  plan_label: string
  status: string
  use_case_name: string | null
  team_size: number
  workflows: number
  conversations: number
  messages: number
  max_workflows: number | null
  max_messages_per_month: number | null
  agents: { id: string; name: string; enabled: boolean }[]
}

export default function AdminClientPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const [client, setClient] = useState<ClientDetail | null>(null)
  const [plans, setPlans] = useState<Plan[]>([])
  const [plan, setPlan] = useState('')
  const [status, setStatus] = useState('active')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState('')

  const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('platform_token')}` })

  const load = () => {
    axios
      .get(`${API}/api/v1/platform/clients/${params.id}`, { headers: headers() })
      .then((response) => {
        setClient(response.data)
        const paid = response.data.plan === 'business' ? 'professional' : response.data.plan
        setPlan(['starter', 'professional', 'enterprise'].includes(paid) ? paid : 'professional')
        setStatus(response.data.status)
      })
      .catch(() => setError('Could not load this client.'))
  }

  useEffect(() => {
    load()
    axios.get(`${API}/api/v1/auth/plans`).then((response) => setPlans(response.data)).catch(() => {})
  }, [params.id])

  const savePlan = async () => {
    setBusy('plan')
    setError('')
    setNotice('')
    try {
      await axios.post(`${API}/api/v1/platform/clients/${params.id}/plan`, { plan }, { headers: headers() })
      setNotice('Plan updated.')
      load()
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not change the plan.')
    } finally {
      setBusy('')
    }
  }

  const saveStatus = async () => {
    setBusy('status')
    setError('')
    setNotice('')
    try {
      await axios.post(`${API}/api/v1/platform/clients/${params.id}/status`, { status }, { headers: headers() })
      setNotice('Status updated.')
      load()
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not change the status.')
    } finally {
      setBusy('')
    }
  }

  const openWorkspace = async () => {
    setBusy('enter')
    setError('')
    try {
      const response = await axios.post(
        `${API}/api/v1/platform/clients/${params.id}/enter`,
        {},
        { headers: headers() },
      )
      storeCustomerSession(response.data, true)
      router.push('/dashboard')
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not open that workspace.')
      setBusy('')
    }
  }

  if (!client && !error) return <p className="text-slate-600">Loading client…</p>

  return (
    <div className="space-y-5">
      <Link href="/admin/clients" className="text-sm font-medium text-blue-700">All clients</Link>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {notice && <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{notice}</div>}
      {client && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-slate-900">{client.name}</h1>
              <p className="mt-1 text-slate-600">{client.email}</p>
              <p className="mt-1 text-sm text-slate-500">
                {client.plan_label} · {client.use_case_name || 'No use case'} · {limitLabel(client.max_workflows)} workflows · {limitLabel(client.max_messages_per_month)} messages
              </p>
            </div>
            <button
              type="button"
              onClick={openWorkspace}
              disabled={busy === 'enter'}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-slate-900 px-4 font-semibold text-white disabled:opacity-50"
            >
              {busy === 'enter' && <Loader2 className="h-4 w-4 animate-spin" />}
              Open workspace
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-4">
            {[
              ['Team', client.team_size],
              ['Workflows', client.workflows],
              ['Conversations', client.conversations],
              ['Messages', client.messages],
            ].map(([label, value]) => (
              <article key={String(label)} className="rounded-xl border bg-white p-4">
                <p className="text-sm text-slate-500">{label}</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
              </article>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-xl border bg-white p-5 space-y-3">
              <h2 className="font-semibold text-slate-900">Plan</h2>
              <select value={plan} onChange={(event) => setPlan(event.target.value)} className="min-h-11 w-full rounded-lg border px-3">
                {plans.map((item) => (
                  <option key={item.id} value={item.id}>{item.label}</option>
                ))}
              </select>
              <button type="button" onClick={savePlan} disabled={busy === 'plan'} className="min-h-11 rounded-lg bg-blue-600 px-4 font-semibold text-white disabled:opacity-50">
                Save plan
              </button>
            </section>
            <section className="rounded-xl border bg-white p-5 space-y-3">
              <h2 className="font-semibold text-slate-900">Access</h2>
              <select value={status} onChange={(event) => setStatus(event.target.value)} className="min-h-11 w-full rounded-lg border px-3 capitalize">
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <button type="button" onClick={saveStatus} disabled={busy === 'status'} className="min-h-11 rounded-lg bg-blue-600 px-4 font-semibold text-white disabled:opacity-50">
                Save status
              </button>
              <p className="text-sm text-slate-500">Suspended and cancelled clients cannot sign in.</p>
            </section>
          </div>
          <section className="rounded-xl border bg-white p-5">
            <h2 className="font-semibold text-slate-900">Agents</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {client.agents.map((agent) => (
                <li key={agent.id} className="flex justify-between">
                  <span>{agent.name}</span>
                  <span className={agent.enabled ? 'text-green-700' : 'text-slate-500'}>{agent.enabled ? 'On' : 'Off'}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  )
}
