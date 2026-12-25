'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import axios from 'axios'
import {
  ArrowRight, CalendarClock, Check, Copy, Headphones, IndianRupee, Loader2,
  Lock, MessageSquare, PlugZap, Smartphone, Sparkles, Star,
} from 'lucide-react'
import { ChatGPTLogo, GeminiLogo } from '@/components/AiBrandLogos'
import type { LucideIcon } from 'lucide-react'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface UseCase {
  id: string
  name: string
  summary: string
  tone: string
  workflows: { name: string; description: string }[]
}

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
  const [plans, setPlans] = useState<Plan[]>([])
  const [planId, setPlanId] = useState('starter')
  const [current, setCurrent] = useState('')
  const [selected, setSelected] = useState('')
  const [customName, setCustomName] = useState('')
  const [customDesc, setCustomDesc] = useState('')
  const [copiedField, setCopiedField] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [planBusy, setPlanBusy] = useState(false)
  const [phone, setPhone] = useState('')
  const [phoneOtp, setPhoneOtp] = useState('')
  const [phoneSent, setPhoneSent] = useState(false)
  const [phoneVerified, setPhoneVerified] = useState(false)
  const [adminVerifiedBypass, setAdminVerifiedBypass] = useState(false)
  const [phoneVerificationRequired, setPhoneVerificationRequired] = useState(false)
  const [phoneBusy, setPhoneBusy] = useState(false)
  const [hiChallenge, setHiChallenge] = useState<{
    qr_data_url: string
    wa_me_url: string
    sender_phone: string
    verify_code: string
  } | null>(null)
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
    setPlanId(tenant.plan === 'business' ? 'professional' : tenant.plan || 'starter')
    const storedUser = JSON.parse(localStorage.getItem('user') || '{}')
    setPhone(storedUser.phone_number || tenant.phone_number || '')
    setPhoneVerified(Boolean(storedUser.phone_verified_at))
    setAdminVerifiedBypass(Boolean(tenant.admin_verified_bypass))
    const headers = { Authorization: `Bearer ${token}` }
    axios
      .get(`${API}/api/v1/auth/plans`)
      .then((response) => setPlans(response.data))
      .catch(() => setError('Could not load plan pricing.'))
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
    axios
      .get(`${API}/api/v1/auth/2fa/status`, { headers })
      .then((response) => {
        setPhone(response.data.phone_number || phone)
        setPhoneVerified(Boolean(response.data.phone_verified_at))
        setAdminVerifiedBypass(Boolean(response.data.admin_verified_bypass))
        setPhoneVerificationRequired(Boolean(response.data.phone_verification_required))
      })
      .catch(() => {})
  }, [router])

  const chosen = cases.find((item) => item.id === selected)
  const activePlan = plans.find((plan) => plan.id === planId)

  const changePlan = async (nextPlan: string) => {
    if (nextPlan === planId || planBusy) return
    setPlanBusy(true)
    setError('')
    try {
      const response = await axios.post(
        `${API}/api/v1/auth/plan`,
        { plan: nextPlan },
        { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } },
      )
      localStorage.setItem('tenant', JSON.stringify(response.data.tenant))
      localStorage.setItem('token', response.data.access_token)
      setPlanId(nextPlan)
      const change = response.data.plan_change
      const delta = change?.monthly_delta_inr
      const impact = delta === null || delta === undefined
        ? 'custom commercial impact'
        : `${delta >= 0 ? '+' : ''}₹${Number(delta).toLocaleString('en-IN')}/month`
      const email = change?.notification?.status === 'sent'
        ? 'confirmation email sent'
        : 'email not configured or failed; change recorded'
      setNotice(`Plan updated to ${response.data.tenant.plan_label} · ${impact} · ${email}.`)
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not change the plan.')
    } finally {
      setPlanBusy(false)
    }

  }

  const requestPhoneOtp = async () => {
    setPhoneBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await axios.post(
        `${API}/api/v1/auth/2fa/phone/hi-challenge`,
        { phone_number: phone },
        { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } },
      )
      setHiChallenge(response.data)
      setNotice('Scan the QR or tap Open WhatsApp to send us a Hi from your number.')
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not start WhatsApp verification.')
    } finally {
      setPhoneBusy(false)
    }
  }

  const checkPhoneHi = async (silent = false) => {
    if (!silent) {
      setPhoneBusy(true)
      setError('')
    }
    try {
      const response = await axios.post(
        `${API}/api/v1/auth/2fa/phone/hi-check`,
        { phone_number: phone },
        { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } },
      )
      if (response.data.verified) {
        setPhone(response.data.phone_number)
        setPhoneVerified(true)
        setHiChallenge(null)
        setPhoneSent(false)
        const user = JSON.parse(localStorage.getItem('user') || '{}')
        localStorage.setItem('user', JSON.stringify({
          ...user,
          phone_number: response.data.phone_number,
          phone_verified_at: response.data.verified_at,
        }))
        setNotice('WhatsApp number verified! You can now continue.')
      } else if (response.data.otp_sent) {
        setHiChallenge(null)
        setPhoneSent(true)
        setNotice(`Hi received! Enter the 6-digit OTP we replied with to ${response.data.masked_phone}.`)
      } else if (!silent) {
        setNotice(response.data.detail || 'Still waiting for your Hi message on WhatsApp.')
      }
    } catch (err: any) {
      if (!silent) {
        setError(err?.response?.data?.detail || 'Could not check WhatsApp verification.')
      }
    } finally {
      if (!silent) setPhoneBusy(false)
    }
  }

  useEffect(() => {
    if (!hiChallenge || phoneVerified || phoneSent) return
    const timer = setInterval(() => {
      checkPhoneHi(true)
    }, 3500)
    return () => clearInterval(timer)
  }, [hiChallenge, phoneVerified, phoneSent])

  const verifyPhoneOtp = async () => {
    setPhoneBusy(true)
    setError('')
    try {
      const response = await axios.post(
        `${API}/api/v1/auth/2fa/phone/verify`,
        { phone_number: phone, code: phoneOtp },
        { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } },
      )
      setPhone(response.data.phone_number)
      setPhoneVerified(true)
      setPhoneSent(false)
      setPhoneOtp('')
      const user = JSON.parse(localStorage.getItem('user') || '{}')
      localStorage.setItem('user', JSON.stringify({
        ...user,
        phone_number: response.data.phone_number,
        phone_verified_at: response.data.verified_at,
      }))
      setNotice('WhatsApp number verified. This number can receive login OTPs and support contact.')
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Phone verification failed.')
    } finally {
      setPhoneBusy(false)
    }
  }

  const choose = async () => {
    if (!selected) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await axios.post(
        `${API}/api/v1/use-cases/apply`,
        selected === 'custom'
          ? {
              use_case: 'custom',
              add_samples: false,
              use_case_name: customName.trim() || `${workspace || 'Custom'} AI Builder`,
              business_description: customDesc.trim() || undefined,
            }
          : { use_case: selected, add_samples: true },
        { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }
      )
      const tenant = JSON.parse(localStorage.getItem('tenant') || '{}')
      localStorage.setItem('tenant', JSON.stringify({
        ...tenant,
        use_case: response.data.use_case,
        use_case_name: response.data.use_case_name,
      }))
      if (selected === 'custom') {
        router.push('/dashboard/settings')
        return
      }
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

        <section className="mt-6 overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-sm">
          <div className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <IndianRupee className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">OpenWA plan</p>
                <h2 className="mt-0.5 text-lg font-semibold text-gray-900">
                  {activePlan?.label || 'Your plan'}{' '}
                  <span className="text-emerald-700">
                    {activePlan?.monthly_inr == null ? '· Custom' : '· Free during launch'}
                  </span>
                </h2>
                <p className="mt-1 text-sm text-gray-600">
                  {activePlan?.included_messages_per_month == null
                    ? 'Custom message allowance'
                    : `${activePlan.included_messages_per_month.toLocaleString('en-IN')} included live WhatsApp messages + ${activePlan.additional_messages_per_month} extra (150 total) per month`}
                  {' · '}
                  {activePlan?.max_workflows == null
                    ? 'Unlimited workflows'
                    : `${activePlan?.max_workflows} workflows`}
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  Free launch period: no monthly fee, message fee, or AI-run fee. A connected OpenWA session and usage limits still apply.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {plans.map((plan) => (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => changePlan(plan.id)}
                  disabled={planBusy || plan.id === planId}
                  className={`min-h-10 rounded-lg border px-3 text-sm font-semibold ${
                    plan.id === planId
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
                  } disabled:cursor-not-allowed disabled:opacity-70`}
                >
                  {plan.label}
                  {' · '}
                  {plan.monthly_inr == null ? 'Custom' : 'Free during launch'}
                </button>
              ))}
            </div>
          </div>
          {planBusy && (
            <div className="border-t border-emerald-100 bg-emerald-50 px-5 py-2 text-xs font-medium text-emerald-800">
              Updating plan…
            </div>
          )}
        </section>

        <section className="mt-4 rounded-2xl border border-blue-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Verified contact</p>
              <h2 className="mt-1 text-lg font-semibold text-gray-900">
                {phoneVerified
                  ? 'WhatsApp number verified'
                  : phoneVerificationRequired
                    ? 'Verify the WhatsApp number'
                    : 'WhatsApp verification temporarily skipped'}
              </h2>
              <p className="mt-1 text-sm text-gray-600">
                {phoneVerificationRequired
                  ? 'To keep WhatsApp spam-free, scan our QR code (or tap Open WhatsApp) and send us a Hi from your number first. We verify as soon as your message arrives.'
                  : 'No IntraFlow platform sender number is connected yet. You can finish onboarding now; verification will switch on automatically once the sender is configured.'}
              </p>
            </div>
            {phoneVerificationRequired && <div className="flex min-w-0 flex-1 flex-col gap-2 sm:max-w-lg sm:flex-row">
              <input
                type="tel"
                value={phone}
                disabled={phoneVerified || Boolean(hiChallenge)}
                onChange={(event) => setPhone(event.target.value)}
                className="min-h-11 flex-1 rounded-lg border border-gray-300 px-3 text-sm text-gray-900 disabled:bg-gray-50"
                placeholder="+91 98765 43210"
              />
              {!phoneVerified && !phoneSent && !hiChallenge && (
                <button type="button" onClick={requestPhoneOtp} disabled={phoneBusy || phone.replace(/\D/g, '').length < 10} className="min-h-11 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white disabled:opacity-50 whitespace-nowrap">
                  {phoneBusy ? 'Preparing QR…' : 'Get Verification QR'}
                </button>
              )}
            </div>}
          </div>
          {phoneVerificationRequired && hiChallenge && !phoneVerified && !phoneSent && (
            <div className="mt-4 grid gap-4 rounded-xl border border-blue-100 bg-blue-50/50 p-4 sm:grid-cols-[140px_1fr] items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={hiChallenge.qr_data_url}
                alt="WhatsApp verification QR"
                className="h-32 w-32 rounded-lg border bg-white p-1.5 mx-auto"
              />
              <div className="space-y-2.5">
                <p className="text-sm font-semibold text-gray-900">
                  1. Scan QR or open WhatsApp &amp; send the pre-filled Hi from <span className="font-mono">+{phone.replace(/\D/g, '')}</span>
                </p>
                <p className="text-xs text-gray-600">
                  Verification code: <code className="rounded bg-white px-1.5 py-0.5 font-mono font-semibold text-gray-900 border">{hiChallenge.verify_code}</code> · Auto-checking every 3.5s
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={hiChallenge.wa_me_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Open WhatsApp &amp; Send Hi
                  </a>
                  <button
                    type="button"
                    onClick={() => checkPhoneHi(false)}
                    disabled={phoneBusy}
                    className="inline-flex min-h-10 items-center rounded-lg bg-gray-900 px-4 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {phoneBusy ? 'Checking…' : "I've sent Hi — Verify"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setHiChallenge(null)}
                    className="inline-flex min-h-10 items-center rounded-lg border border-gray-300 bg-white px-3 text-xs font-medium text-gray-700"
                  >
                    Change number
                  </button>
                </div>
              </div>
            </div>
          )}
          {phoneVerificationRequired && phoneSent && !phoneVerified && (
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <input
                value={phoneOtp}
                onChange={(event) => setPhoneOtp(event.target.value)}
                inputMode="numeric"
                autoComplete="one-time-code"
                className="min-h-11 flex-1 rounded-lg border border-gray-300 px-3 text-lg tracking-[0.35em] text-gray-900"
                placeholder="000000"
              />
              <button type="button" onClick={verifyPhoneOtp} disabled={phoneBusy || !phoneOtp.trim()} className="min-h-11 rounded-lg bg-emerald-600 px-5 text-sm font-semibold text-white disabled:opacity-50">
                {phoneBusy ? 'Verifying…' : 'Verify number'}
              </button>
            </div>
          )}
          {phoneVerificationRequired && <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-950">
            <strong>Use your established WhatsApp number.</strong> The verification OTP is sent by IntraFlow’s connected OpenWA platform session. We do not create or replace your WhatsApp account. Keep Linked Devices active, avoid spam, and never share the code or pairing QR.
          </div>}
        </section>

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

          {/* Custom Business + ChatGPT / Gemini AI Builder option */}
          <button
            type="button"
            onClick={() => setSelected('custom')}
            aria-pressed={selected === 'custom'}
            className={`md:col-span-2 rounded-2xl border bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 p-5 text-left text-white shadow-sm transition ${
              selected === 'custom'
                ? 'border-emerald-400 ring-4 ring-emerald-500/25'
                : 'border-slate-800 hover:border-slate-700 hover:shadow-md'
            }`}
          >
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
                <Sparkles className="h-6 w-6" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="inline-flex items-center rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                        AI Builder {workspace || 'Custom'}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white">
                        <ChatGPTLogo className="h-3 w-3 text-emerald-300" /> ChatGPT
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white">
                        <GeminiLogo className="h-3 w-3" /> Gemini
                      </span>
                    </div>
                    <h2 className="text-lg font-semibold text-white">Custom Business — Setup with ChatGPT or Gemini</h2>
                  </div>
                  <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                    selected === 'custom' ? 'border-emerald-400 bg-emerald-500 text-slate-950' : 'border-white/30 text-transparent'
                  }`}>
                    <Check className="h-3.5 w-3.5" />
                  </span>
                </div>
                <p className="mt-1 text-sm leading-6 text-slate-300">
                  Have a different business? Connect ChatGPT or Gemini via OAuth MCP to automatically configure your business context, Parent Guard guidelines, OpenWA workflows, and testing.
                </p>
              </div>
            </div>
          </button>
        </div>

        {selected === 'custom' && (
          <section className="mt-6 rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <PlugZap className="h-4 w-4 text-emerald-600" />
                  Connect ChatGPT or Gemini to set up {workspace || 'your business'}
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Optionally enter a short focus below, or let ChatGPT / Gemini configure your entire business context &amp; Parent Guard rules via MCP.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 self-start rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 border border-emerald-200">
                <Lock className="h-3.5 w-3.5" />
                OAuth 2.1 PKCE
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Business Use Case Title (optional)</label>
                <input
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="e.g. Wholesale Electronics, Real Estate, Salon"
                  className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">What should WhatsApp automate? (optional)</label>
                <input
                  value={customDesc}
                  onChange={(e) => setCustomDesc(e.target.value)}
                  placeholder="e.g. Share catalog, book visits, answer pricing"
                  className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
                />
              </div>
            </div>

            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 space-y-3">
              <p className="text-xs font-semibold text-blue-950">
                1. Add this OAuth MCP link in ChatGPT Connectors or Gemini:
              </p>
              <div className="flex gap-2">
                <input
                  readOnly
                  value="https://mcp.intraflow.in/mcp"
                  className="flex-1 h-9 rounded-lg border border-blue-200 bg-white px-3 font-mono text-xs text-slate-800"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText('https://mcp.intraflow.in/mcp')
                    setCopiedField('url')
                    setTimeout(() => setCopiedField(''), 1800)
                  }}
                  className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  {copiedField === 'url' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedField === 'url' ? 'Copied' : 'Copy OAuth URL'}
                </button>
              </div>
              <p className="text-[11px] text-blue-900">
                Your ChatGPT / Gemini email should match your IntraFlow email, or sign in with your IntraFlow login ID &amp; password during OAuth consent.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-800">2. Paste this prompt into ChatGPT or Gemini:</p>
                <button
                  type="button"
                  onClick={() => {
                    const p = `Use AI Builder (${workspace || 'IntraFlow'}) to check get_workspace_progress, update my business context & Parent Guard guidelines with update_business_context for ${customName.trim() || workspace || 'my business'}, check OpenWA, and build & test my first workflow.`
                    navigator.clipboard?.writeText(p)
                    setCopiedField('prompt')
                    setTimeout(() => setCopiedField(''), 1800)
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                >
                  {copiedField === 'prompt' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedField === 'prompt' ? 'Copied Prompt' : 'Copy Prompt'}
                </button>
              </div>
              <p className="font-mono text-xs text-slate-700 bg-white rounded-lg border border-slate-200 p-3">
                &ldquo;Use AI Builder ({workspace || 'IntraFlow'}) to check get_workspace_progress, update my business context &amp; Parent Guard guidelines with update_business_context for {customName.trim() || workspace || 'my business'}, check OpenWA, and build &amp; test my first workflow.&rdquo;
              </p>
            </div>
          </section>
        )}
      </main>

      <div className="fixed inset-x-0 bottom-0 border-t border-gray-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Selected</p>
            <p className="truncate text-sm font-semibold text-gray-900">
              {selected === 'custom'
                ? `${customName.trim() || 'Custom Business'} · AI Builder (ChatGPT / Gemini)`
                : chosen
                  ? `${chosen.name} · ${chosen.tone}`
                  : 'Choose a business'}
            </p>
          </div>
          <button
            type="button"
            onClick={choose}
            disabled={!selected || busy || (phoneVerificationRequired && !phoneVerified && !adminVerifiedBypass)}
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-gray-900 px-5 text-sm font-medium text-white hover:bg-gray-800 disabled:bg-gray-300"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
            {busy ? 'Saving…' : phoneVerificationRequired && !phoneVerified && !adminVerifiedBypass ? 'Verify phone to continue' : current && selected === current ? 'Keep this' : 'Continue'}
          </button>
        </div>
      </div>
    </div>
  )
}
