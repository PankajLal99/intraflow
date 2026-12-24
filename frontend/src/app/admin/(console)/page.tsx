'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import axios from 'axios'
import { API, planLabel } from '@/lib/workspace'
import { ShieldCheck } from 'lucide-react'

interface Overview {
  clients: number
  by_plan: Record<string, number>
  by_status: Record<string, number>
  workflows: number
  conversations: number
  messages: number
}

const PLAN_ORDER = ['free', 'starter', 'business', 'enterprise']

interface FeatureRequestItem {
  id: string
  tenant_id: string
  tenant_name: string
  tenant_slug: string
  user_email: string
  prompt: string
  feasible: boolean
  proposed_solution: string
  status: string
  created_at: string
}

export default function AdminOverviewPage() {
  const [data, setData] = useState<Overview | null>(null)
  const [health, setHealth] = useState('checking')
  const [error, setError] = useState('')
  const [featureRequests, setFeatureRequests] = useState<FeatureRequestItem[]>([])
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [mfa, setMfa] = useState<{ enabled?: boolean; recovery_codes_remaining?: number }>({})
  const [mfaPassword, setMfaPassword] = useState('')
  const [mfaQr, setMfaQr] = useState('')
  const [mfaCode, setMfaCode] = useState('')
  const [mfaRecovery, setMfaRecovery] = useState<string[]>([])

  useEffect(() => {
    const headers = { Authorization: `Bearer ${localStorage.getItem('platform_token')}` }
    axios
      .get(`${API}/api/v1/platform/overview`, { headers })
      .then((response) => setData(response.data))
      .catch(() => setError('Could not load the client overview.'))
    axios
      .get(`${API}/api/v1/platform/feature-requests`, { headers })
      .then((response) => setFeatureRequests(response.data?.items || []))
      .catch(() => {})
    axios
      .get(`${API}/api/v1/platform/2fa/status`, { headers })
      .then((response) => setMfa(response.data))
      .catch(() => {})
    axios
      .get(`${API}/health`)
      .then((response) => setHealth(response.data?.status === 'healthy' ? 'healthy' : 'unhealthy'))
      .catch(() => setHealth('unreachable'))
  }, [])

  const setupAdminMfa = async () => {
    setError('')
    try {
      const response = await axios.post(
        `${API}/api/v1/platform/2fa/setup`,
        { current_password: mfaPassword },
        { headers: { Authorization: `Bearer ${localStorage.getItem('platform_token')}` } },
      )
      setMfaQr(response.data.qr_data_url)
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not start two-factor setup.')
    }
  }

  const confirmAdminMfa = async () => {
    try {
      const response = await axios.post(
        `${API}/api/v1/platform/2fa/confirm`,
        { code: mfaCode },
        { headers: { Authorization: `Bearer ${localStorage.getItem('platform_token')}` } },
      )
      setMfa({ enabled: true, recovery_codes_remaining: response.data.recovery_codes?.length || 0 })
      setMfaRecovery(response.data.recovery_codes || [])
      setMfaQr('')
      setMfaCode('')
      if (response.data.access_token) localStorage.setItem('platform_token', response.data.access_token)
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not verify authenticator code.')
    }
  }

  const updateRequestStatus = async (tenantId: string, requestId: string, status: string) => {
    setUpdatingId(requestId)
    try {
      const headers = { Authorization: `Bearer ${localStorage.getItem('platform_token')}` }
      const response = await axios.patch(
        `${API}/api/v1/platform/feature-requests/${tenantId}/${requestId}`,
        { status },
        { headers }
      )
      setFeatureRequests((prev) =>
        prev.map((item) =>
          item.id === requestId && item.tenant_id === tenantId
            ? { ...item, status: response.data?.status || status }
            : item
        )
      )
    } catch {
      // ignore transient error
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
            Platform Console
          </p>
          <h1 className="mt-0.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Every client workspace, system health, and AI-captured feature requests.
          </p>
        </div>
        <Link
          href="/admin/clients"
          className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition"
        >
          Manage Clients →
        </Link>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="rounded-lg bg-emerald-50 p-2 text-emerald-700"><ShieldCheck className="h-5 w-5" /></span>
            <div>
              <h2 className="font-semibold text-slate-900">Parent console two-factor authentication</h2>
              <p className="mt-1 text-xs text-slate-500">
                {mfa.enabled
                  ? `Enabled · ${mfa.recovery_codes_remaining || 0} recovery codes left`
                  : 'Use any free authenticator app to require a second factor on admin login.'}
              </p>
            </div>
          </div>
          {!mfa.enabled && !mfaQr && (
            <div className="flex gap-2">
              <input type="password" value={mfaPassword} onChange={(event) => setMfaPassword(event.target.value)} placeholder="Current admin password" className="h-10 rounded-lg border px-3 text-sm" />
              <button type="button" onClick={setupAdminMfa} disabled={!mfaPassword} className="rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50">Set up 2FA</button>
            </div>
          )}
        </div>
        {mfaQr && (
          <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl bg-slate-50 p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={mfaQr} alt="Platform admin authenticator QR" className="h-32 w-32 rounded-lg bg-white p-1" />
            <div className="flex-1">
              <p className="text-xs text-slate-600">Scan with Google Authenticator, Microsoft Authenticator, Aegis, or any TOTP app.</p>
              <div className="mt-2 flex gap-2">
                <input value={mfaCode} onChange={(event) => setMfaCode(event.target.value)} placeholder="6-digit code" className="h-10 rounded-lg border px-3 text-sm" />
                <button type="button" onClick={confirmAdminMfa} className="rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white">Verify</button>
              </div>
            </div>
          </div>
        )}
        {mfaRecovery.length > 0 && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
            <p className="font-semibold">Save these recovery codes now. They are shown once.</p>
            <div className="mt-2 grid grid-cols-2 gap-1 font-mono sm:grid-cols-4">{mfaRecovery.map((code) => <span key={code}>{code}</span>)}</div>
          </div>
        )}
      </section>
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

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold text-slate-900">User Feature Requests &amp; Proposed Solutions</h2>
            <p className="text-xs text-slate-500">
              Unimplemented requests captured from the AI Command Bar with feasibility and AI-proposed implementation plans.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
            {featureRequests.length} {featureRequests.length === 1 ? 'request' : 'requests'}
          </span>
        </div>

        {featureRequests.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">
            No unimplemented feature requests logged yet.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {featureRequests.map((req) => (
              <div
                key={`${req.tenant_id}-${req.id}`}
                className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <span className="font-semibold text-slate-900">{req.tenant_name}</span>
                    <span>({req.user_email || 'unknown user'})</span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-medium ${
                        req.feasible
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {req.feasible ? 'Feasible' : 'Needs Review'}
                    </span>
                    <span className="rounded-full bg-blue-100 px-2 py-0.5 font-medium capitalize text-blue-800">
                      {req.status}
                    </span>
                  </div>
                  <span className="text-xs text-slate-400">
                    {req.created_at ? new Date(req.created_at).toLocaleString() : ''}
                  </span>
                </div>

                <div className="text-sm text-slate-900">
                  <span className="font-medium text-slate-700">User Chat Request: </span>
                  &ldquo;{req.prompt}&rdquo;
                </div>

                <div className="rounded-md border border-slate-200 bg-white p-3 text-xs text-slate-700 whitespace-pre-wrap">
                  <span className="font-semibold text-slate-900">Proposed Solution: </span>
                  {req.proposed_solution}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {(['planned', 'implemented', 'dismissed'] as const).map((statusOption) => (
                    <button
                      key={statusOption}
                      type="button"
                      disabled={updatingId === req.id || req.status === statusOption}
                      onClick={() => updateRequestStatus(req.tenant_id, req.id, statusOption)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize border transition-colors ${
                        req.status === statusOption
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      } disabled:opacity-50`}
                    >
                      {statusOption}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
