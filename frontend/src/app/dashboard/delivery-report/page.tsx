'use client'

import { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import { CheckCircle2, RefreshCw, RotateCcw, Send, XCircle, Clock } from 'lucide-react'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface DispatchReport {
  date_ist: string
  totals: {
    total_today: number
    sent_or_queued_today: number
    queued_intraflow_today: number
    skipped_or_failed_today: number
    total_24h: number
  }
  by_event_type: {
    event_type: string
    sent_or_queued: number
    queued_intraflow: number
    skipped_or_failed: number
    total: number
  }[]
  recent: {
    id: string
    created_at: string | null
    event_type: string
    status: string
    tag: string
    group_name: string
    customer_name: string
    customer_phone: string
    has_image: boolean
    can_retry: boolean
    note: string
  }[]
  whatsapp_sessions: {
    session_id: string
    status: string
    phone_number: string
  }[]
}

const SUCCESS_STATUSES = new Set(['sent', 'queued', 'delivered', 'read'])

export default function DeliveryReportPage() {
  const [report, setReport] = useState<DispatchReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<'all' | 'success' | 'failed'>('all')
  const [retryingId, setRetryingId] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const load = async () => {
    setLoading(true)
    try {
      const token = localStorage.getItem('token')
      const res = await axios.get(`${API}/api/v1/analytics/delivery-report`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      setReport(res.data)
    } catch {
      setNotice({ type: 'err', text: 'Could not load delivery report.' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const handleRetry = async (id: string) => {
    setRetryingId(id)
    setNotice(null)
    try {
      const token = localStorage.getItem('token')
      await axios.post(
        `${API}/api/v1/analytics/delivery-report/${id}/retry`,
        {},
        { headers: { Authorization: `Bearer ${token}` } },
      )
      setNotice({ type: 'ok', text: 'Message re-queued via OpenWA.' })
      await load()
    } catch (err: any) {
      setNotice({
        type: 'err',
        text: err?.response?.data?.detail || 'Retry failed.',
      })
    } finally {
      setRetryingId(null)
    }
  }

  const filteredRecent = useMemo(() => {
    if (!report) return []
    return report.recent.filter((item) => {
      const isOk = SUCCESS_STATUSES.has(item.status)
      if (filter === 'success') return isOk
      if (filter === 'failed') return !isOk
      return true
    })
  }, [report, filter])

  const failedTotal = report
    ? report.totals.queued_intraflow_today + report.totals.skipped_or_failed_today
    : 0

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Delivery Report</h1>
          <p className="mt-1 text-sm text-gray-600">
            WhatsApp outbound summary{report ? ` · ${report.date_ist} (IST)` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {report?.whatsapp_sessions.map((s) => (
            <span
              key={s.session_id}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                s.status === 'connected'
                  ? 'border-green-200 bg-green-50 text-green-700'
                  : 'border-amber-200 bg-amber-50 text-amber-700'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  s.status === 'connected' ? 'bg-green-500' : 'bg-amber-500'
                }`}
              />
              {s.session_id} · {s.status}
              {s.phone_number ? ` (${s.phone_number})` : ''}
            </span>
          ))}
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            notice.type === 'ok'
              ? 'border-green-200 bg-green-50 text-green-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-500">Total (Today)</span>
            <Send className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-gray-900">
            {report?.totals.total_today ?? '—'}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-500">Success (Sent / Queued)</span>
            <CheckCircle2 className="h-4 w-4 text-green-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-green-700">
            {report?.totals.sent_or_queued_today ?? '—'}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-500">Failed / Not Sent</span>
            <XCircle className="h-4 w-4 text-red-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-red-700">
            {report ? failedTotal : '—'}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-500">Last 24 Hours</span>
            <Clock className="h-4 w-4 text-gray-500" />
          </div>
          <p className="mt-2 text-3xl font-bold text-gray-900">
            {report?.totals.total_24h ?? '—'}
          </p>
        </div>
      </div>

      {/* Breakdown by Event Type */}
      <div className="rounded-xl border bg-white p-5">
        <h2 className="text-base font-semibold text-gray-900">Summary by Event Type (Today)</h2>
        {report && report.by_event_type.length > 0 ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b text-xs uppercase text-gray-500">
                <tr>
                  <th className="py-2 pr-4">Event Type</th>
                  <th className="py-2 pr-4">Success</th>
                  <th className="py-2 pr-4">Pending / Not Joined</th>
                  <th className="py-2 pr-4">Skipped / Failed</th>
                  <th className="py-2">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {report.by_event_type.map((row) => (
                  <tr key={row.event_type}>
                    <td className="py-2.5 pr-4 font-mono text-xs text-gray-800">{row.event_type}</td>
                    <td className="py-2.5 pr-4 font-semibold text-green-700">{row.sent_or_queued}</td>
                    <td className="py-2.5 pr-4 font-semibold text-amber-700">{row.queued_intraflow}</td>
                    <td className="py-2.5 pr-4 font-semibold text-red-700">{row.skipped_or_failed}</td>
                    <td className="py-2.5 font-semibold text-gray-900">{row.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-3 text-sm text-gray-500">
            {loading ? 'Loading…' : 'No outbound dispatches recorded today.'}
          </p>
        )}
      </div>

      {/* Recent Dispatches with Retry */}
      <div className="rounded-xl border bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-gray-900">Recent Dispatches (Last 50)</h2>
          <div className="flex gap-1 rounded-lg border bg-gray-50 p-1 text-xs font-medium">
            {([
              ['all', 'All'],
              ['success', 'Success'],
              ['failed', 'Failed / Pending'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-md px-3 py-1.5 transition ${
                  filter === key ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-left text-xs">
            <thead className="border-b bg-gray-50 text-gray-500">
              <tr>
                <th className="px-3 py-2.5">Time (IST)</th>
                <th className="px-3 py-2.5">Event</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Group / Tag</th>
                <th className="px-3 py-2.5">Recipient</th>
                <th className="px-3 py-2.5">Reason / Note</th>
                <th className="px-3 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filteredRecent.map((item) => {
                const isOk = SUCCESS_STATUSES.has(item.status)
                return (
                  <tr key={item.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2.5 whitespace-nowrap text-gray-600">
                      {item.created_at
                        ? new Date(`${item.created_at}Z`).toLocaleTimeString('en-IN', {
                            timeZone: 'Asia/Kolkata',
                            hour12: false,
                          })
                        : '—'}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-gray-800">{item.event_type}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-block rounded px-2 py-0.5 font-medium ${
                          isOk
                            ? 'bg-green-50 text-green-700'
                            : item.status === 'queued_intraflow'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {item.status === 'queued'
                          ? 'sent'
                          : item.status === 'queued_intraflow'
                            ? 'not sent'
                            : item.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-gray-700">
                      {item.group_name || '—'}
                      {item.tag ? <span className="ml-1 text-gray-400">({item.tag})</span> : null}
                    </td>
                    <td className="px-3 py-2.5 text-gray-600">
                      {item.customer_name || item.customer_phone || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-gray-600 max-w-sm whitespace-normal break-words">
                      {item.note || (item.has_image ? 'Image' : 'Text')}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {!isOk && (
                        <button
                          type="button"
                          onClick={() => handleRetry(item.id)}
                          disabled={retryingId === item.id}
                          className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                        >
                          <RotateCcw className={`h-3 w-3 ${retryingId === item.id ? 'animate-spin' : ''}`} />
                          Retry
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
              {filteredRecent.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-gray-500">
                    {loading ? 'Loading…' : 'No dispatches match this filter.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
