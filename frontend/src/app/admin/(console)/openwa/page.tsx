'use client'

import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { ExternalLink, Loader2, LogOut, MessageCircle, QrCode, RefreshCw } from 'lucide-react'
import { API } from '@/lib/workspace'

interface AdminOpenWASession {
  session_id: string
  openwa_uuid: string
  tenant_id: string | null
  tenant_name: string
  tenant_slug: string
  phone: string
  push_name: string
  status: string
  engine_loaded: boolean
  last_error: string
  connected_at: string | null
  last_active: string | null
}

export default function AdminOpenWAPage() {
  const [sessions, setSessions] = useState<AdminOpenWASession[]>([])
  const [reachable, setReachable] = useState(true)
  const [gatewayError, setGatewayError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busySession, setBusySession] = useState<string | null>(null)
  const [qrBySession, setQrBySession] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState('')

  const authHeaders = useCallback(
    () => ({ Authorization: `Bearer ${localStorage.getItem('platform_token')}` }),
    [],
  )

  const loadSessions = useCallback(() => {
    setLoading(true)
    axios
      .get(`${API}/api/v1/platform/openwa/sessions`, { headers: authHeaders() })
      .then((res) => {
        setReachable(Boolean(res.data?.gateway_reachable))
        setGatewayError(res.data?.gateway_error || '')
        setSessions(res.data?.sessions || [])
      })
      .catch(() => setGatewayError('Could not load OpenWA gateway status.'))
      .finally(() => setLoading(false))
  }, [authHeaders])

  useEffect(() => {
    loadSessions()
  }, [loadSessions])

  const fetchQr = async (sessionId: string) => {
    setBusySession(sessionId)
    setNotice('')
    try {
      const res = await axios.post(
        `${API}/api/v1/platform/openwa/sessions/${encodeURIComponent(sessionId)}/qr`,
        {},
        { headers: authHeaders() },
      )
      if (res.data?.qr_code) {
        setQrBySession((prev) => ({ ...prev, [sessionId]: res.data.qr_code }))
      } else {
        setNotice(`Session ${sessionId} status: ${res.data?.status || 'initializing'}. Refresh in 3s if QR is still booting.`)
      }
      loadSessions()
    } catch (err: any) {
      setGatewayError(err?.response?.data?.detail || `Could not get QR for ${sessionId}.`)
    } finally {
      setBusySession(null)
    }
  }

  const logoutSession = async (sessionId: string) => {
    setBusySession(sessionId)
    setNotice('')
    try {
      await axios.post(
        `${API}/api/v1/platform/openwa/sessions/${encodeURIComponent(sessionId)}/logout`,
        {},
        { headers: authHeaders() },
      )
      setQrBySession((prev) => {
        const copy = { ...prev }
        delete copy[sessionId]
        return copy
      })
      setNotice(`Disconnected ${sessionId}.`)
      loadSessions()
    } catch (err: any) {
      setGatewayError(err?.response?.data?.detail || `Could not disconnect ${sessionId}.`)
    } finally {
      setBusySession(null)
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
            Super Admin · Central Gateway
          </p>
          <h1 className="mt-0.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            OpenWA Gateway
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            One central multi-session OpenWA gateway for all customer workspaces — auto-authenticated via your Platform Admin session.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="https://openwa.intraflow.in"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Raw Docker UI
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <button
            type="button"
            onClick={loadSessions}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Sessions
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-xl border bg-white px-4 py-3 text-sm">
        <span
          className={`h-2.5 w-2.5 rounded-full ${reachable ? 'bg-emerald-500' : 'bg-rose-500'}`}
        />
        <span className="font-medium text-slate-800">
          {reachable ? 'Central OpenWA Gateway Online' : 'Central OpenWA Gateway Unreachable'}
        </span>
        {gatewayError && <span className="text-xs text-rose-600">· {gatewayError}</span>}
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      <div className="space-y-3">
        {loading && sessions.length === 0 && (
          <div className="rounded-2xl border bg-white p-6 text-sm text-slate-500">
            Loading all customer OpenWA sessions…
          </div>
        )}

        {!loading && sessions.length === 0 && (
          <div className="rounded-2xl border bg-white p-6 text-sm text-slate-500">
            No OpenWA sessions found yet.
          </div>
        )}

        {sessions.map((s) => {
          const isReady = s.status === 'ready' || s.status === 'connected'
          const qr = qrBySession[s.session_id]
          return (
            <div
              key={s.session_id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <MessageCircle className="h-4 w-4 text-emerald-600" />
                  <span className="font-mono text-sm font-bold text-slate-900">{s.session_id}</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      isReady
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {s.status}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                    {s.tenant_name}
                  </span>
                </div>

                <p className="text-xs text-slate-600">
                  Phone: <span className="font-medium">{s.phone || 'Not paired'}</span>
                  {s.push_name ? ` · ${s.push_name}` : ''}
                  {s.engine_loaded ? ' · Engine Loaded' : ''}
                </p>

                {s.last_error && (
                  <p className="text-xs text-rose-600">Last error: {s.last_error}</p>
                )}

                <div className="flex flex-wrap gap-2 pt-2">
                  {!isReady && (
                    <button
                      type="button"
                      onClick={() => fetchQr(s.session_id)}
                      disabled={busySession === s.session_id}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      {busySession === s.session_id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <QrCode className="h-3.5 w-3.5" />
                      )}
                      Show / Refresh QR
                    </button>
                  )}
                  {isReady && (
                    <button
                      type="button"
                      onClick={() => logoutSession(s.session_id)}
                      disabled={busySession === s.session_id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Disconnect
                    </button>
                  )}
                </div>
              </div>

              {!isReady && qr && (
                <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qr.startsWith('data:') ? qr : `data:image/png;base64,${qr}`}
                    alt={`QR for ${s.session_id}`}
                    className="h-44 w-44 object-contain"
                  />
                  <span className="mt-1 text-[11px] text-slate-500">Scan via WhatsApp Linked Devices</span>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
