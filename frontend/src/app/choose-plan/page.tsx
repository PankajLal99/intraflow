'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import axios from 'axios'
import { CheckCircle2, Loader2, MessageSquare } from 'lucide-react'
import { API, limitLabel, nextWorkspacePath, storeCustomerSession, type TenantSession } from '@/lib/workspace'

interface Plan {
  id: string
  label: string
  description: string
  monthly_inr: number | null
  max_workflows: number | null
  max_messages_per_month: number | null
  included_messages_per_month: number | null
  additional_messages_per_month: number | null
}

export default function ChoosePlanPage() {
  const router = useRouter()
  const [plans, setPlans] = useState<Plan[]>([])
  const [selected, setSelected] = useState('professional')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (!token) {
      router.push('/login')
      return
    }
    const tenant = JSON.parse(localStorage.getItem('tenant') || '{}') as TenantSession
    if (tenant.plan && tenant.plan !== 'free') {
      router.push(nextWorkspacePath(tenant))
      return
    }
    axios
      .get(`${API}/api/v1/auth/plans`)
      .then((response) => {
        setPlans(response.data)
        if (response.data.some((plan: Plan) => plan.id === 'professional')) {
          setSelected('professional')
        } else if (response.data[0]) {
          setSelected(response.data[0].id)
        }
      })
      .catch(() => setError('Could not load plans.'))
      .finally(() => setLoading(false))
  }, [router])

  const choose = async () => {
    setBusy(true)
    setError('')
    try {
      const response = await axios.post(
        `${API}/api/v1/auth/plan`,
        { plan: selected },
        { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } },
      )
      storeCustomerSession(response.data)
      router.push(nextWorkspacePath(response.data.tenant))
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not save that plan.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-5">
        <Link href="/" className="inline-flex items-center gap-2">
          <span className="rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 p-2">
            <MessageSquare className="h-5 w-5 text-white" />
          </span>
          <span className="text-xl font-bold text-gray-900">IntraFlow</span>
        </Link>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-16">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-gray-900">Choose a plan</h1>
          <p className="mt-2 text-gray-600">Your workspace opens after you pick a plan. Payment comes later.</p>
        </div>
        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        )}
        {loading ? (
          <p className="text-center text-gray-600">Loading plans…</p>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-3">
              {plans.map((plan) => (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setSelected(plan.id)}
                  className={`rounded-2xl border bg-white p-6 text-left transition ${
                    selected === plan.id ? 'border-blue-600 shadow-lg' : 'border-gray-200 hover:border-blue-300'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <h2 className="text-xl font-bold text-gray-900">{plan.label}</h2>
                    {selected === plan.id && <CheckCircle2 className="h-5 w-5 text-blue-600" />}
                  </div>
                  <p className="mt-2 text-sm text-gray-600">{plan.description}</p>
                  <p className="mt-3 text-2xl font-bold text-gray-900">
                    {plan.monthly_inr === null ? 'Custom' : 'Free during launch'}
                  </p>
                  <ul className="mt-4 space-y-2 text-sm text-gray-700">
                    <li>{plan.included_messages_per_month ?? 0} included live messages + {plan.additional_messages_per_month ?? 0} extra (150 total)</li>
                    <li>{plan.max_workflows == null ? 'Unlimited workflows' : `${plan.max_workflows} workflows`}</li>
                    <li>No platform, message, or AI-run charge during launch</li>
                  </ul>
                </button>
              ))}
            </div>
            <div className="mt-8 text-center">
              <button
                type="button"
                onClick={choose}
                disabled={busy || !selected}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-8 py-3 font-semibold text-white disabled:opacity-50"
              >
                {busy && <Loader2 className="h-5 w-5 animate-spin" />}
                Continue
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
