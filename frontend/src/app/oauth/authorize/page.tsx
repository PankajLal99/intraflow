'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import axios from 'axios'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Lock,
  MessageSquare,
  ShieldCheck,
} from 'lucide-react'
import { API } from '@/lib/workspace'

function OAuthAuthorizeContent() {
  const searchParams = useSearchParams()
  const clientId = searchParams.get('client_id') || ''
  const redirectUri = searchParams.get('redirect_uri') || ''
  const codeChallenge = searchParams.get('code_challenge') || ''
  const codeChallengeMethod = searchParams.get('code_challenge_method') || 'S256'
  const state = searchParams.get('state') || ''
  const scope = searchParams.get('scope') || 'mcp:workflows mcp:openwa'
  const loginHint = searchParams.get('login_hint') || searchParams.get('email') || ''

  const [clientName, setClientName] = useState('ChatGPT / Gemini Connector')
  const [signedInEmail, setSignedInEmail] = useState('')
  const [workspaceName, setWorkspaceName] = useState('')
  const [hasToken, setHasToken] = useState(false)
  const [usePasswordForm, setUsePasswordForm] = useState(false)

  const [email, setEmail] = useState(loginHint)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [doneMessage, setDoneMessage] = useState('')

  useEffect(() => {
    try {
      const token = localStorage.getItem('token')
      const rawUser = localStorage.getItem('user')
      const rawTenant = localStorage.getItem('tenant')
      if (token && rawUser) {
        const u = JSON.parse(rawUser)
        const t = rawTenant ? JSON.parse(rawTenant) : {}
        setHasToken(true)
        setSignedInEmail(u?.email || '')
        setWorkspaceName(t?.name || 'Your IntraFlow Workspace')
      } else {
        setUsePasswordForm(true)
      }
    } catch {
      setUsePasswordForm(true)
    }
  }, [])

  useEffect(() => {
    if (!clientId) return
    axios
      .get(`${API}/api/v1/oauth/client/${encodeURIComponent(clientId)}`)
      .then((res) => {
        if (res.data?.client_name) setClientName(res.data.client_name)
      })
      .catch(() => {})
  }, [clientId])

  const redirectHost = useMemo(() => {
    try {
      return new URL(redirectUri).host
    } catch {
      return redirectUri
    }
  }, [redirectUri])

  const emailMismatch = Boolean(
    hasToken &&
      !usePasswordForm &&
      loginHint &&
      signedInEmail &&
      loginHint.trim().toLowerCase() !== signedInEmail.trim().toLowerCase()
  )

  const missingParams = !clientId || !redirectUri || !codeChallenge

  const completeRedirect = (code: string, returnedState: string) => {
    const target = new URL(redirectUri)
    target.searchParams.set('code', code)
    if (returnedState) target.searchParams.set('state', returnedState)
    setDoneMessage('Authorized! Returning you to ' + clientName + '…')
    window.location.href = target.toString()
  }

  const handleApproveSignedIn = async () => {
    setError('')
    setBusy(true)
    try {
      const token = localStorage.getItem('token')
      const res = await axios.post(
        `${API}/api/v1/oauth/authorize`,
        {
          client_id: clientId,
          redirect_uri: redirectUri,
          code_challenge: codeChallenge,
          code_challenge_method: codeChallengeMethod,
          state,
          scope,
          expected_email: loginHint || undefined,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      )
      completeRedirect(res.data.code, res.data.state || state)
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Authorization failed. Sign in with your IntraFlow email and password.')
      if (err?.response?.status === 401) {
        setUsePasswordForm(true)
      }
    } finally {
      setBusy(false)
    }
  }

  const handlePasswordAuthorize = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const res = await axios.post(`${API}/api/v1/oauth/authorize`, {
        client_id: clientId,
        redirect_uri: redirectUri,
        code_challenge: codeChallenge,
        code_challenge_method: codeChallengeMethod,
        state,
        scope,
        expected_email: loginHint || undefined,
        email: email.trim(),
        password,
      })
      completeRedirect(res.data.code, res.data.state || state)
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Invalid IntraFlow credentials or untrusted connector.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-white p-6 sm:p-8 shadow-2xl">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 font-bold text-slate-900">
            <span className="rounded-xl bg-emerald-600 p-2 text-white">
              <MessageSquare className="h-5 w-5" />
            </span>
            IntraFlow
          </Link>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 border border-emerald-200">
            <Lock className="h-3.5 w-3.5" />
            OAuth 2.1 PKCE
          </span>
        </div>

        <h1 className="mt-6 text-2xl font-bold text-slate-950">
          Connect {clientName} to IntraFlow
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Only registered IntraFlow users can authorize AI connectors. Your ChatGPT or Gemini email should match your IntraFlow email, or sign in with your IntraFlow login ID &amp; password below.
        </p>

        {missingParams ? (
          <div className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <p className="font-semibold">Invalid OAuth request</p>
            <p className="mt-1">
              Missing required OAuth 2.1 PKCE parameters (<code className="font-mono">client_id</code>, <code className="font-mono">redirect_uri</code>, <code className="font-mono">code_challenge</code>). Start the connection from ChatGPT, Gemini, or your MCP client.
            </p>
            <Link
              href="/dashboard/settings"
              className="mt-3 inline-flex items-center gap-1.5 font-semibold text-rose-900 underline"
            >
              Go to Workspace Settings <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <>
            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs text-slate-700">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Connector</span>
                <span className="font-semibold text-slate-900">{clientName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Callback Host</span>
                <span className="font-mono text-slate-900">{redirectHost}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Permissions</span>
                <span className="font-medium text-emerald-700">OpenWA, Workflows, Analytics</span>
              </div>
            </div>

            {emailMismatch && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <p className="font-semibold">Email does not match connector hint</p>
                  <p className="mt-0.5">
                    Connector suggested <span className="font-mono">{loginHint}</span>, but you are signed in as{' '}
                    <span className="font-mono">{signedInEmail}</span>. Switch account below if needed.
                  </p>
                </div>
              </div>
            )}

            {error && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                {error}
              </div>
            )}

            {doneMessage && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {doneMessage}
              </div>
            )}

            {hasToken && !usePasswordForm ? (
              <div className="mt-6 space-y-3">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950">
                  <p className="font-semibold">Signed in as {signedInEmail}</p>
                  <p className="mt-0.5 text-emerald-800">Workspace: {workspaceName}</p>
                </div>

                <button
                  type="button"
                  onClick={handleApproveSignedIn}
                  disabled={busy}
                  className="w-full h-11 rounded-xl bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition"
                >
                  {busy ? 'Authorizing…' : `Approve & Connect ${clientName}`}
                </button>

                <button
                  type="button"
                  onClick={() => setUsePasswordForm(true)}
                  className="w-full text-center text-xs font-medium text-slate-600 hover:text-slate-900 py-1"
                >
                  Use a different IntraFlow login ID &amp; password
                </button>
              </div>
            ) : (
              <form onSubmit={handlePasswordAuthorize} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    IntraFlow Login ID (Email)
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    IntraFlow Password
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your IntraFlow password"
                    className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-11 rounded-xl bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition"
                >
                  {busy ? 'Verifying…' : `Sign In & Connect ${clientName}`}
                </button>

                <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
                  <span>New to IntraFlow?</span>
                  <Link href="/signup?plan=starter" className="font-semibold text-blue-600 hover:underline">
                    Register workspace first →
                  </Link>
                </div>
              </form>
            )}

            <div className="mt-6 flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Protected against unauthorized access: strict redirect URI allowlist, PKCE S256 verification, single-use codes, and instant token revocation in Settings.
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default function OAuthAuthorizePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 flex items-center justify-center text-white text-sm">
          Loading IntraFlow OAuth…
        </div>
      }
    >
      <OAuthAuthorizeContent />
    </Suspense>
  )
}
