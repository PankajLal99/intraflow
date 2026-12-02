'use client'

import { useEffect, useState } from 'react'
import axios from 'axios'
import { Users } from 'lucide-react'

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
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Team</h1>
        <p className="text-gray-600 mt-1 text-sm sm:text-base">People who can sign in to this workspace.</p>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {notice && <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{notice}</div>}
      <section className="bg-white rounded-xl border shadow-sm divide-y">
        {members.length === 0 && <p className="p-4 text-sm text-gray-600">Loading team…</p>}
        {members.map((member) => (
          <article key={member.id} className="p-4 flex items-start gap-3">
            <div className="h-10 w-10 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
              <Users className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="font-medium text-gray-900 truncate">
                {member.full_name}
                {member.is_you ? <span className="ml-2 text-xs text-gray-500">You</span> : null}
              </p>
              <p className="text-sm text-gray-600 truncate">{member.email}</p>
              <p className="mt-1 text-xs uppercase tracking-wide text-gray-500">{member.role} · {member.status}</p>
            </div>
          </article>
        ))}
      </section>
      <form onSubmit={addMember} className="bg-white rounded-xl border shadow-sm p-4 sm:p-5 space-y-3">
        <h2 className="font-semibold text-gray-900">Add a teammate</h2>
        <input
          required
          value={form.full_name}
          onChange={(event) => setForm({ ...form, full_name: event.target.value })}
          placeholder="Name"
          className="w-full min-h-11 rounded-lg border px-3 text-sm text-gray-900"
        />
        <input
          required
          type="email"
          value={form.email}
          onChange={(event) => setForm({ ...form, email: event.target.value })}
          placeholder="Email"
          className="w-full min-h-11 rounded-lg border px-3 text-sm text-gray-900"
        />
        <input
          required
          type="password"
          minLength={8}
          value={form.password}
          onChange={(event) => setForm({ ...form, password: event.target.value })}
          placeholder="Password, at least 8 characters"
          className="w-full min-h-11 rounded-lg border px-3 text-sm text-gray-900"
        />
        <select
          value={form.role}
          onChange={(event) => setForm({ ...form, role: event.target.value })}
          className="w-full min-h-11 rounded-lg border px-3 text-sm text-gray-900"
        >
          <option value="member">Member</option>
          <option value="admin">Admin</option>
        </select>
        <button
          type="submit"
          disabled={busy}
          className="min-h-11 rounded-lg bg-gray-900 px-4 text-sm font-medium text-white disabled:bg-gray-300"
        >
          {busy ? 'Adding…' : 'Add teammate'}
        </button>
      </form>
    </div>
  )
}
