'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CheckCircle2, MessageCircle, ShieldCheck, Workflow } from 'lucide-react'
import axios from 'axios'
import { API, nextWorkspacePath, storeCustomerSession } from '@/lib/workspace'

export default function LoginPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [challenge, setChallenge] = useState<{ token: string; method: string; maskedPhone?: string } | null>(null)
  const [verificationCode, setVerificationCode] = useState('')
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      const response = await axios.post(
        `${API}/api/v1/auth/login`,
        formData
      )

      if (response.data.requires_2fa) {
        setChallenge({
          token: response.data.challenge_token,
          method: response.data.method,
          maskedPhone: response.data.masked_phone,
        })
        return
      }
      storeCustomerSession(response.data)
      router.push(nextWorkspacePath(response.data.tenant))
    } catch (err: any) {
      const detail = err.response?.data?.detail
      if (Array.isArray(detail)) {
        setError(detail.map((item: any) => item?.msg || 'Invalid input').join(', '))
      } else {
        setError(typeof detail === 'string' ? detail : 'Login failed. Please check your credentials.')
      }

    } finally {
      setLoading(false)
    }
  }

  const verifyTwoFactor = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!challenge) return
    setLoading(true)
    setError('')
    try {
      const response = await axios.post(`${API}/api/v1/auth/2fa/verify`, {
        challenge_token: challenge.token,
        code: verificationCode,
      })
      storeCustomerSession(response.data)
      router.push(nextWorkspacePath(response.data.tenant))
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Verification failed.')
    } finally {
      setLoading(false)
    }
  }

  const handleDevBypass = async () => {
    setLoading(true)
    setError('')
    try {
      const response = await axios.post(`${API}/api/v1/auth/dev-login`)
      storeCustomerSession(response.data)
      router.push(nextWorkspacePath(response.data.tenant))
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Dev bypass is only enabled in development.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 flex items-center justify-center p-4">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-white/10 bg-white shadow-2xl lg:grid-cols-[1.05fr_0.95fr]">
        <aside className="hidden bg-gradient-to-br from-slate-950 to-slate-900 p-10 text-white lg:block">
          <Link href="/" className="inline-flex items-center gap-2">
            <MessageCircle className="h-8 w-8 text-emerald-400" />
            <span className="text-2xl font-bold">IntraFlow</span>
          </Link>
          <h2 className="mt-12 text-4xl font-bold tracking-tight">Return to your OpenWA workspace.</h2>
          <p className="mt-4 max-w-md text-slate-300">Continue testing workflows, monitoring conversations, and managing the paired WhatsApp session.</p>
          <div className="mt-8 space-y-4 text-sm text-slate-200">
            {[
              [Workflow, 'Visual Yes/No workflow builder'],
              [ShieldCheck, 'Business guardrails before replies'],
              [CheckCircle2, 'Live session, traces, and delivery records'],
            ].map(([Icon, text]) => {
              const RowIcon = Icon as typeof Workflow
              return <div key={text as string} className="flex items-center gap-3"><span className="rounded-lg bg-white/10 p-2"><RowIcon className="h-4 w-4 text-emerald-300" /></span>{text as string}</div>
            })}
          </div>
          <Link href="/demo" className="mt-10 inline-flex rounded-lg border border-white/25 px-4 py-2.5 text-sm font-semibold hover:bg-white/10">
            Preview the OpenWA flow
          </Link>
        </aside>
        <div className="p-6 sm:p-10">
        {/* Logo */}
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center lg:hidden">
            <MessageCircle className="h-12 w-12 text-blue-600" />
            <span className="ml-2 text-3xl font-bold text-gray-900">IntraFlow</span>
          </Link>
          <h1 className="mt-2 text-xl font-bold text-gray-900">Sign in to IntraFlow</h1>
          <p className="mt-1 text-sm text-gray-600">Continue to your paired OpenWA workspace.</p>
        </div>

        {/* Login Form */}
        <div className="bg-white lg:px-2">
          {challenge ? (
            <form onSubmit={verifyTwoFactor} className="space-y-5">
              {error && <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-lg">{error}</div>}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <p className="font-semibold text-emerald-950">Verify this sign-in</p>
                <p className="mt-1 text-sm text-emerald-800">
                  {challenge.method === 'whatsapp_otp'
                    ? `A 6-digit WhatsApp OTP was sent to ${challenge.maskedPhone}.`
                    : 'Enter the 6-digit code from your authenticator app or a recovery code.'}
                </p>
              </div>
              <label className="block text-sm font-medium text-gray-700">
                Verification code
                <input
                  value={verificationCode}
                  onChange={(event) => setVerificationCode(event.target.value)}
                  inputMode={challenge.method === 'whatsapp_otp' ? 'numeric' : 'text'}
                  autoComplete="one-time-code"
                  className="mt-2 w-full rounded-lg border border-gray-300 px-4 py-3 text-lg tracking-[0.35em] focus:ring-2 focus:ring-emerald-500"
                  placeholder={challenge.method === 'whatsapp_otp' ? '000000' : 'Authenticator code'}
                />
              </label>
              <button type="submit" disabled={loading || !verificationCode.trim()} className="w-full rounded-lg bg-emerald-600 py-3 font-semibold text-white disabled:opacity-50">
                {loading ? 'Verifying…' : 'Verify and sign in'}
              </button>
              <button type="button" onClick={() => { setChallenge(null); setVerificationCode(''); setError('') }} className="w-full text-sm font-medium text-slate-600">
                Use a different account
              </button>
            </form>
          ) : <form onSubmit={handleSubmit} className="space-y-6">
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-lg">
                {error}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Email Address
              </label>
              <input
                type="email"
                required
                value={formData.email}
                onChange={(e) => setFormData({...formData, email: e.target.value})}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="john@company.com"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Password
              </label>
              <input
                type="password"
                required
                value={formData.password}
                onChange={(e) => setFormData({...formData, password: e.target.value})}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="••••••••"
              />
            </div>

            <div className="flex justify-end">
              <Link href="/demo" className="text-sm text-blue-600 hover:text-blue-700">
                Explore the guided demo
              </Link>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>

            {process.env.NODE_ENV === 'development' && (
              <button
                type="button"
                onClick={handleDevBypass}
                disabled={loading}
                className="w-full border border-emerald-300 bg-emerald-50 text-emerald-800 py-2.5 rounded-lg text-sm font-semibold hover:bg-emerald-100 disabled:opacity-50 transition"
              >
                Dev Quick Login (Bypass)
              </button>
            )}
          </form>}

          <div className="mt-6 text-center text-sm text-gray-600 space-y-2">
            <div>
              Don't have an account?{' '}
              <Link href="/#pricing" className="text-blue-600 hover:text-blue-700 font-semibold">
                Sign up
              </Link>
            </div>
            <div>
              Platform admin?{' '}
              <Link href="/admin/login" className="text-gray-700 hover:text-gray-900 font-medium underline">
                Sign in to Admin Console
              </Link>
            </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
