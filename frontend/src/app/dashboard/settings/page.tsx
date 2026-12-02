'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import axios from 'axios'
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
        { headers: headers() }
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
    <div className="space-y-5 max-w-2xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Settings</h1>
        <p className="text-gray-600 mt-1 text-sm sm:text-base">Workspace name, your profile, and password.</p>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {notice && <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{notice}</div>}
      {!data && !error && <p className="text-gray-600">Loading settings…</p>}
      {data && (
        <div className="bg-white rounded-xl border shadow-sm p-4 sm:p-5">
          <h2 className="font-semibold text-gray-900">Workspace context</h2>
          {data.workspace.use_case_name ? (
            <>
              <p className="mt-2 text-sm text-gray-900">{data.workspace.use_case_name} · {data.workspace.tone}</p>
              <p className="mt-1 text-sm text-gray-600">{data.workspace.business_description}</p>
            </>
          ) : (
            <p className="mt-2 text-sm text-gray-600">No use case yet. The parent agent has no business context.</p>
          )}
          <Link href="/onboarding" className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-blue-700">
            {data.workspace.use_case_name ? 'Change use case' : 'Choose a use case'}
          </Link>
        </div>
      )}
      {data && (
        <form onSubmit={save} className="bg-white rounded-xl border shadow-sm p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <p className="rounded-lg bg-gray-50 px-3 py-2 text-gray-700">Plan <span className="block font-semibold text-gray-900">{planLabel(data.workspace)}</span></p>
            <p className="rounded-lg bg-gray-50 px-3 py-2 text-gray-700">Workflows <span className="block font-semibold text-gray-900">{limitLabel(data.workspace.max_workflows)}</span></p>
            <p className="rounded-lg bg-gray-50 px-3 py-2 text-gray-700">Messages / month <span className="block font-semibold text-gray-900">{limitLabel(data.workspace.max_messages_per_month)}</span></p>
          </div>
          <label className="block text-sm text-gray-700">
            Workspace name
            <input
              value={workspaceName}
              onChange={(event) => setWorkspaceName(event.target.value)}
              className="mt-1 w-full min-h-11 rounded-lg border px-3 text-gray-900"
            />
          </label>
          <label className="block text-sm text-gray-700">
            Your name
            <input
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              className="mt-1 w-full min-h-11 rounded-lg border px-3 text-gray-900"
            />
          </label>
          <p className="text-sm text-gray-600">Email {data.profile.email} · {data.profile.role}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              placeholder="Current password"
              className="min-h-11 rounded-lg border px-3 text-sm text-gray-900"
            />
            <input
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="New password"
              className="min-h-11 rounded-lg border px-3 text-sm text-gray-900"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="min-h-11 rounded-lg bg-gray-900 px-4 text-sm font-medium text-white disabled:bg-gray-300"
          >
            {busy ? 'Saving…' : 'Save settings'}
          </button>
        </form>
      )}
    </div>
  )
}
