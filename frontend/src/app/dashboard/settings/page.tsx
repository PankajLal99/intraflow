'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import axios from 'axios'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Layers,
  MessageCircle,
  PlugZap,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { limitLabel, planLabel } from '@/lib/workspace'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

type GuardMode = 'fast_hybrid' | 'monitor_only' | 'strict_inline_llm'

interface MCPKeyMeta {
  id: string
  name: string
  prefix: string
  created_at: string
  created_by?: string
}

interface SettingsData {
  workspace: {
    name: string
    slug: string
    plan: string
    plan_label?: string
    billing_mode?: string
    website_connection_enabled?: boolean
    status: string
    max_workflows: number | null
    max_messages_per_month: number | null
    use_case: string | null
    use_case_name: string | null
    business_description: string
    tone: string
  }
  profile: { full_name: string; email: string; role: string }
  guard_settings?: {
    parent_guard_mode: GuardMode
    builder_model: string
    allowed_topics: string[]
    blocked_topics: string[]
    auto_reply_enabled?: boolean
    auto_morning_stock_enabled?: boolean
    allowed_auto_events?: string[]
  }
  mcp_connect?: {
    server_url: string
    local_url: string
    keys: MCPKeyMeta[]
  }
}

interface OpenWASessionItem {
  id: string
  session_id: string
  phone_number: string
  status: string
  qr_code?: string | null
  last_connected_at?: string | null
  note?: string
}

interface FlaggedConversationItem {
  conversation_id: string
  contact_name: string
  phone_number: string
  workflow: string
  blocked: boolean
  reason: string
  flagged_at: string | null
  resolved: boolean
  recent_messages: { direction: string; content: string; created_at: string | null }[]
}

interface MetaTokenStatus {
  configured: boolean
  masked_token: string
  source: string
  is_valid: boolean
  is_permanent: boolean
  token_type: string
  expires_at: string | null
  expires_label: string
  scopes: string[]
  error_message: string
  phone_number_id: string
  waba_id: string
  business_id: string
  partner_business_id?: string
  phone_info?: {
    display_phone_number?: string
    verified_name?: string
    name_status?: string
    code_verification_status?: string
    quality_rating?: string
    status?: string
    account_mode?: string
    health_status?: {
      can_send_message?: string
    }
  } | null
  whatsapp_manager_url?: string
  system_users_url: string
}

interface WebsiteConnectionStatus {
  configured: boolean
  website_url: string
  username: string
  has_password: boolean
  auth_ok: boolean
  connected: boolean
  http_status: number | null
  intraflow_api_url?: string
  error?: string | null
  last_connected_at?: string | null
}

const BUILDER_MODEL_PRESETS = [
  { value: '', label: 'Workspace Default (.env LLM_MODEL)' },
  { value: 'openai/gpt-4.1-mini', label: 'OpenAI GPT-4.1 Mini (Fast & Smart)' },
  { value: 'openai/gpt-4o-mini', label: 'OpenAI GPT-4o Mini (Ultra Low Cost)' },
  { value: 'google/gemini-2.5-flash', label: 'Google Gemini 2.5 Flash (Low Cost · Long Context)' },
  { value: 'anthropic/claude-3.5-haiku', label: 'Anthropic Claude 3.5 Haiku' },
]

export default function SettingsPage() {
  const [data, setData] = useState<SettingsData | null>(null)
  const [workspaceName, setWorkspaceName] = useState('')
  const [fullName, setFullName] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')

  // AI Cost & Guardrail summary (read-only)
  const [guardMode, setGuardMode] = useState<GuardMode>('fast_hybrid')
  const [builderModel, setBuilderModel] = useState('')
  const [allowedTopicsInput, setAllowedTopicsInput] = useState('')
  const [blockedTopicsInput, setBlockedTopicsInput] = useState('')
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(true)
  const [allowedAutoEvents, setAllowedAutoEvents] = useState<string[]>([])

  // MCP Auto-Connect state
  const [mcpKeyName, setMcpKeyName] = useState('ChatGPT / Gemini')
  const [mcpBusy, setMcpBusy] = useState(false)
  const [mintedKey, setMintedKey] = useState<{
    token: string
    auto_connect_url: string
    server_url: string
    name: string
  } | null>(null)
  const [copiedField, setCopiedField] = useState<string>('')

  // Flagged Conversations Monitor
  const [flaggedItems, setFlaggedItems] = useState<FlaggedConversationItem[]>([])
  const [flaggedLoading, setFlaggedLoading] = useState(false)

  // Meta Permanent Access Token (PAT)
  const [metaStatus, setMetaStatus] = useState<MetaTokenStatus | null>(null)
  const [metaTokenInput, setMetaTokenInput] = useState('')
  const [metaAppId, setMetaAppId] = useState('')
  const [metaAppSecret, setMetaAppSecret] = useState('')
  const [showExchangeFields, setShowExchangeFields] = useState(false)
  const [metaBusy, setMetaBusy] = useState(false)
  const [mfaStatus, setMfaStatus] = useState<{ enabled: boolean; phone_number?: string; phone_verified_at?: string; recovery_codes_remaining?: number }>({ enabled: false })
  const [mfaPassword, setMfaPassword] = useState('')
  const [mfaCode, setMfaCode] = useState('')
  const [mfaQr, setMfaQr] = useState('')
  const [mfaSecret, setMfaSecret] = useState('')
  const [mfaRecoveryCodes, setMfaRecoveryCodes] = useState<string[]>([])
  const [mfaBusy, setMfaBusy] = useState(false)

  // OpenWA QR Pairing
  const [openwaSessions, setOpenwaSessions] = useState<OpenWASessionItem[]>([])
  const [openwaBusy, setOpenwaBusy] = useState(false)
  const [openwaNote, setOpenwaNote] = useState('')
  const [isPlatformAdminView, setIsPlatformAdminView] = useState(false)

  // Connected Website (POS / ERP) — shown only for custom/enabled workspaces
  const [websiteStatus, setWebsiteStatus] = useState<WebsiteConnectionStatus | null>(null)
  const [websiteUrl, setWebsiteUrl] = useState('')
  const [websiteUsername, setWebsiteUsername] = useState('')
  const [websitePassword, setWebsitePassword] = useState('')
  const [websiteBusy, setWebsiteBusy] = useState(false)

  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const headers = useCallback(
    () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` }),
    [],
  )

  const syncFormFromSettings = (payload: SettingsData) => {
    setData(payload)
    setWorkspaceName(payload.workspace.name)
    setFullName(payload.profile.full_name)
    if (payload.guard_settings) {
      setGuardMode(payload.guard_settings.parent_guard_mode || 'fast_hybrid')
      setBuilderModel(payload.guard_settings.builder_model || '')
      setAllowedTopicsInput((payload.guard_settings.allowed_topics || []).join(', '))
      setBlockedTopicsInput((payload.guard_settings.blocked_topics || []).join(', '))
      setAutoReplyEnabled(payload.guard_settings.auto_reply_enabled ?? true)
      setAllowedAutoEvents(payload.guard_settings.allowed_auto_events || [])
    }
  }

  const loadFlagged = useCallback(() => {
    setFlaggedLoading(true)
    axios
      .get(`${API}/api/v1/analytics/flagged?limit=8`, { headers: headers() })
      .then((res) => setFlaggedItems(res.data?.items || []))
      .catch(() => {})
      .finally(() => setFlaggedLoading(false))
  }, [headers])

  const loadMetaStatus = useCallback(() => {
    axios
      .get(`${API}/api/v1/settings/meta-token/status`, { headers: headers() })
      .then((res) => setMetaStatus(res.data))
      .catch(() => {})
  }, [headers])

  const loadOpenwaSessions = useCallback(() => {
    axios
      .get(`${API}/api/v1/whatsapp/sessions`, { headers: headers() })
      .then((res) => setOpenwaSessions(Array.isArray(res.data) ? res.data : []))
      .catch(() => {})
  }, [headers])

  const loadMfaStatus = useCallback(() => {
    axios
      .get(`${API}/api/v1/auth/2fa/status`, { headers: headers() })
      .then((response) => setMfaStatus(response.data))
      .catch(() => {})
  }, [headers])

  const loadWebsiteStatus = useCallback(() => {
    axios
      .get(`${API}/api/v1/settings/website-connection`, { headers: headers() })
      .then((res) => {
        const s: WebsiteConnectionStatus = res.data
        setWebsiteStatus(s)
        if (s.website_url) setWebsiteUrl(s.website_url)
        if (s.username) setWebsiteUsername(s.username)
      })
      .catch(() => {})
  }, [headers])

  useEffect(() => {
    setIsPlatformAdminView(localStorage.getItem('impersonating') === '1')
    axios
      .get(`${API}/api/v1/settings/`, { headers: headers() })
      .then((response) => {
        syncFormFromSettings(response.data)
        if (response.data?.workspace?.website_connection_enabled) {
          loadWebsiteStatus()
        }
      })
      .catch(() => setError('Could not load settings.'))
    loadFlagged()
    loadMetaStatus()
    loadOpenwaSessions()
    loadMfaStatus()
  }, [headers, loadFlagged, loadMetaStatus, loadOpenwaSessions, loadMfaStatus, loadWebsiteStatus])

  const setupMfa = async () => {
    setMfaBusy(true)
    setError('')
    try {
      const response = await axios.post(
        `${API}/api/v1/auth/2fa/setup`,
        { current_password: mfaPassword },
        { headers: headers() },
      )
      setMfaQr(response.data.qr_data_url)
      try {
        const uri = response.data.otpauth_uri || ''
        const parsed = uri ? new URL(uri) : null
        setMfaSecret(parsed?.searchParams.get('secret') || '')
      } catch {
        setMfaSecret('')
      }
      setNotice('Scan the QR with any free authenticator app, then enter the 6-digit code.')
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not start authenticator setup.')
    } finally {
      setMfaBusy(false)
    }
  }

  const confirmMfa = async () => {
    setMfaBusy(true)
    setError('')
    try {
      const response = await axios.post(
        `${API}/api/v1/auth/2fa/confirm`,
        { code: mfaCode },
        { headers: headers() },
      )
      setMfaRecoveryCodes(response.data.recovery_codes || [])
      setMfaQr('')
      setMfaSecret('')
      setMfaCode('')
      setMfaPassword('')
      if (response.data.access_token) localStorage.setItem('token', response.data.access_token)
      loadMfaStatus()
      setNotice('Authenticator two-factor verification is enabled. Save the recovery codes now.')
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not verify authenticator code.')
    } finally {
      setMfaBusy(false)
    }
  }

  const fetchOpenwaQr = async (sessionId: string) => {
    setOpenwaBusy(true)
    setOpenwaNote('')
    setError('')
    try {
      const res = await axios.post(
        `${API}/api/v1/whatsapp/sessions/${encodeURIComponent(sessionId)}/qr`,
        {},
        { headers: headers() },
      )
      const updated: OpenWASessionItem = res.data
      setOpenwaSessions((prev) => {
        const exists = prev.some((s) => s.session_id === updated.session_id)
        return exists
          ? prev.map((s) => (s.session_id === updated.session_id ? updated : s))
          : [updated, ...prev]
      })
      if (updated.note) setOpenwaNote(updated.note)
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not fetch WhatsApp QR code.')
    } finally {
      setOpenwaBusy(false)
    }
  }

  const refreshOpenwaStatus = async (sessionId: string) => {
    try {
      const res = await axios.get(
        `${API}/api/v1/whatsapp/sessions/${encodeURIComponent(sessionId)}/status`,
        { headers: headers() },
      )
      const updated: OpenWASessionItem = res.data
      setOpenwaSessions((prev) =>
        prev.map((s) => (s.session_id === updated.session_id ? updated : s)),
      )
      if (updated.status === 'connected') {
        setNotice(`WhatsApp connected on session ${updated.session_id}!`)
      }
    } catch {
      // ignore background poll failures
    }
  }

  const createDefaultOpenwaSession = async () => {
    setOpenwaBusy(true)
    setError('')
    try {
      const slug = data?.workspace?.slug || 'workspace'
      const res = await axios.post(
        `${API}/api/v1/whatsapp/sessions`,
        { session_id: `${slug}-wa` },
        { headers: headers() },
      )
      const created: OpenWASessionItem = res.data
      setOpenwaSessions((prev) => [created, ...prev])
      await fetchOpenwaQr(created.session_id)
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not create WhatsApp session.')
      setOpenwaBusy(false)
    }
  }

  const disconnectOpenwaSession = async (sessionId: string) => {
    setOpenwaBusy(true)
    setError('')
    try {
      await axios.delete(
        `${API}/api/v1/whatsapp/sessions/${encodeURIComponent(sessionId)}`,
        { headers: headers() },
      )
      setOpenwaSessions((prev) => prev.filter((s) => s.session_id !== sessionId))
      setNotice(`Disconnected session ${sessionId}.`)
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not disconnect session.')
    } finally {
      setOpenwaBusy(false)
    }
  }

  useEffect(() => {
    const pendingWithQr = openwaSessions.filter(
      (s) => !/^\d+$/.test(s.session_id) && s.status !== 'connected' && s.qr_code,
    )
    if (pendingWithQr.length === 0) return
    const timer = setInterval(() => {
      pendingWithQr.forEach((s) => refreshOpenwaStatus(s.session_id))
    }, 3500)
    return () => clearInterval(timer)
  }, [openwaSessions])

  const saveProfile = async (event: React.FormEvent) => {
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
        { headers: headers() },
      )
      syncFormFromSettings(response.data)
      setCurrentPassword('')
      setNewPassword('')
      const tenant = JSON.parse(localStorage.getItem('tenant') || '{}')
      const user = JSON.parse(localStorage.getItem('user') || '{}')
      localStorage.setItem('tenant', JSON.stringify({ ...tenant, name: response.data.workspace.name }))
      localStorage.setItem('user', JSON.stringify({ ...user, full_name: response.data.profile.full_name }))
      setNotice('Profile & workspace settings saved.')
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not save settings.')
    } finally {
      setBusy(false)
    }
  }

  const generateMcpKey = async () => {
    setMcpBusy(true)
    setError('')
    setNotice('')
    try {
      const res = await axios.post(
        `${API}/api/v1/settings/mcp-keys`,
        { name: mcpKeyName.trim() || 'ChatGPT / Gemini' },
        { headers: headers() },
      )
      setMintedKey({
        token: res.data.token,
        auto_connect_url: res.data.auto_connect_url,
        server_url: res.data.server_url,
        name: res.data.key?.name || mcpKeyName,
      })
      const refreshed = await axios.get(`${API}/api/v1/settings/`, { headers: headers() })
      syncFormFromSettings(refreshed.data)
      setNotice('Workspace MCP Auto-Connect key generated. Copy your URL below — it is shown once.')
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not generate MCP key.')
    } finally {
      setMcpBusy(false)
    }
  }

  const revokeMcpKey = async (keyId: string) => {
    setError('')
    setNotice('')
    try {
      const res = await axios.delete(`${API}/api/v1/settings/mcp-keys/${keyId}`, {
        headers: headers(),
      })
      setData((prev) =>
        prev
          ? {
              ...prev,
              mcp_connect: {
                server_url: prev.mcp_connect?.server_url || 'https://mcp.intraflow.in/mcp',
                local_url: prev.mcp_connect?.local_url || 'http://localhost:8092/mcp',
                keys: res.data.keys || [],
              },
            }
          : prev,
      )
      setNotice('MCP key revoked immediately.')
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not revoke MCP key.')
    }
  }

  const saveMetaPat = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!metaTokenInput.trim()) return
    setMetaBusy(true)
    setError('')
    setNotice('')
    try {
      const res = await axios.post(
        `${API}/api/v1/settings/meta-token`,
        {
          access_token: metaTokenInput.trim(),
          app_id: showExchangeFields ? metaAppId.trim() || undefined : undefined,
          app_secret: showExchangeFields ? metaAppSecret.trim() || undefined : undefined,
        },
        { headers: headers() },
      )
      setMetaStatus(res.data)
      setMetaTokenInput('')
      setMetaAppSecret('')
      setNotice(
        res.data?.exchanged
          ? 'Exchanged & verified Meta token saved to workspace.'
          : 'Meta WhatsApp PAT verified & saved to workspace.',
      )
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Meta rejected this access token.')
    } finally {
      setMetaBusy(false)
    }
  }

  const checkWebsiteConnection = async () => {
    setWebsiteBusy(true)
    setError('')
    try {
      const res = await axios.get(`${API}/api/v1/settings/website-connection`, { headers: headers() })
      setWebsiteStatus(res.data)
      if (res.data?.website_url) setWebsiteUrl(res.data.website_url)
      if (res.data?.username) setWebsiteUsername(res.data.username)
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not check website connection.')
    } finally {
      setWebsiteBusy(false)
    }
  }

  const autoConnectWebsite = async (event: React.FormEvent) => {
    event.preventDefault()
    setWebsiteBusy(true)
    setError('')
    setNotice('')
    try {
      const res = await axios.post(
        `${API}/api/v1/settings/website-connection/connect`,
        {
          website_url: websiteUrl.trim() || undefined,
          username: websiteUsername.trim() || undefined,
          password: websitePassword || undefined,
        },
        { headers: headers() },
      )
      setWebsiteStatus(res.data)
      setWebsitePassword('')
      setNotice('Website auto-connected and IntraFlow PAT refreshed!')
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not auto-connect website.')
    } finally {
      setWebsiteBusy(false)
    }
  }

  const resolveFlagged = async (conversationId: string) => {
    try {
      await axios.post(
        `${API}/api/v1/analytics/flagged/${conversationId}/resolve`,
        { note: 'Reviewed from Workspace Settings' },
        { headers: headers() },
      )
      setFlaggedItems((prev) => prev.filter((item) => item.conversation_id !== conversationId))
      setNotice('Flagged conversation marked resolved.')
    } catch {
      setError('Could not resolve flagged conversation.')
    }
  }

  const copyText = (field: string, value: string) => {
    navigator.clipboard.writeText(value)
    setCopiedField(field)
    setTimeout(() => setCopiedField(''), 2000)
  }

  const mcpJsonSnippet = mintedKey
    ? JSON.stringify(
        {
          mcpServers: {
            intraflow: {
              url: mintedKey.auto_connect_url,
              headers: {
                Authorization: `Bearer ${mintedKey.token}`,
              },
            },
          },
        },
        null,
        2,
      )
    : ''

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
          Workspace Configuration
        </p>
        <h1 className="mt-0.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Settings &amp; AI Control
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Connect ChatGPT / Gemini / Claude via MCP, review your AI Guardrail configuration, and manage workspace security.
        </p>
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
      {!data && !error && <p className="text-sm text-slate-500">Loading settings…</p>}

      {data && (
        <>
          {/* Connected Website (POS / ERP) — only for custom / enabled workspaces */}
          {data.workspace.website_connection_enabled && (
          <div id="website-connection" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
                  <span>Connected Website (POS / ERP)</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      websiteStatus?.connected
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {websiteStatus === null
                      ? 'Checking…'
                      : websiteStatus.connected
                      ? 'Connected'
                      : 'Not Connected'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Authenticate with your website username &amp; password so IntraFlow can verify status and auto-refresh its PAT without SSH.
                </p>
              </div>
              <button
                type="button"
                onClick={checkWebsiteConnection}
                disabled={websiteBusy}
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {websiteBusy ? 'Checking…' : 'Check Status'}
              </button>
            </div>

            {websiteStatus && !websiteStatus.connected && websiteStatus.error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {websiteStatus.error}
              </div>
            )}

            <form onSubmit={autoConnectWebsite} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Website API URL</label>
                <input
                  type="url"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://api.your-erp.com"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Username</label>
                <input
                  type="text"
                  value={websiteUsername}
                  onChange={(e) => setWebsiteUsername(e.target.value)}
                  placeholder="Website username"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Password</label>
                <input
                  type="password"
                  value={websitePassword}
                  onChange={(e) => setWebsitePassword(e.target.value)}
                  placeholder={websiteStatus?.has_password ? 'Saved (leave blank to keep)' : 'Enter website password'}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-xs text-slate-500">
                  {websiteStatus?.last_connected_at
                    ? `Last connected: ${new Date(websiteStatus.last_connected_at).toLocaleString()}`
                    : 'Not auto-connected yet'}
                </span>
                <button
                  type="submit"
                  disabled={websiteBusy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {websiteBusy ? 'Connecting…' : 'Auto-Connect Website'}
                </button>
              </div>
            </form>
          </div>
          )}

          {/* OpenWA WhatsApp QR Pairing */}
          <div id="openwa-qr" className="rounded-2xl border border-emerald-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
                  <MessageCircle className="h-4 w-4 text-emerald-600" />
                  WhatsApp QR Pairing
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Link your WhatsApp / WhatsApp Business phone by scanning the QR code under <strong>Linked Devices → Link a Device</strong>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {openwaSessions.filter((s) => !/^\d+$/.test(s.session_id)).length === 0 && (
                  <button
                    type="button"
                    onClick={createDefaultOpenwaSession}
                    disabled={openwaBusy}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {openwaBusy ? 'Starting…' : 'Create & Show QR'}
                  </button>
                )}
              </div>
            </div>

            {openwaNote && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                {openwaNote}
              </div>
            )}

            <div className="space-y-3">
              {openwaSessions
                .filter((s) => !/^\d+$/.test(s.session_id))
                .map((s) => (
                  <div key={s.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-slate-900">{s.session_id}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            s.status === 'connected'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {s.status === 'connected' ? 'Connected' : 'Waiting for QR Scan'}
                        </span>
                      </div>
                      {s.phone_number && (
                        <p className="text-xs text-slate-600">Number: {s.phone_number}</p>
                      )}
                      <div className="flex flex-wrap gap-2 pt-2">
                        {s.status !== 'connected' && (
                          <button
                            type="button"
                            onClick={() => fetchOpenwaQr(s.session_id)}
                            disabled={openwaBusy}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                          >
                            {openwaBusy ? 'Loading QR…' : s.qr_code ? 'Refresh QR' : 'Show QR Code'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => refreshOpenwaStatus(s.session_id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Check Status
                        </button>
                        <button
                          type="button"
                          onClick={() => disconnectOpenwaSession(s.session_id)}
                          disabled={openwaBusy}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                        >
                          Disconnect
                        </button>
                      </div>
                    </div>

                    {s.status !== 'connected' && s.qr_code && (
                      <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={s.qr_code.startsWith('data:') ? s.qr_code : `data:image/png;base64,${s.qr_code}`}
                          alt={`WhatsApp QR for ${s.session_id}`}
                          className="h-48 w-48 object-contain"
                        />
                        <span className="mt-1.5 text-[11px] text-slate-500">Auto-checks every 3.5s</span>
                      </div>
                    )}
                  </div>
                ))}
            </div>
          </div>

          {/* 0. Meta WhatsApp Cloud API — Hidden while using OpenWA */}
          {(() => { const showMetaPat = false; return showMetaPat })() && (
          <form
            onSubmit={saveMetaPat}
            className={`rounded-2xl border p-5 sm:p-6 shadow-sm space-y-4 bg-white ${
              metaStatus && !metaStatus.is_valid
                ? 'border-rose-300/90'
                : 'border-emerald-200/80'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
                  <MessageCircle className="h-4 w-4 text-emerald-600" />
                  Meta WhatsApp Cloud API — Permanent Access Token (PAT)
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Phone ID <code className="rounded bg-slate-100 px-1 py-0.5">{metaStatus?.phone_number_id || '1507186875804050'}</code> · WABA{' '}
                  <code className="rounded bg-slate-100 px-1 py-0.5">{metaStatus?.waba_id || '1494785562549420'}</code>
                  {metaStatus?.business_id && (
                    <> · Business <code className="rounded bg-slate-100 px-1 py-0.5">{metaStatus.business_id}</code></>
                  )}
                  {metaStatus?.phone_info?.display_phone_number && (
                    <>
                      {' '}· <span className="font-medium text-slate-700">{metaStatus.phone_info.display_phone_number} ({metaStatus.phone_info.verified_name})</span>
                      {metaStatus.phone_info.account_mode && (
                        <> · <span className="font-semibold text-emerald-700">{metaStatus.phone_info.account_mode}</span></>
                      )}
                      {metaStatus.phone_info.health_status?.can_send_message && (
                        <> · <span className="text-emerald-700">Messaging {metaStatus.phone_info.health_status.can_send_message}</span></>
                      )}
                    </>
                  )}
                  {metaStatus?.whatsapp_manager_url && (
                    <>
                      {' '}·{' '}
                      <a
                        href={metaStatus.whatsapp_manager_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-0.5 font-medium text-emerald-700 hover:underline"
                      >
                        WhatsApp Manager <ExternalLink className="h-3 w-3" />
                      </a>
                    </>
                  )}
                </p>
              </div>
              {metaStatus && (
                <span
                  className={`inline-flex items-center self-start rounded-full px-2.5 py-1 text-[11px] font-semibold border ${
                    metaStatus.is_permanent
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : metaStatus.is_valid
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}
                >
                  {metaStatus.is_permanent
                    ? 'Active · Permanent System User PAT'
                    : metaStatus.is_valid
                      ? `Active · Expires ${metaStatus.expires_label}`
                      : 'Expired — Paste Meta System User PAT'}
                </span>
              )}
            </div>

            {metaStatus && !metaStatus.is_valid && metaStatus.error_message && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                <span className="font-semibold">Meta status:</span> {metaStatus.error_message}
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs text-slate-700 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">How to generate a non-expiring Meta PAT (2 mins):</span>
                <a
                  href={metaStatus?.system_users_url || 'https://business.facebook.com/latest/settings/system_users?business_id=597024933500161'}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                >
                  Open Meta System Users <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <ol className="list-decimal list-inside space-y-0.5 text-[11px] text-slate-600">
                <li>Click <strong>Add</strong> → create an <strong>Admin</strong> System User (e.g. <code>IntraFlow Bot</code>).</li>
                <li>Click <strong>Assign Assets</strong> → <strong>WhatsApp Accounts</strong> → select your WABA → toggle <strong>Full Control</strong>.</li>
                <li>Click <strong>Generate New Token</strong> → choose your App → set Expiration to <strong>Never</strong> → select <code>whatsapp_business_messaging</code> &amp; <code>whatsapp_business_management</code>.</li>
                <li>Paste the <code>EAA...</code> token below and click <strong>Verify &amp; Save Meta PAT</strong>.</li>
              </ol>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="password"
                value={metaTokenInput}
                onChange={(e) => setMetaTokenInput(e.target.value)}
                placeholder={
                  metaStatus?.masked_token
                    ? `Current: ${metaStatus.masked_token} — paste new System User PAT (EAA...)`
                    : 'Paste Meta Permanent Access Token (EAA...)'
                }
                className="flex-1 h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={metaBusy || !metaTokenInput.trim()}
                className="h-10 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:bg-emerald-300 transition whitespace-nowrap"
              >
                {metaBusy ? 'Verifying…' : 'Verify & Save Meta PAT'}
              </button>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowExchangeFields((v) => !v)}
                className="text-[11px] font-medium text-slate-500 hover:text-slate-800 underline"
              >
                {showExchangeFields ? 'Hide 24h token exchange fields' : 'Have a 24h User Token + App ID & App Secret? Exchange for 60-day token'}
              </button>
              {showExchangeFields && (
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <input
                    value={metaAppId}
                    onChange={(e) => setMetaAppId(e.target.value)}
                    placeholder="Meta App ID"
                    className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900"
                  />
                  <input
                    type="password"
                    value={metaAppSecret}
                    onChange={(e) => setMetaAppSecret(e.target.value)}
                    placeholder="Meta App Secret"
                    className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900"
                  />
                </div>
              )}
            </div>
          </form>
          )}

          {/* 1. Connect ChatGPT / Gemini / Claude (MCP Auto-Connect) */}
          <div className="rounded-2xl border border-emerald-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
                  <PlugZap className="h-4 w-4 text-emerald-600" />
                  Connect ChatGPT, Gemini, Claude or Cursor (MCP Auto-Connect)
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Generate a workspace-scoped MCP URL so external Frontier AIs can build 40-node workflows, test WhatsApp turns, and monitor flagged chats directly in <span className="font-medium text-slate-700">{data.workspace.name}</span>.
                </p>
              </div>
              <span className="inline-flex items-center self-start rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                Multi-Tenant Streamable HTTP
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                value={mcpKeyName}
                onChange={(e) => setMcpKeyName(e.target.value)}
                placeholder="Connector label (e.g. ChatGPT Pro, Gemini, Cursor)"
                className="flex-1 h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={generateMcpKey}
                disabled={mcpBusy}
                className="h-10 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:bg-emerald-300 transition whitespace-nowrap"
              >
                {mcpBusy ? 'Generating…' : 'Generate Auto-Connect Key'}
              </button>
            </div>

            {mintedKey && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-emerald-900">
                    New Auto-Connect Credentials ({mintedKey.name}) — copy now, shown once
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-emerald-800">
                    1-Click Auto-Connect URL (ChatGPT / Claude / Gemini Web Connectors)
                  </label>
                  <div className="flex gap-2">
                    <input
                      readOnly
                      value={mintedKey.auto_connect_url}
                      className="flex-1 h-9 rounded-lg border border-emerald-200 bg-white px-3 font-mono text-xs text-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() => copyText('url', mintedKey.auto_connect_url)}
                      className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800"
                    >
                      {copiedField === 'url' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedField === 'url' ? 'Copied' : 'Copy URL'}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-[11px] font-semibold uppercase tracking-wide text-emerald-800">
                      MCP JSON Config (Cursor / Claude Desktop / Antigravity)
                    </label>
                    <button
                      type="button"
                      onClick={() => copyText('json', mcpJsonSnippet)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline"
                    >
                      {copiedField === 'json' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedField === 'json' ? 'Copied JSON' : 'Copy JSON'}
                    </button>
                  </div>
                  <pre className="overflow-x-auto rounded-lg border border-emerald-200 bg-slate-950 p-3 font-mono text-[11px] text-emerald-200">
                    {mcpJsonSnippet}
                  </pre>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                Active Workspace MCP Keys ({data.mcp_connect?.keys?.length || 0})
              </p>
              {data.mcp_connect?.keys && data.mcp_connect.keys.length > 0 ? (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50">
                  {data.mcp_connect.keys.map((k) => (
                    <div
                      key={k.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-slate-900">{k.name}</span>
                        <span className="ml-2 rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
                          {k.prefix}
                        </span>
                        <span className="ml-2 text-slate-400">
                          Created {new Date(k.created_at).toLocaleDateString()}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => revokeMcpKey(k.id)}
                        className="inline-flex items-center gap-1 self-start sm:self-auto rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Revoke
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  No workspace MCP keys minted yet. Generate one above to connect your preferred AI assistant.
                </p>
              )}
            </div>
          </div>

          {/* 2. AI Cost & Parent Guardrail Summary (Read-Only · Managed in Admin Console) */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  AI Cost &amp; Parent Guardrail Mode
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Read-only summary of your workspace&apos;s inline LLM guardrails, deterministic safety filters, and workflow builder model.
                </p>
              </div>
              <span className="inline-flex items-center self-start rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                Managed by Platform Admin
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  Inbound Auto-Replies
                </p>
                <div className="mt-1.5 flex items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      autoReplyEnabled
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {autoReplyEnabled ? 'Active' : 'Paused — Outbound-Only Mode'}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  {autoReplyEnabled
                    ? 'Incoming WhatsApp messages trigger configured workflows and AI replies.'
                    : 'Incoming messages are recorded without sending automated workflows or AI replies.'}
                  {allowedAutoEvents.length > 0
                    ? ` Outbound events: ${allowedAutoEvents.join(', ')}.`
                    : ''}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  Guardrail Mode
                </p>
                {(() => {
                  const modeMeta = {
                    fast_hybrid: {
                      title: 'Fast Hybrid',
                      badge: '$0 Inline · <1ms',
                      desc: 'Deterministic scope, coding/trivia block, safety & phishing rules inline without extra parent LLM calls.',
                    },
                    monitor_only: {
                      title: 'Monitor Only (Async Audit)',
                      badge: '$0 Inline · Non-Blocking',
                      desc: 'Logs flagged warnings asynchronously without blocking customer turns on topic rules.',
                    },
                    strict_inline_llm: {
                      title: 'Strict Inline LLM',
                      badge: '2x Token Cost',
                      desc: 'Runs deterministic guardrails plus a synchronous LLM supervisor check before every turn.',
                    },
                  }[guardMode]
                  return (
                    <>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-900">{modeMeta.title}</span>
                        <span className="rounded-full border border-emerald-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          {modeMeta.badge}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[11px] text-slate-500">{modeMeta.desc}</p>
                    </>
                  )
                })()}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:col-span-2 lg:col-span-1">
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  Workflow Builder Model
                </p>
                <p className="mt-1.5 text-xs font-semibold text-slate-900 break-all">
                  {BUILDER_MODEL_PRESETS.find((p) => p.value === builderModel)?.label || builderModel || 'Workspace Default (.env LLM_MODEL)'}
                </p>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Used when generating or refining workflows inside the in-app builder.
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  Allowed Business Topics
                </p>
                {allowedTopicsInput.trim() ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {allowedTopicsInput.split(',').map((t) => t.trim()).filter(Boolean).map((topic) => (
                      <span
                        key={topic}
                        className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800"
                      >
                        {topic}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1.5 text-xs text-slate-500">Default workspace scope (no custom allow-list)</p>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  Blocked Topics
                </p>
                {blockedTopicsInput.trim() ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {blockedTopicsInput.split(',').map((t) => t.trim()).filter(Boolean).map((topic) => (
                      <span
                        key={topic}
                        className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-medium text-rose-800"
                      >
                        {topic}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1.5 text-xs text-slate-500">Standard safety filters only (no custom block-list)</p>
                )}
              </div>
            </div>

            <p className="text-[11px] text-slate-500">
              Need to change your guardrail mode, model, or topic policies? Contact your IntraFlow administrator.
            </p>
          </div>

          {/* 3. Flagged Conversations Monitor */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                Flagged &amp; Monitored Conversations ({flaggedItems.length})
              </div>
              <button
                type="button"
                onClick={loadFlagged}
                className="text-xs font-semibold text-emerald-700 hover:underline"
              >
                {flaggedLoading ? 'Refreshing…' : 'Refresh'}
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Blocked, monitored-only, or unmatched turns appear here and via the <code className="rounded bg-slate-100 px-1 py-0.5">get_flagged_conversations</code> MCP tool so your connected AI can inspect edge cases and patch workflows.
            </p>
            {flaggedItems.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-600">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                No unresolved flagged conversations right now.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {flaggedItems.map((item) => {
                  const lastInbound = [...(item.recent_messages || [])]
                    .reverse()
                    .find((m) => m.direction === 'inbound')
                  return (
                    <div
                      key={item.conversation_id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900">{item.contact_name}</span>
                          {item.phone_number && (
                            <span className="text-slate-400">{item.phone_number}</span>
                          )}
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              item.blocked
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {item.reason}
                          </span>
                          <span className="text-slate-400">· {item.workflow}</span>
                        </div>
                        {lastInbound && (
                          <p className="text-slate-600 line-clamp-1">
                            Customer: &ldquo;{lastInbound.content}&rdquo;
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => resolveFlagged(item.conversation_id)}
                        className="self-start sm:self-auto rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-200 transition"
                      >
                        Mark Resolved
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* 4. Plan, Business Context & Profile */}
          <div className="grid gap-6 md:grid-cols-3">
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Layers className="h-4 w-4 text-emerald-600" />
                  Plan &amp; Quotas
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                    <span className="text-slate-500">Plan</span>
                    <span className="font-semibold text-slate-900">{planLabel(data.workspace)}</span>
                  </div>
                  <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                    <span className="text-slate-500">Workflows</span>
                    <span className="font-semibold text-slate-900">{limitLabel(data.workspace.max_workflows)}</span>
                  </div>
                  <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                    <span className="text-slate-500">Messages / mo</span>
                    <span className="font-semibold text-slate-900">{limitLabel(data.workspace.max_messages_per_month)}</span>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Sparkles className="h-4 w-4 text-emerald-600" />
                  Business Context
                </div>
                {data.workspace.use_case_name ? (
                  <>
                    <p className="text-xs font-medium text-slate-800">
                      {data.workspace.use_case_name} · {data.workspace.tone}
                    </p>
                    <p className="text-xs leading-relaxed text-slate-500">
                      {data.workspace.business_description}
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-slate-500">
                    No use case configured yet.
                  </p>
                )}
                <Link
                  href="/onboarding"
                  className="inline-flex items-center pt-1 text-xs font-semibold text-emerald-700 hover:underline"
                >
                  {data.workspace.use_case_name ? 'Update business context →' : 'Configure use case →'}
                </Link>
              </div>
            </div>

            <form
              onSubmit={saveProfile}
              className="md:col-span-2 rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <KeyRound className="h-4 w-4 text-emerald-600" />
                Profile &amp; Security
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-medium text-slate-600">
                  Workspace Name
                  <input
                    value={workspaceName}
                    onChange={(event) => setWorkspaceName(event.target.value)}
                    className="mt-1 w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-600">
                  Your Name
                  <input
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    className="mt-1 w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                </label>
              </div>

              <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                Signed in as <span className="font-semibold text-slate-900">{data.profile.email}</span> ·{' '}
                <span className="capitalize">{data.profile.role}</span>
              </div>

              <div className="border-t border-slate-100 pt-4 space-y-3">
                <p className="text-xs font-semibold text-slate-700">Change Password (optional)</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    placeholder="Current password"
                    className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    placeholder="New password"
                    className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="h-10 rounded-xl bg-slate-900 px-5 text-sm font-medium text-white hover:bg-slate-800 disabled:bg-slate-300 transition"
              >
                {busy ? 'Saving…' : 'Save Profile'}
              </button>
            </form>
            <section className="md:col-span-3 rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    Two-factor and verified contact
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    WhatsApp OTP verifies the contact number. An authenticator app is a free second option for stronger account security.
                  </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  mfaStatus.enabled || mfaStatus.phone_verified_at
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}>
                  {mfaStatus.enabled
                    ? 'Authenticator + OTP protected'
                    : mfaStatus.phone_verified_at
                      ? 'WhatsApp OTP protected'
                      : 'Verification recommended'}
                </span>
              </div>
              <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1fr]">
                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-sm font-semibold text-slate-900">Verified WhatsApp number</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {mfaStatus.phone_verified_at
                      ? `${mfaStatus.phone_number || 'Phone'} verified ${new Date(mfaStatus.phone_verified_at).toLocaleDateString()}`
                      : 'Complete phone OTP verification during onboarding.'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 p-4">
                  <p className="text-sm font-semibold text-slate-900">
                    {mfaStatus.enabled
                      ? `Authenticator enabled · ${mfaStatus.recovery_codes_remaining || 0} recovery codes left`
                      : 'Add a free authenticator app'}
                  </p>
                  {!mfaStatus.enabled && (
                    <div className="mt-1.5 space-y-3">
                      <p className="text-xs text-slate-500">
                        Works with Google Authenticator, Microsoft Authenticator, or Authy. Confirm your password to generate your setup QR code.
                      </p>
                      {!mfaQr ? (
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            type="password"
                            value={mfaPassword}
                            onChange={(event) => setMfaPassword(event.target.value)}
                            placeholder="Enter your IntraFlow password"
                            className="h-10 flex-1 rounded-lg border border-slate-300 px-3 text-sm"
                          />
                          <button type="button" onClick={setupMfa} disabled={mfaBusy || !mfaPassword} className="h-10 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white disabled:opacity-50 whitespace-nowrap">
                            {mfaBusy ? 'Generating QR…' : 'Generate QR Code'}
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                          <div className="grid gap-3 sm:grid-cols-[128px_1fr] items-center">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={mfaQr} alt="Authenticator setup QR" className="h-32 w-32 rounded-lg border bg-white p-1.5" />
                            <div className="space-y-2">
                              <p className="text-xs font-medium text-slate-700">
                                1. Scan this QR code in your authenticator app, then enter the 6-digit code below.
                              </p>
                              <input
                                value={mfaCode}
                                onChange={(event) => setMfaCode(event.target.value)}
                                inputMode="numeric"
                                placeholder="6-digit app code"
                                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                              />
                              <div className="flex flex-wrap gap-2">
                                <button type="button" onClick={confirmMfa} disabled={mfaBusy || !mfaCode.trim()} className="h-9 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white disabled:opacity-50">
                                  {mfaBusy ? 'Verifying…' : 'Verify & Enable'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMfaQr('')
                                    setMfaSecret('')
                                    setMfaCode('')
                                  }}
                                  className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-600 hover:bg-slate-50"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          </div>
                          {mfaSecret && (
                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2 text-[11px] text-slate-600">
                              <span>
                                Can&apos;t scan? Manual setup key:{' '}
                                <code className="rounded bg-white px-1.5 py-0.5 font-mono text-slate-900 border border-slate-200">
                                  {mfaSecret}
                                </code>
                              </span>
                              <button
                                type="button"
                                onClick={() => copyText('mfa_secret', mfaSecret)}
                                className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                              >
                                {copiedField === 'mfa_secret' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                                {copiedField === 'mfa_secret' ? 'Copied' : 'Copy key'}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                  {mfaRecoveryCodes.length > 0 && (
                    <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                      <p className="font-semibold">Save these one-time recovery codes now. They will not be shown again.</p>
                      <p className="mt-2 grid grid-cols-2 gap-1 font-mono">{mfaRecoveryCodes.map((code) => <span key={code}>{code}</span>)}</p>
                    </div>
                  )}
                </div>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  )
}
