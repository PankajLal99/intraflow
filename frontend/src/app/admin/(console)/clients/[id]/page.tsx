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
  monthly_inr: number | null
}

interface DispatchSummary {
  date_ist: string
  totals: {
    total_today: number
    sent_or_queued_today: number
    queued_intraflow_today: number
    skipped_or_failed_today: number
    total_24h: number
  }
  by_event_type: {
    event_type: string
    sent_or_queued: number
    queued_intraflow: number
    skipped_or_failed: number
    total: number
  }[]
  recent: {
    id: string
    created_at: string | null
    event_type: string
    status: string
    tag: string
    group_name: string
    customer_name: string
    customer_phone: string
    has_image: boolean
    note: string
  }[]
  whatsapp_sessions: {
    session_id: string
    status: string
    phone_number: string
  }[]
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
  included_messages_per_month?: number
  additional_messages_per_month?: number
  agents: { id: string; name: string; enabled: boolean }[]
  admin_verified_bypass?: boolean
  plan_changes: {
    id: string
    actor: string
    created_at: string
    before: { plan_label: string; monthly_inr: number | null }
    after: { plan_label: string; monthly_inr: number | null }
    monthly_delta_inr: number | null
    notification: { status: string }
  }[]
  dispatch_summary?: DispatchSummary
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
  const [includedMessages, setIncludedMessages] = useState(50)
  const [additionalMessages, setAdditionalMessages] = useState(100)

  const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('platform_token')}` })

  const load = () => {
    axios
      .get(`${API}/api/v1/platform/clients/${params.id}`, { headers: headers() })
      .then((response) => {
        setClient(response.data)
        const paid = response.data.plan === 'business' ? 'professional' : response.data.plan
        setPlan(['starter', 'professional', 'enterprise'].includes(paid) ? paid : 'professional')
        setStatus(response.data.status)
        setIncludedMessages(response.data.included_messages_per_month ?? 50)
        setAdditionalMessages(response.data.additional_messages_per_month ?? 100)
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
      const response = await axios.post(`${API}/api/v1/platform/clients/${params.id}/plan`, { plan }, { headers: headers() })
      const change = response.data?.plan_change
      const notification = change?.notification?.status === 'sent'
        ? 'confirmation email sent'
        : 'email not sent; event recorded'
      const delta = change?.monthly_delta_inr == null
        ? 'custom impact'
        : `${change.monthly_delta_inr >= 0 ? '+' : ''}₹${change.monthly_delta_inr.toLocaleString('en-IN')}/month`
      setNotice(`Plan updated · ${delta} · ${notification}.`)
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

  const saveTrustedStatus = async (verified: boolean) => {
    setBusy('trusted')
    setError('')
    try {
      await axios.post(
        `${API}/api/v1/platform/clients/${params.id}/trusted`,
        { verified },
        { headers: headers() },
      )
      setNotice(verified ? 'Workspace marked as admin-registered and trusted.' : 'Admin verification bypass removed.')
      load()
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not update trusted status.')
    } finally {
      setBusy('')
    }
  }

  const saveMessageLimits = async () => {
    setBusy('limits')
    setError('')
    try {
      const response = await axios.post(
        `${API}/api/v1/platform/clients/${params.id}/message-limits`,
        {
          included_messages_per_month: includedMessages,
          additional_messages_per_month: additionalMessages,
        },
        { headers: headers() },
      )
      setNotice(`Monthly live-message cap updated to ${response.data.max_messages_per_month}. Test messages remain excluded.`)
      load()
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not update message limits.')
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

          {client.dispatch_summary && (
            <section className="rounded-xl border bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-slate-900">
                    WhatsApp Dispatch Summary ({client.dispatch_summary.date_ist} IST)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Outbound messages, OpenWA delivery status, and recent dispatches
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {client.dispatch_summary.whatsapp_sessions.map((s) => (
                    <span
                      key={s.session_id}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                        s.status === 'connected'
                          ? 'bg-green-50 text-green-700 border border-green-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      <span>{s.session_id}</span>
                      <span>· {s.status}</span>
                      {s.phone_number && <span>({s.phone_number})</span>}
                    </span>
                  ))}
                  <button
                    type="button"
                    onClick={load}
                    className="rounded-lg border px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Refresh
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-5">
                {[
                  ['Today Total', client.dispatch_summary.totals.total_today, 'text-slate-900'],
                  ['Sent / Queued', client.dispatch_summary.totals.sent_or_queued_today, 'text-green-700'],
                  ['IntraFlow Only (Not Joined)', client.dispatch_summary.totals.queued_intraflow_today, 'text-amber-700'],
                  ['Skipped / Failed', client.dispatch_summary.totals.skipped_or_failed_today, 'text-red-700'],
                  ['Last 24h', client.dispatch_summary.totals.total_24h, 'text-slate-700'],
                ].map(([lbl, val, cls]) => (
                  <div key={String(lbl)} className="rounded-lg border bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">{lbl}</p>
                    <p className={`mt-1 text-xl font-bold ${cls}`}>{val}</p>
                  </div>
                ))}
              </div>

              {client.dispatch_summary.by_event_type.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b text-xs uppercase text-slate-500">
                      <tr>
                        <th className="py-2 pr-4">Event Type</th>
                        <th className="py-2 pr-4">Sent / Queued</th>
                        <th className="py-2 pr-4">IntraFlow Only</th>
                        <th className="py-2 pr-4">Skipped / Failed</th>
                        <th className="py-2">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {client.dispatch_summary.by_event_type.map((row) => (
                        <tr key={row.event_type}>
                          <td className="py-2 pr-4 font-mono text-xs text-slate-800">{row.event_type}</td>
                          <td className="py-2 pr-4 font-semibold text-green-700">{row.sent_or_queued}</td>
                          <td className="py-2 pr-4 font-semibold text-amber-700">{row.queued_intraflow}</td>
                          <td className="py-2 pr-4 font-semibold text-red-700">{row.skipped_or_failed}</td>
                          <td className="py-2 font-semibold text-slate-900">{row.total}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-slate-500">No outbound dispatches recorded today.</p>
              )}

              {client.dispatch_summary.recent.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Recent Outbound Dispatches (Last 20)
                  </h3>
                  <div className="max-h-72 overflow-y-auto overflow-x-auto rounded-lg border">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 border-b bg-slate-50 text-slate-500">
                        <tr>
                          <th className="px-3 py-2">Time (IST)</th>
                          <th className="px-3 py-2">Event</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2">Group / Tag</th>
                          <th className="px-3 py-2">Recipient</th>
                          <th className="px-3 py-2">Media</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {client.dispatch_summary.recent.map((item) => (
                          <tr key={item.id}>
                            <td className="px-3 py-2 whitespace-nowrap text-slate-600">
                              {item.created_at
                                ? new Date(`${item.created_at}Z`).toLocaleTimeString('en-IN', {
                                    timeZone: 'Asia/Kolkata',
                                    hour12: false,
                                  })
                                : '—'}
                            </td>
                            <td className="px-3 py-2 font-mono text-slate-800">{item.event_type}</td>
                            <td className="px-3 py-2">
                              <span
                                className={`inline-block rounded px-1.5 py-0.5 font-medium ${
                                  item.status === 'queued' || item.status === 'sent'
                                    ? 'bg-green-50 text-green-700'
                                    : item.status === 'queued_intraflow'
                                      ? 'bg-amber-50 text-amber-700'
                                      : 'bg-red-50 text-red-700'
                                }`}
                              >
                                {item.status}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-slate-700">
                              {item.group_name || '—'}
                              {item.tag && <span className="ml-1 text-slate-400">({item.tag})</span>}
                            </td>
                            <td className="px-3 py-2 text-slate-600">
                              {item.customer_name || item.customer_phone || '—'}
                            </td>
                            <td className="px-3 py-2 text-slate-500">{item.has_image ? 'Image' : 'Text'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-xl border bg-white p-5 space-y-3">
              <h2 className="font-semibold text-slate-900">Plan</h2>
              <select value={plan} onChange={(event) => setPlan(event.target.value)} className="min-h-11 w-full rounded-lg border px-3">
                {plans.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label} · {item.monthly_inr === null ? 'Custom' : `₹${item.monthly_inr.toLocaleString('en-IN')}/month`}
                  </option>
                ))}
              </select>
              <p className="text-xs text-slate-500">
                Changing the plan updates workflow/message limits immediately. The current launch period has no billing charge.
              </p>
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
              <div className="border-t border-slate-100 pt-3">
                <p className="text-sm font-medium text-slate-900">Admin-registered trusted workspace</p>
                <p className="mt-1 text-xs text-slate-500">
                  Use only for clients personally registered by you. This bypasses new WhatsApp OTP enrollment during migration, but authenticator 2FA remains active if enabled.
                </p>
                <button
                  type="button"
                  onClick={() => saveTrustedStatus(!client.admin_verified_bypass)}
                  disabled={busy === 'trusted'}
                  className={`mt-2 min-h-10 rounded-lg px-4 text-sm font-semibold ${
                    client.admin_verified_bypass
                      ? 'border border-amber-300 bg-amber-50 text-amber-900'
                      : 'bg-emerald-600 text-white'
                  } disabled:opacity-50`}
                >
                  {client.admin_verified_bypass ? 'Remove trusted bypass' : 'Mark admin-registered'}
                </button>
              </div>
              <div className="border-t border-slate-100 pt-3">
                <p className="text-sm font-medium text-slate-900">Monthly live-message limits</p>
                <p className="mt-1 text-xs text-slate-500">Custom limits are stored per workspace. Preview, simulator, and workflow-test messages never count.</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <label className="text-xs font-medium text-slate-600">
                    Included
                    <input type="number" min={0} value={includedMessages} onChange={(event) => setIncludedMessages(Number(event.target.value))} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
                  </label>
                  <label className="text-xs font-medium text-slate-600">
                    Extra
                    <input type="number" min={0} value={additionalMessages} onChange={(event) => setAdditionalMessages(Number(event.target.value))} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
                  </label>
                </div>
                <button type="button" onClick={saveMessageLimits} disabled={busy === 'limits'} className="mt-2 min-h-10 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50">
                  Save customer limit
                </button>
              </div>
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
          {client.plan_changes?.length > 0 && (
            <section className="rounded-xl border bg-white p-5">
              <h2 className="font-semibold text-slate-900">Plan history</h2>
              <div className="mt-3 divide-y divide-slate-100">
                {[...client.plan_changes].reverse().map((event) => (
                  <div key={event.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <div>
                      <p className="font-medium text-slate-900">{event.before.plan_label} → {event.after.plan_label}</p>
                      <p className="text-xs text-slate-500">{new Date(event.created_at).toLocaleString()} · {event.actor}</p>
                    </div>
                    <p className="text-xs text-slate-600">
                      {event.monthly_delta_inr == null ? 'Custom impact' : `${event.monthly_delta_inr >= 0 ? '+' : ''}₹${event.monthly_delta_inr}/month`} · {event.notification.status}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}
