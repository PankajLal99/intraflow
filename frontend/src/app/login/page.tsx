'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { MessageCircle } from 'lucide-react'
import axios from 'axios'
import { API, nextWorkspacePath, storeCustomerSession } from '@/lib/workspace'

export default function LoginPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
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
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="max-w-md w-full">
        {/* Logo */}
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center">
            <MessageCircle className="h-12 w-12 text-blue-600" />
            <span className="ml-2 text-3xl font-bold text-gray-900">IntraFlow</span>
          </Link>
          <p className="mt-2 text-gray-600">Welcome back</p>
        </div>

        {/* Login Form */}
        <div className="bg-white rounded-2xl shadow-xl p-8">
          <form onSubmit={handleSubmit} className="space-y-6">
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

            <div className="flex items-center justify-between">
              <label className="flex items-center">
                <input type="checkbox" className="rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
                <span className="ml-2 text-sm text-gray-600">Remember me</span>
              </label>
              <a href="#" className="text-sm text-blue-600 hover:text-blue-700">
                Forgot password?
              </a>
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
          </form>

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
  )
}
