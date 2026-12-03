'use client'

import { useEffect, useState } from 'react'
import axios from 'axios'
import { UserPlus, Users } from 'lucide-react'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface Member {
  id: string
  full_name: string
  email: string
  role: string
  status: string
  is_you: boolean
}

export default function TeamPage() {
  const [members, setMembers] = useState<Member[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({ full_name: '', email: '', password: '', role: 'member' })

  const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` })

  const load = async () => {
    const response = await axios.get(`${API}/api/v1/team/`, { headers: headers() })
    setMembers(response.data)
  }

  useEffect(() => {
    load().catch(() => setError('Could not load the team.'))
  }, [])

  const addMember = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await axios.post(`${API}/api/v1/team/`, form, { headers: headers() })
      setForm({ full_name: '', email: '', password: '', role: 'member' })
      setNotice('Teammate added. They can sign in with that email.')
      await load()
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not add that teammate.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
            Access Control
          </p>
          <h1 className="mt-0.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Team Members
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage people who can sign in, build workflows, and reply in this workspace.
          </p>
        </div>
        <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700">
          {members.length} {members.length === 1 ? 'member' : 'members'}
        </span>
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

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="lg:col-span-2 rounded-2xl border border-slate-200/80 bg-white shadow-sm divide-y divide-slate-100">
          {members.length === 0 && (
            <p className="p-6 text-sm text-slate-500">Loading team…</p>
          )}
          {members.map((member) => (
            <article key={member.id} className="p-4 sm:p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-10 w-10 rounded-full bg-slate-900 text-white flex items-center justify-center text-sm font-semibold shrink-0">
                  {member.full_name?.[0]?.toUpperCase() || <Users className="h-4 w-4" />}
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">
                    {member.full_name}
                    {member.is_you && (
                      <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-700">
                        You
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-slate-500 truncate">{member.email}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-700">
                  {member.role}
                </span>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium capitalize text-emerald-700">
                  {member.status}
                </span>
              </div>
            </article>
          ))}
        </section>

        <form
          onSubmit={addMember}
          className="h-fit rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-3.5"
        >
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-emerald-600" />
            <h2 className="font-semibold text-slate-900">Invite Teammate</h2>
          </div>
          <input
            required
            value={form.full_name}
            onChange={(event) => setForm({ ...form, full_name: event.target.value })}
            placeholder="Full name"
            className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
          />
          <input
            required
            type="email"
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
            placeholder="Work email"
            className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
          />
          <input
            required
            type="password"
            minLength={8}
            value={form.password}
            onChange={(event) => setForm({ ...form, password: event.target.value })}
            placeholder="Password (min 8 chars)"
            className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
          />
          <select
            value={form.role}
            onChange={(event) => setForm({ ...form, role: event.target.value })}
            className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
          >
            <option value="member">Member</option>
            <option value="admin">Admin</option>
          </select>
          <button
            type="submit"
            disabled={busy}
            className="w-full h-10 rounded-xl bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:bg-slate-300 transition"
          >
            {busy ? 'Adding…' : 'Add Teammate'}
          </button>
        </form>
      </div>
    </div>
  )
}
