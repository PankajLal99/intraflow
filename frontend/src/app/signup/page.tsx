'use client'

import { Suspense, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import axios from 'axios'
import { API, nextWorkspacePath, storeCustomerSession } from '@/lib/workspace'
import {
  Mail, Lock, Building, Phone, Eye, EyeOff, CheckCircle2,
  AlertCircle, Loader2, ArrowRight, MessageSquare, ShieldCheck, Sparkles, Workflow,
} from 'lucide-react'
import { ChatGPTLogo, GeminiLogo } from '@/components/AiBrandLogos'
import { MotionReveal } from '@/components/MotionReveal'

const PLAN_IDS = ['starter', 'professional'] as const
const PLAN_DETAILS: Record<
  string,
  { name: string; price: string; originalPrice: string; allowance: string; workflows: string }
> = {
  starter: {
    name: 'Starter',
    price: '₹0',
    originalPrice: '₹999',
    allowance: '50 included + 100 extra live messages/mo',
    workflows: '2 workflows',
  },
  professional: {
    name: 'Professional',
    price: '₹0',
    originalPrice: '₹3,999',
    allowance: '50 included + 100 extra live messages/mo',
    workflows: 'Unlimited workflows',
  },
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50" />}>
      <SignupForm />
    </Suspense>
  )
}

function SignupForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const requestedPlan = (searchParams.get('plan') || 'starter').toLowerCase()
  const [plan, setPlan] = useState(
    PLAN_IDS.includes(requestedPlan as (typeof PLAN_IDS)[number]) ? requestedPlan : 'starter',
  )
  const [formData, setFormData] = useState({
    email: '',
    phoneNumber: '',
    password: '',
    confirmPassword: '',
    tenantName: '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [passwordStrength, setPasswordStrength] = useState(0)

  const validateEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)

  const calculatePasswordStrength = (password: string) => {
    let strength = 0
    if (password.length >= 8) strength++
    if (password.length >= 12) strength++
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) strength++
    if (/\d/.test(password)) strength++
    if (/[^a-zA-Z0-9]/.test(password)) strength++
    return strength
  }

  const handlePasswordChange = (password: string) => {
    setFormData({ ...formData, password })
    setPasswordStrength(calculatePasswordStrength(password))
  }

  const validateForm = () => {
    const newErrors: Record<string, string> = {}

    if (!formData.email) {
      newErrors.email = 'Email is required'
    } else if (!validateEmail(formData.email)) {
      newErrors.email = 'Please enter a valid email'
    }

    if (!formData.password) {
      newErrors.password = 'Password is required'
    } else if (formData.password.length < 8) {
      newErrors.password = 'Password must be at least 8 characters'
    } else if (passwordStrength < 3) {
      newErrors.password = 'Password is too weak. Use uppercase, lowercase, numbers, and symbols'
    }

    if (!formData.confirmPassword) {
      newErrors.confirmPassword = 'Please confirm your password'
    } else if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = 'Passwords do not match'
    }

    if (!formData.tenantName) {
      newErrors.tenantName = 'Company name is required'
    } else if (formData.tenantName.length < 2) {
      newErrors.tenantName = 'Company name must be at least 2 characters'
    }

    if (!formData.phoneNumber.trim()) {
      newErrors.phoneNumber = 'WhatsApp number is required'
    } else if (formData.phoneNumber.replace(/\D/g, '').length < 10) {
      newErrors.phoneNumber = 'Enter a valid WhatsApp number with country code'
    }

    if (!PLAN_DETAILS[plan]) {
      newErrors.plan = 'Choose Starter or Professional.'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!validateForm()) return

    setLoading(true)
    setErrors({})

    try {
      const response = await axios.post(`${API}/api/v1/auth/signup`, {
        email: formData.email,
        password: formData.password,
        tenant_name: formData.tenantName,
        phone_number: formData.phoneNumber,
        plan,
      })

      storeCustomerSession(response.data)
      router.push(nextWorkspacePath(response.data.tenant))
    } catch (error: any) {
      console.error('Signup error:', error)
      setErrors({
        general: error.response?.data?.detail || 'Signup failed. Please try again.',
      })
    } finally {
      setLoading(false)
    }
  }

  const getPasswordStrengthColor = () => {
    if (passwordStrength <= 2) return 'bg-red-500'
    if (passwordStrength <= 3) return 'bg-yellow-500'
    return 'bg-green-500'
  }

  const getPasswordStrengthText = () => {
    if (passwordStrength === 0) return ''
    if (passwordStrength <= 2) return 'Weak'
    if (passwordStrength <= 3) return 'Medium'
    return 'Strong'
  }

  const activePlan = PLAN_DETAILS[plan] || PLAN_DETAILS.starter

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50 py-8 px-4 sm:py-12">
      <div className="mx-auto max-w-5xl">
        {/* Top Bar */}
        <div className="mb-8 flex items-center justify-between">
          <Link href="/" className="inline-flex items-center space-x-2">
            <div className="bg-gradient-to-r from-blue-600 to-purple-600 p-2 rounded-lg shadow-sm">
              <MessageSquare className="h-5 w-5 text-white" />
            </div>
            <span className="text-xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
              IntraFlow
            </span>
          </Link>
          <div className="flex items-center gap-4 text-sm">
            <Link href="/demo" className="text-slate-600 hover:text-slate-900 font-medium hidden sm:inline">
              Interactive Demo
            </Link>
            <Link href="/login" className="font-semibold text-blue-600 hover:text-blue-700">
              Sign in →
            </Link>
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-[0.92fr_1.08fr] items-start">
          {/* Left Column: Value & AI MCP Preview */}
          <MotionReveal>
            <div className="space-y-6">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                  <Sparkles className="h-3.5 w-3.5" />
                  Free during launch · No credit card required
                </span>
                <h1 className="mt-3 text-3xl sm:text-4xl font-bold tracking-tight text-slate-950">
                  Create your OpenWA &amp; AI workspace
                </h1>
                <p className="mt-2.5 text-base text-slate-600">
                  Pair your existing WhatsApp number via OpenWA, then connect ChatGPT or Gemini via OAuth MCP to build and test workflows automatically.
                </p>
              </div>

              {/* Selected Plan Card */}
              <div className="rounded-2xl border border-emerald-200/80 bg-white p-5 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                    Selected Plan · {activePlan.name}
                  </span>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                    ₹0 during launch
                  </span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-bold text-slate-950">{activePlan.price}</span>
                  <span className="text-sm text-slate-400 line-through">{activePlan.originalPrice}</span>
                  <span className="text-xs text-slate-500">/ month</span>
                </div>
                <ul className="space-y-2 pt-1 text-xs text-slate-700">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span><strong>{activePlan.workflows}</strong> &amp; {activePlan.allowance}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>OpenWA QR pairing — keep your existing WhatsApp number</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>Preview &amp; test runs never consume live message credits</span>
                  </li>
                </ul>
              </div>

              {/* ChatGPT & Gemini OAuth Unlock */}
              <div className="rounded-2xl bg-slate-950 p-5 text-white shadow-lg space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                    <Workflow className="h-3.5 w-3.5" /> Unlocked after registration
                  </span>
                  <div className="flex items-center gap-2">
                    <ChatGPTLogo className="h-4 w-4 text-emerald-300" />
                    <GeminiLogo className="h-4 w-4" />
                  </div>
                </div>
                <p className="text-sm font-semibold">
                  Connect ChatGPT &amp; Gemini via OAuth 2.1 MCP
                </p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  After signup, link <code className="rounded bg-white/10 px-1.5 py-0.5 text-emerald-300">https://mcp.intraflow.in/mcp</code> in ChatGPT or Gemini to set up business context, blocked keywords, and OpenWA workflows automatically.
                </p>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-950">
                <ShieldCheck className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  Use an established WhatsApp number via Linked Devices. Avoid spam and never share your pairing QR or OTP.
                </span>
              </div>
            </div>
          </MotionReveal>

          {/* Right Column: Signup Form */}
          <MotionReveal delayMs={80}>
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xl p-6 sm:p-8">
              {errors.general && (
                <div className="mb-5 p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-start space-x-3">
                  <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm text-red-800 font-medium">Error</p>
                    <p className="text-sm text-red-700">{errors.general}</p>
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm font-semibold text-slate-800">Choose plan</p>
                    <Link href="/#pricing" className="text-xs font-medium text-blue-600 hover:text-blue-700">
                      Compare plans
                    </Link>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {PLAN_IDS.map((id) => {
                      const d = PLAN_DETAILS[id]
                      const active = plan === id
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setPlan(id)}
                          className={`rounded-xl border p-3 text-left transition ${
                            active
                              ? 'border-blue-600 bg-blue-50/80 ring-2 ring-blue-100'
                              : 'border-slate-200 hover:border-slate-300 bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className={`text-sm font-bold ${active ? 'text-blue-700' : 'text-slate-900'}`}>
                              {d.name}
                            </span>
                            <span className="text-xs font-semibold text-emerald-700">{d.price}</span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-500">{d.workflows}</p>
                        </button>
                      )
                    })}
                  </div>
                  {errors.plan && <p className="mt-1 text-sm text-red-600">{errors.plan}</p>}
                </div>

                {/* Email */}
                <div>
                  <label htmlFor="signup-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                    Work email address
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      id="signup-email"
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className={`w-full pl-10 pr-4 py-2.5 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent transition ${
                        errors.email ? 'border-red-300 bg-red-50' : 'border-slate-300'
                      }`}
                      placeholder="you@company.com"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Tip: matching your ChatGPT / Gemini email makes OAuth MCP connection seamless.
                  </p>
                  {errors.email && (
                    <p className="mt-1 text-xs text-red-600 flex items-center space-x-1">
                      <AlertCircle className="h-3.5 w-3.5" />
                      <span>{errors.email}</span>
                    </p>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {/* WhatsApp Number */}
                  <div>
                    <label htmlFor="signup-phone" className="block text-sm font-medium text-slate-700 mb-1.5">
                      WhatsApp number
                    </label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        id="signup-phone"
                        type="tel"
                        value={formData.phoneNumber}
                        onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })}
                        className={`w-full pl-10 pr-3 py-2.5 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                          errors.phoneNumber ? 'border-red-300 bg-red-50' : 'border-slate-300'
                        }`}
                        placeholder="+91 98765 43210"
                      />
                    </div>
                    {errors.phoneNumber && <p className="mt-1 text-xs text-red-600">{errors.phoneNumber}</p>}
                  </div>

                  {/* Company Name */}
                  <div>
                    <label htmlFor="signup-company" className="block text-sm font-medium text-slate-700 mb-1.5">
                      Business name
                    </label>
                    <div className="relative">
                      <Building className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        id="signup-company"
                        type="text"
                        value={formData.tenantName}
                        onChange={(e) => setFormData({ ...formData, tenantName: e.target.value })}
                        className={`w-full pl-10 pr-3 py-2.5 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent transition ${
                          errors.tenantName ? 'border-red-300 bg-red-50' : 'border-slate-300'
                        }`}
                        placeholder="Acme Traders"
                      />
                    </div>
                    {errors.tenantName && (
                      <p className="mt-1 text-xs text-red-600 flex items-center space-x-1">
                        <AlertCircle className="h-3.5 w-3.5" />
                        <span>{errors.tenantName}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Password */}
                <div>
                  <label htmlFor="signup-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      id="signup-password"
                      type={showPassword ? 'text' : 'password'}
                      value={formData.password}
                      onChange={(e) => handlePasswordChange(e.target.value)}
                      className={`w-full pl-10 pr-11 py-2.5 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent transition ${
                        errors.password ? 'border-red-300 bg-red-50' : 'border-slate-300'
                      }`}
                      placeholder="At least 8 characters"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  {formData.password && (
                    <div className="mt-2">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs text-slate-600">Password strength</span>
                        <span
                          className={`text-xs font-medium ${
                            passwordStrength <= 2
                              ? 'text-red-600'
                              : passwordStrength <= 3
                                ? 'text-yellow-600'
                                : 'text-green-600'
                          }`}
                        >
                          {getPasswordStrengthText()}
                        </span>
                      </div>
                      <div className="flex space-x-1">
                        {[1, 2, 3, 4, 5].map((level) => (
                          <div
                            key={level}
                            className={`h-1 flex-1 rounded-full transition-colors ${
                              level <= passwordStrength ? getPasswordStrengthColor() : 'bg-slate-200'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {errors.password && (
                    <p className="mt-1 text-xs text-red-600 flex items-center space-x-1">
                      <AlertCircle className="h-3.5 w-3.5" />
                      <span>{errors.password}</span>
                    </p>
                  )}
                </div>

                {/* Confirm Password */}
                <div>
                  <label htmlFor="signup-confirm-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                    Confirm password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      id="signup-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={formData.confirmPassword}
                      onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                      className={`w-full pl-10 pr-11 py-2.5 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent transition ${
                        errors.confirmPassword ? 'border-red-300 bg-red-50' : 'border-slate-300'
                      }`}
                      placeholder="Re-enter password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {errors.confirmPassword && (
                    <p className="mt-1 text-xs text-red-600 flex items-center space-x-1">
                      <AlertCircle className="h-3.5 w-3.5" />
                      <span>{errors.confirmPassword}</span>
                    </p>
                  )}
                  {formData.confirmPassword && formData.password === formData.confirmPassword && (
                    <p className="mt-1 text-xs text-green-600 flex items-center space-x-1">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Passwords match</span>
                    </p>
                  )}
                </div>

                {/* Terms */}
                <div className="flex items-start space-x-2 pt-1">
                  <input
                    id="signup-terms"
                    type="checkbox"
                    required
                    className="mt-0.5 h-4 w-4 text-blue-600 border-slate-300 rounded focus:ring-blue-500"
                  />
                  <label htmlFor="signup-terms" className="text-xs text-slate-600 leading-5">
                    I agree to the{' '}
                    <Link href="/terms" className="text-blue-600 hover:text-blue-700 font-medium">
                      Terms of Service
                    </Link>{' '}
                    and{' '}
                    <Link href="/privacy-policy" className="text-blue-600 hover:text-blue-700 font-medium">
                      Privacy Policy
                    </Link>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-gradient-to-r from-blue-600 to-purple-600 text-white py-3 rounded-xl font-semibold hover:shadow-lg transition-all transform hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none flex items-center justify-center space-x-2"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      <span>Creating workspace...</span>
                    </>
                  ) : (
                    <>
                      <span>Create OpenWA Workspace</span>
                      <ArrowRight className="h-5 w-5" />
                    </>
                  )}
                </button>
              </form>

              <p className="mt-5 text-center text-xs text-slate-500">
                Already have an account?{' '}
                <Link href="/login" className="font-semibold text-blue-600 hover:text-blue-700">
                  Sign in instead
                </Link>
              </p>
            </div>
          </MotionReveal>
        </div>
      </div>
    </div>
  )
}
