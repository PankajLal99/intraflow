'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import axios from 'axios'
import { Loader2, Shield } from 'lucide-react'
import { API } from '@/lib/workspace'

export default function AdminLoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [challenge, setChallenge] = useState('')
  const [code, setCode] = useState('')

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      const response = await axios.post(`${API}/api/v1/platform/login`, { email, password })
      if (response.data.requires_2fa) {
        setChallenge(response.data.challenge_token)
        return
      }
      localStorage.setItem('platform_token', response.data.access_token)
      localStorage.setItem('platform_admin', JSON.stringify(response.data.admin))
      localStorage.removeItem('impersonating')
      router.push('/admin')
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Login failed.')
    } finally {
      setLoading(false)
    }
  }

  const verifyTwoFactor = async (event: React.FormEvent) => {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      const response = await axios.post(`${API}/api/v1/platform/2fa/verify`, {
        challenge_token: challenge,
        code,
      })
      localStorage.setItem('platform_token', response.data.access_token)
      localStorage.setItem('platform_admin', JSON.stringify(response.data.admin))
      router.push('/admin')
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Verification failed.')
    } finally {
      setLoading(false)
    }
  }

  const devBypass = async () => {
    setLoading(true)
    setError('')
    try {
      const response = await axios.post(`${API}/api/v1/platform/dev-login`)
      localStorage.setItem('platform_token', response.data.access_token)
      localStorage.setItem('platform_admin', JSON.stringify(response.data.admin))
      localStorage.removeItem('impersonating')
      router.push('/admin')
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Dev bypass is only enabled in development.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center text-white">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-white/10">
            <Shield className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold">Parent console</h1>
          <p className="mt-2 text-sm text-slate-300">Sign in to see every client workspace.</p>
        </div>
        <form onSubmit={challenge ? verifyTwoFactor : submit} className="rounded-2xl bg-white p-8 space-y-5">
          {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          {challenge ? (
            <>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                Enter the code from your free authenticator app or a recovery code.
              </div>
              <label className="block text-sm text-gray-700">
                Verification code
                <input
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  autoComplete="one-time-code"
                  className="mt-1 w-full min-h-11 rounded-lg border px-3 tracking-[0.25em]"
                />
              </label>
            </>
          ) : (
            <>
              <label className="block text-sm text-gray-700">
                Email
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="mt-1 w-full min-h-11 rounded-lg border px-3"
                />
              </label>
              <label className="block text-sm text-gray-700">
                Password
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="mt-1 w-full min-h-11 rounded-lg border px-3"
                />
              </label>
            </>
          )}
          <button
            type="submit"
            disabled={loading}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-slate-900 font-semibold text-white disabled:opacity-50"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {challenge ? 'Verify and sign in' : 'Sign in'}
          </button>
          {!challenge && process.env.NODE_ENV === 'development' && (
            <button
              type="button"
              onClick={devBypass}
              disabled={loading}
              className="flex min-h-11 w-full items-center justify-center rounded-lg border border-emerald-300 bg-emerald-50 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
            >
              Dev Quick Login (Bypass)
            </button>
          )}
          <p className="text-center text-sm text-gray-500">
            <Link href="/" className="text-slate-700 hover:underline">Back to the site</Link>
          </p>
        </form>
      </div>
    </div>
  )
}
