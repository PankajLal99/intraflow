'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import axios from 'axios'
import { KeyRound, Layers, Sparkles } from 'lucide-react'
import { limitLabel, planLabel } from '@/lib/workspace'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface SettingsData {
  workspace: {
    name: string
    slug: string
    plan: string
    plan_label?: string
    status: string
    max_workflows: number | null
    max_messages_per_month: number | null
    use_case: string | null
    use_case_name: string | null
    business_description: string
    tone: string
  }
  profile: { full_name: string; email: string; role: string }
}

export default function SettingsPage() {
  const [data, setData] = useState<SettingsData | null>(null)
  const [workspaceName, setWorkspaceName] = useState('')
  const [fullName, setFullName] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` })

  useEffect(() => {
    axios
      .get(`${API}/api/v1/settings/`, { headers: headers() })
      .then((response) => {
        setData(response.data)
        setWorkspaceName(response.data.workspace.name)
        setFullName(response.data.profile.full_name)
      })
      .catch(() => setError('Could not load settings.'))
  }, [])

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await axios.put(
        `${API}/api/v1/settings/`,
        {
          workspace_name: workspaceName,
          full_name: fullName,
          current_password: currentPassword || undefined,
          new_password: newPassword || undefined,
        },
        { headers: headers() },
      )
      setData(response.data)
      setCurrentPassword('')
      setNewPassword('')
      const tenant = JSON.parse(localStorage.getItem('tenant') || '{}')
      const user = JSON.parse(localStorage.getItem('user') || '{}')
      localStorage.setItem('tenant', JSON.stringify({ ...tenant, name: response.data.workspace.name }))
      localStorage.setItem('user', JSON.stringify({ ...user, full_name: response.data.profile.full_name }))
      setNotice('Settings saved.')
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not save settings.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
          Workspace Configuration
        </p>
        <h1 className="mt-0.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage your business context, plan quotas, profile, and password.
        </p>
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
      {!data && !error && <p className="text-sm text-slate-500">Loading settings…</p>}

      {data && (
        <div className="grid gap-6 md:grid-cols-3">
          {/* Left: Context & Quotas */}
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Layers className="h-4 w-4 text-emerald-600" />
                Plan &amp; Quotas
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                  <span className="text-slate-500">Plan</span>
                  <span className="font-semibold text-slate-900">{planLabel(data.workspace)}</span>
                </div>
                <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                  <span className="text-slate-500">Workflows</span>
                  <span className="font-semibold text-slate-900">{limitLabel(data.workspace.max_workflows)}</span>
                </div>
                <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                  <span className="text-slate-500">Messages / mo</span>
                  <span className="font-semibold text-slate-900">{limitLabel(data.workspace.max_messages_per_month)}</span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Sparkles className="h-4 w-4 text-emerald-600" />
                Business Context
              </div>
              {data.workspace.use_case_name ? (
                <>
                  <p className="text-xs font-medium text-slate-800">
                    {data.workspace.use_case_name} · {data.workspace.tone}
                  </p>
                  <p className="text-xs leading-relaxed text-slate-500">
                    {data.workspace.business_description}
                  </p>
                </>
              ) : (
                <p className="text-xs text-slate-500">
                  No use case configured yet.
                </p>
              )}
              <Link
                href="/onboarding"
                className="inline-flex items-center pt-1 text-xs font-semibold text-emerald-700 hover:underline"
              >
                {data.workspace.use_case_name ? 'Update business context →' : 'Configure use case →'}
              </Link>
            </div>
          </div>

          {/* Right: Profile & Security Form */}
          <form
            onSubmit={save}
            className="md:col-span-2 rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <KeyRound className="h-4 w-4 text-emerald-600" />
              Profile &amp; Security
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-medium text-slate-600">
                Workspace Name
                <input
                  value={workspaceName}
                  onChange={(event) => setWorkspaceName(event.target.value)}
                  className="mt-1 w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </label>
              <label className="block text-xs font-medium text-slate-600">
                Your Name
                <input
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  className="mt-1 w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </label>
            </div>

            <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              Signed in as <span className="font-semibold text-slate-900">{data.profile.email}</span> ·{' '}
              <span className="capitalize">{data.profile.role}</span>
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-3">
              <p className="text-xs font-semibold text-slate-700">Change Password (optional)</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  placeholder="Current password"
                  className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  placeholder="New password"
                  className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="h-10 rounded-xl bg-slate-900 px-5 text-sm font-medium text-white hover:bg-slate-800 disabled:bg-slate-300 transition"
            >
              {busy ? 'Saving…' : 'Save Settings'}
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
