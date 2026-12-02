'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import axios from 'axios'
import {
  ArrowRight, CalendarClock, Check, Headphones, Loader2,
  MessageSquare, Smartphone, Star,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface UseCase {
  id: string
  name: string
  summary: string
  tone: string
  workflows: { name: string; description: string }[]
}

const LOOK: Record<string, { icon: LucideIcon; tile: string; sample: string }> = {
  mobile_shop: {
    icon: Smartphone,
    tile: 'bg-blue-100 text-blue-700',
    sample: 'Do you have the Pixel in stock?',
  },
  software_support: {
    icon: Headphones,
    tile: 'bg-indigo-100 text-indigo-700',
    sample: 'The app crashes when I sign in.',
  },
  doctor_appointments: {
    icon: CalendarClock,
    tile: 'bg-teal-100 text-teal-700',
    sample: 'Can I move my visit to Friday?',
  },
  feedback: {
    icon: Star,
    tile: 'bg-amber-100 text-amber-700',
    sample: 'I would give it a 4.',
  },
}

export default function OnboardingPage() {
  const router = useRouter()
  const [cases, setCases] = useState<UseCase[]>([])
  const [workspace, setWorkspace] = useState('')
  const [current, setCurrent] = useState('')
  const [selected, setSelected] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (!token) {
      router.push('/login')
      return
    }
    const tenant = JSON.parse(localStorage.getItem('tenant') || '{}')
    if (!tenant.plan || tenant.plan === 'free') {
      router.push('/choose-plan')
      return
    }
    setWorkspace(tenant.name || '')
    const headers = { Authorization: `Bearer ${token}` }
    axios
      .get(`${API}/api/v1/use-cases/`, { headers })
      .then((response) => setCases(response.data))
      .catch(() => setError('Could not load use cases.'))
      .finally(() => setLoading(false))
    axios
      .get(`${API}/api/v1/use-cases/current`, { headers })
      .then((response) => {
        const id = response.data.use_case || ''
        setCurrent(id)
        setSelected(id)
      })
      .catch(() => {})
  }, [router])

  const chosen = cases.find((item) => item.id === selected)

  const choose = async () => {
    if (!selected) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await axios.post(
        `${API}/api/v1/use-cases/apply`,
        { use_case: selected, add_samples: true },
        { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }
      )
      const tenant = JSON.parse(localStorage.getItem('tenant') || '{}')
      localStorage.setItem('tenant', JSON.stringify({
        ...tenant,
        use_case: response.data.use_case,
        use_case_name: response.data.use_case_name,
      }))
      const added = response.data.workflows_added || []
      if (added.length > 0) {
        router.push('/dashboard/workflows')
        return
      }
      setCurrent(response.data.use_case)
      setNotice('Workspace context updated. Existing workflows were left as they are.')
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not save this use case.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Link href="/" className="inline-flex items-center gap-2">
          <span className="rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 p-2">
            <MessageSquare className="h-5 w-5 text-white" />
          </span>
          <span className="text-xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
            IntraFlow
          </span>
        </Link>
        {current ? (
          <Link href="/dashboard/workflows" className="text-sm font-medium text-gray-600 hover:text-gray-900">
            Back to workflows
          </Link>
        ) : (
          <p className="text-sm text-gray-500">Step 2 of 2</p>
        )}
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-28 sm:px-6">
        <p className="text-sm font-medium text-blue-700">{workspace || 'Your workspace'}</p>
        <h1 className="mt-1 max-w-2xl text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">
          {current ? 'Change what this workspace handles' : 'What should this workspace handle?'}
        </h1>
        <p className="mt-3 max-w-2xl text-base text-gray-600">
          The parent agent stays inside the business you pick. Sample workflows are added as drafts, and nothing answers on WhatsApp until you set one live.
        </p>

        {error && (
          <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        )}
        {notice && (
          <div className="mt-5 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
            {notice}{' '}
            <Link href="/dashboard/workflows" className="font-medium underline">Open workflows</Link>
          </div>
        )}

        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
          {loading && [0, 1, 2, 3].map((item) => (
            <div key={item} className="h-52 animate-pulse rounded-2xl border border-white bg-white/70" />
          ))}
          {cases.map((item) => {
            const look = LOOK[item.id] || LOOK.mobile_shop
            const Icon = look.icon
            const active = selected === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelected(item.id)}
                aria-pressed={active}
                className={`rounded-2xl border bg-white p-5 text-left shadow-sm transition ${
                  active
                    ? 'border-blue-600 ring-4 ring-blue-100'
                    : 'border-gray-200 hover:border-gray-300 hover:shadow-md'
                }`}
              >
                <div className="flex items-start gap-4">
                  <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${look.tile}`}>
                    <Icon className="h-6 w-6" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="text-lg font-semibold text-gray-900">{item.name}</h2>
                      <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                        active ? 'border-blue-600 bg-blue-600 text-white' : 'border-gray-300 text-transparent'
                      }`}>
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    </div>
                    <p className="mt-1 text-sm leading-6 text-gray-600">{item.summary}</p>
                  </div>
                </div>
                <p className="mt-4 rounded-lg bg-gray-50 px-3 py-2 text-sm leading-6 text-gray-800">
                  <span className="font-medium text-gray-500">Customer </span>“{look.sample}”
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {item.workflows.map((workflow) => (
                    <span key={workflow.name} className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700">
                      {workflow.name}
                    </span>
                  ))}
                  {current === item.id && (
                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">Current</span>
                  )}
                </div>
              </button>
            )
          })}
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 border-t border-gray-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Selected</p>
            <p className="truncate text-sm font-semibold text-gray-900">
              {chosen ? `${chosen.name} · ${chosen.tone}` : 'Choose a business'}
            </p>
          </div>
          <button
            type="button"
            onClick={choose}
            disabled={!selected || busy}
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-gray-900 px-5 text-sm font-medium text-white hover:bg-gray-800 disabled:bg-gray-300"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
            {busy ? 'Saving…' : current && selected === current ? 'Keep this' : 'Continue'}
          </button>
        </div>
      </div>
    </div>
  )
}
