'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import axios from 'axios'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  MessageCircle,
  MessageSquare,
  QrCode,
  RefreshCw,
  Settings,
  Share2,
  ShieldCheck,
  Users,
} from 'lucide-react'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface OpenWASession {
  id: string
  session_id: string
  phone_number: string
  status: string
  last_connected_at?: string | null
}

interface Analytics {
  workflows: { total: number; draft: number; active: number; paused: number }
  conversations: { total: number; steered: number; completed: number }
  messages: { inbound: number; outbound: number }
}

const QA_STEPS = [
  {
    id: 'qr_scan',
    title: '1. Open WhatsApp QR & Scan on Phone',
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
      'Verify your WhatsApp group invite link and alert numbers in Groups.',
    href: '/dashboard/groups',
    cta: 'View Groups',
  },
  {
    id: 'test_checkin',
    title: '4. Test First WhatsApp Message or Attendance Event',
    detail:
      'Send a test message in WhatsApp Chats or trigger an attendance event.',
    href: '/dashboard/conversations',
    cta: 'Open Chats',
  },
]

export default function DashboardPage() {
  const [workspace, setWorkspace] = useState('')
  const [sessions, setSessions] = useState<OpenWASession[]>([])
  const [analytics, setAnalytics] = useState<Analytics | null>(null)
  const [groupCount, setGroupCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState(false)
  const [checked, setChecked] = useState<Record<string, boolean>>({})

  const loadWorkspaceData = () => {
    const token = localStorage.getItem('token')
    if (!token) return
    const auth = { Authorization: `Bearer ${token}` }
    setLoading(true)

    Promise.all([
      axios.get(`${API}/api/v1/whatsapp/sessions`, { headers: auth }).catch(() => ({ data: [] })),
      axios.get(`${API}/api/v1/analytics/`, { headers: auth }).catch(() => ({ data: null })),
      axios.get(`${API}/api/v1/whatsapp/groups`, { headers: auth }).catch(() => ({ data: { groups: [] } })),
    ])
      .then(([sessRes, anaRes, grpRes]) => {
        const rows = Array.isArray(sessRes.data) ? sessRes.data : []
        const ow = rows.filter((s: OpenWASession) => !/^\d+$/.test(s.session_id))
        setSessions(ow)
        if (anaRes.data) setAnalytics(anaRes.data)
        const groups = Array.isArray(grpRes.data?.groups) ? grpRes.data.groups : []
        setGroupCount(groups.length)

        // Auto-complete onboarding steps based on live state
        const connected = ow.some((s: OpenWASession) => s.status === 'connected')
        setChecked((prev) => ({
          ...prev,
          ...(connected ? { qr_scan: true, verify_connected: true } : {}),
          ...(groups.length > 0 ? { verify_group: true } : {}),
        }))
      })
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
    loadWorkspaceData()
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
  const isConnected = sessions.some((s) => s.status === 'connected')
  const totalMessages = (analytics?.messages?.inbound || 0) + (analytics?.messages?.outbound || 0)

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
            WhatsApp Business Workspace
          </p>
          <h1 className="mt-0.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            {workspace || 'Dashboard'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {isConnected
              ? 'Your WhatsApp number is connected and ready for live chats, groups, and notifications.'
              : 'Link your WhatsApp number via QR code to unlock the full workspace.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadWorkspaceData}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <Link
            href="/dashboard/conversations"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#00a884] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#008f6f] transition"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Open WhatsApp Chats
          </Link>
        </div>
      </div>

      {/* Live WhatsApp Connection Banner */}
      <div className={`rounded-2xl border bg-white p-5 sm:p-6 shadow-sm ${isConnected ? 'border-emerald-200' : 'border-amber-200'}`}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${isConnected ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}>
              {isConnected ? <MessageCircle className="h-6 w-6" /> : <QrCode className="h-6 w-6" />}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  {isConnected ? 'WhatsApp Connected (OpenWA)' : 'Connect Your WhatsApp (OpenWA QR)'}
                </h2>
                {!loading && (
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
                  ? `Session: ${primarySession.session_id}${primarySession.phone_number ? ` · +${primarySession.phone_number.replace(/^\+/, '')}` : ''}`
                  : 'Open Settings to create and scan your OpenWA QR session.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isConnected && (
              <button
                type="button"
                onClick={copyQrLink}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied Link' : 'Copy QR Link'}
              </button>
            )}
            <Link
              href="/dashboard/settings#openwa-qr"
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                isConnected
                  ? 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  : 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-700'
              }`}
            >
              {isConnected ? 'Manage Connection' : 'Open QR Scanner'}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* Onboarding Checklist: Automatically disappears once WhatsApp is connected */}
      {!loading && !isConnected && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              <h2 className="text-base font-semibold text-slate-900">
                Onboarding Steps
              </h2>
            </div>
            <span className="text-xs font-medium text-slate-500">
              {Object.values(checked).filter(Boolean).length} / {QA_STEPS.length} completed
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
        </div>
      )}

      {/* Full Application Workspace View (Live Stats & App Options) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/dashboard/conversations"
          className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-[#00a884]/50 hover:shadow"
        >
          <div className="flex items-center justify-between">
            <div className="rounded-xl bg-emerald-50 p-2.5 text-[#00a884]">
              <MessageSquare className="h-5 w-5" />
            </div>
            <ArrowUpRight className="h-4 w-4 text-slate-300 group-hover:text-slate-600" />
          </div>
          <p className="mt-4 text-2xl font-bold text-slate-900">{analytics?.conversations?.total ?? 0}</p>
          <p className="text-sm font-semibold text-slate-700">WhatsApp Chats</p>
          <p className="mt-1 text-xs text-slate-500">View live inbox &amp; start new chats</p>
        </Link>

        <Link
          href="/dashboard/conversations"
          className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-sky-300 hover:shadow"
        >
          <div className="flex items-center justify-between">
            <div className="rounded-xl bg-sky-50 p-2.5 text-sky-600">
              <MessageCircle className="h-5 w-5" />
            </div>
            <ArrowUpRight className="h-4 w-4 text-slate-300 group-hover:text-slate-600" />
          </div>
          <p className="mt-4 text-2xl font-bold text-slate-900">{totalMessages}</p>
          <p className="text-sm font-semibold text-slate-700">Total Messages</p>
          <p className="mt-1 text-xs text-slate-500">
            {analytics?.messages?.inbound ?? 0} inbound · {analytics?.messages?.outbound ?? 0} outbound
          </p>
        </Link>

        <Link
          href="/dashboard/groups"
          className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-violet-300 hover:shadow"
        >
          <div className="flex items-center justify-between">
            <div className="rounded-xl bg-violet-50 p-2.5 text-violet-600">
              <Share2 className="h-5 w-5" />
            </div>
            <ArrowUpRight className="h-4 w-4 text-slate-300 group-hover:text-slate-600" />
          </div>
          <p className="mt-4 text-2xl font-bold text-slate-900">{groupCount}</p>
          <p className="text-sm font-semibold text-slate-700">Groups &amp; Alerts</p>
          <p className="mt-1 text-xs text-slate-500">Attendance &amp; broadcast rules</p>
        </Link>

        <Link
          href="/dashboard/settings"
          className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300 hover:shadow"
        >
          <div className="flex items-center justify-between">
            <div className="rounded-xl bg-slate-100 p-2.5 text-slate-700">
              <Settings className="h-5 w-5" />
            </div>
            <ArrowUpRight className="h-4 w-4 text-slate-300 group-hover:text-slate-600" />
          </div>
          <p className="mt-4 text-2xl font-bold text-slate-900">{sessions.length}</p>
          <p className="text-sm font-semibold text-slate-700">Device &amp; Settings</p>
          <p className="mt-1 text-xs text-slate-500">QR pairing, guardrails &amp; profile</p>
        </Link>
      </div>

      {/* Quick Actions */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Quick Actions</h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Link
            href="/dashboard/conversations"
            className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 hover:border-[#00a884] hover:bg-emerald-50/40 transition"
          >
            <div className="flex items-center gap-3">
              <Users className="h-4 w-4 text-[#00a884]" />
              <span className="text-sm font-medium text-slate-800">Start New WhatsApp Chat</span>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-400" />
          </Link>

          <Link
            href="/dashboard/groups"
            className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 hover:border-violet-400 hover:bg-violet-50/40 transition"
          >
            <div className="flex items-center gap-3">
              <Share2 className="h-4 w-4 text-violet-600" />
              <span className="text-sm font-medium text-slate-800">Manage Attendance Groups</span>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-400" />
          </Link>

          <Link
            href="/dashboard/settings#openwa-qr"
            className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 hover:border-slate-400 hover:bg-slate-100/70 transition"
          >
            <div className="flex items-center gap-3">
              <QrCode className="h-4 w-4 text-slate-700" />
              <span className="text-sm font-medium text-slate-800">Linked Device &amp; QR</span>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-400" />
          </Link>
        </div>
      </div>
    </div>
  )
}
