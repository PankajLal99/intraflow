'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import axios from 'axios'
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Copy,
  Check,
  QrCode,
  RefreshCw,
  Share2,
  ShieldCheck,
} from 'lucide-react'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface OpenWASession {
  id: string
  session_id: string
  phone_number: string
  status: string
  last_connected_at?: string | null
}

const QA_STEPS = [
  {
    id: 'qr_scan',
    title: '1. Open OpenWA QR & Scan on Phone',
    detail:
      'Open Settings → WhatsApp QR Pairing, click "Show QR Code", and scan it from WhatsApp Business → Linked Devices → Link a Device.',
    href: '/dashboard/settings#openwa-qr',
    cta: 'Open QR Scanner',
  },
  {
    id: 'verify_connected',
    title: '2. Confirm Session Status is Connected',
    detail:
      'Wait 3–5 seconds after scanning until the session badge switches from "Waiting for QR Scan" to "Connected".',
    href: '/dashboard/settings#openwa-qr',
    cta: 'Check Status',
  },
  {
    id: 'verify_group',
    title: '3. Confirm Attendance Group & Alert Numbers',
    detail:
      'Verify the WhatsApp attendance group invite link and alert numbers (919009747829, 918305486161) are active.',
    href: '/dashboard/groups',
    cta: 'View Groups',
  },
  {
    id: 'test_checkin',
    title: '4. Test Employee Check-In / Check-Out',
    detail:
      'Mark an employee check-in or check-out in Inventory Manager / Salary Book and confirm it dispatches via OpenWA.',
    href: '/dashboard/conversations',
    cta: 'View Logs',
  },
  {
    id: 'verify_delivery',
    title: '5. Verify Delivery & Anti-Ban Pacing',
    detail:
      'Confirm the check-in message arrived in the WhatsApp group and on both phone numbers. Avoid bulk/rapid test loops.',
  },
]

export default function DashboardPage() {
  const [workspace, setWorkspace] = useState('')
  const [sessions, setSessions] = useState<OpenWASession[]>([])
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState(false)
  const [checked, setChecked] = useState<Record<string, boolean>>({})

  const loadSessions = () => {
    const token = localStorage.getItem('token')
    if (!token) return
    setLoading(true)
    axios
      .get(`${API}/api/v1/whatsapp/sessions`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((res) => {
        const rows = Array.isArray(res.data) ? res.data : []
        setSessions(rows.filter((s: OpenWASession) => !/^\d+$/.test(s.session_id)))
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    const tenant = JSON.parse(localStorage.getItem('tenant') || '{}')
    setWorkspace(tenant.name || '')
    try {
      const saved = JSON.parse(localStorage.getItem('openwa_qa_checks') || '{}')
      setChecked(saved)
    } catch {
      // ignore
    }
    loadSessions()
  }, [])

  const toggleCheck = (id: string) => {
    setChecked((prev) => {
      const next = { ...prev, [id]: !prev[id] }
      localStorage.setItem('openwa_qa_checks', JSON.stringify(next))
      return next
    })
  }

  const copyQrLink = () => {
    const url = `${window.location.origin}/dashboard/settings#openwa-qr`
    navigator.clipboard?.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const primarySession = sessions[0]
  const isConnected = primarySession?.status === 'connected'

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
          OpenWA Workspace
        </p>
        <h1 className="mt-0.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          {workspace || 'Dashboard'}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Scan your WhatsApp QR code and complete the onboarding QA steps below.
        </p>
      </div>

      {/* OpenWA Link Shortcut Card */}
      <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <QrCode className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  OpenWA QR Pairing Shortcut
                </h2>
                {!loading && primarySession && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      isConnected
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {isConnected ? 'Connected' : 'Waiting for QR Scan'}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-slate-600">
                {primarySession
                  ? `Session: ${primarySession.session_id}${primarySession.phone_number ? ` (${primarySession.phone_number})` : ''}`
                  : 'Open Settings to create and scan your OpenWA QR session.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadSessions}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
            <button
              type="button"
              onClick={copyQrLink}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied Link' : 'Copy QR Link'}
            </button>
            <Link
              href="/dashboard/settings#openwa-qr"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 transition"
            >
              Open QR Scanner
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* QA Steps of Onboarding */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            <h2 className="text-base font-semibold text-slate-900">
              Onboarding QA Steps
            </h2>
          </div>
          <span className="text-xs font-medium text-slate-500">
            {Object.values(checked).filter(Boolean).length} / {QA_STEPS.length} verified
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {QA_STEPS.map((step) => {
            const done = Boolean(checked[step.id])
            return (
              <div key={step.id} className="flex items-start justify-between gap-4 py-3.5 first:pt-1 last:pb-1">
                <button
                  type="button"
                  onClick={() => toggleCheck(step.id)}
                  className="flex items-start gap-3 text-left group"
                >
                  {done ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  ) : (
                    <Circle className="mt-0.5 h-5 w-5 shrink-0 text-slate-300 group-hover:text-slate-400" />
                  )}
                  <div>
                    <p className={`text-sm font-semibold ${done ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                      {step.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 leading-5">
                      {step.detail}
                    </p>
                  </div>
                </button>

                {step.href && (
                  <Link
                    href={step.href}
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    {step.cta}
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                )}
              </div>
            )
          })}
        </div>

        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <Share2 className="h-3.5 w-3.5 text-slate-400" />
            Attendance Group &amp; Numbers configured in Groups
          </span>
          <Link href="/dashboard/groups" className="font-medium text-emerald-700 hover:underline">
            Open Groups →
          </Link>
        </div>
      </div>
    </div>
  )
}
