'use client'

import { useState, useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import Link from 'next/link'
import axios from 'axios'
import { 
  MessageCircle, Home, Workflow, BarChart3, Settings, 
  Users, MessageSquare, LogOut, Menu, X, Bot, FileText, Sparkles, Share2, IndianRupee, BookOpen
} from 'lucide-react'
import { planLabel } from '@/lib/workspace'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const router = useRouter()
  const pathname = usePathname()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [user, setUser] = useState<any>(null)
  const [tenant, setTenant] = useState<any>(null)
  const [impersonating, setImpersonating] = useState(false)
  const [waConnected, setWaConnected] = useState<boolean | null>(null)

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (!token) {
      router.push('/login')
      return
    }

    const userData = localStorage.getItem('user')
    const tenantData = localStorage.getItem('tenant')
    if (userData) setUser(JSON.parse(userData))
    if (tenantData) setTenant(JSON.parse(tenantData))
    setImpersonating(localStorage.getItem('impersonating') === '1')

    axios
      .get(`${API}/api/v1/settings/`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((response) => {
        if (localStorage.getItem('token') !== token) return
        const stored = JSON.parse(localStorage.getItem('tenant') || '{}')
        const workspace = response.data.workspace
        const next = {
          ...stored,
          name: workspace.name,
          plan: workspace.plan,
          plan_label: workspace.plan_label,
          status: workspace.status,
          use_case: workspace.use_case,
          use_case_name: workspace.use_case_name,
        }
        localStorage.setItem('tenant', JSON.stringify(next))
        setTenant(next)
        const viewingClient = Boolean(response.data.impersonated_by) || localStorage.getItem('impersonating') === '1'
        if (response.data.impersonated_by) localStorage.setItem('impersonating', '1')
        setImpersonating(viewingClient)
        if (!viewingClient && (!workspace.plan || workspace.plan === 'free')) {
          router.push('/choose-plan')
        } else if (!viewingClient && !workspace.use_case) {
          router.push('/onboarding')
        }
      })
      .catch((error) => {
        if (error?.response?.status === 401) router.push('/login')
      })

    axios
      .get(`${API}/api/v1/whatsapp/sessions`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : []
        const openwaRows = list.filter((s: any) => !/^\d+$/.test(String(s.session_id || '')))
        setWaConnected(openwaRows.some((s: any) => s.status === 'connected'))
      })
      .catch(() => {})
  }, [router])

  const exitWorkspace = () => {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    localStorage.removeItem('tenant')
    localStorage.removeItem('impersonating')
    router.push(localStorage.getItem('platform_token') ? '/admin' : '/admin/login')
  }

  const handleLogout = () => {
    const viewingClient = localStorage.getItem('impersonating') === '1'
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    localStorage.removeItem('tenant')
    localStorage.removeItem('impersonating')
    if (viewingClient && localStorage.getItem('platform_token')) {
      router.push('/admin')
      return
    }
    localStorage.removeItem('platform_token')
    localStorage.removeItem('platform_admin')
    router.push('/login')
  }

  const navigation = [
    { name: 'Dashboard', href: '/dashboard', icon: Home },
    { name: 'Workflows', href: '/dashboard/workflows', icon: Workflow },
    { name: 'Delivery Report', href: '/dashboard/delivery-report', icon: BarChart3 },
    { name: 'WhatsApp Chats', href: '/dashboard/conversations', icon: MessageSquare },
    { name: 'WhatsApp QR', href: '/dashboard/settings#openwa-qr', icon: MessageCircle },
    { name: 'Groups', href: '/dashboard/groups', icon: Share2 },
    { name: 'Usage & Pricing', href: '/dashboard/pricing', icon: IndianRupee },
    { name: 'Settings', href: '/dashboard/settings', icon: Settings },
    { name: 'Tutorial', href: '/tutorial', icon: BookOpen },
  ]

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Sidebar */}
      <div className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r transform transition-transform duration-300 ease-in-out ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="flex items-center justify-between h-16 px-5 border-b border-slate-200/80">
            <Link href="/dashboard" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
                <MessageCircle className="h-5 w-5" />
              </div>
              <div>
                <span className="text-lg font-bold tracking-tight text-slate-900">IntraFlow</span>
                <span className="ml-1.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                  AI
                </span>
              </div>
            </Link>
            <button onClick={() => setSidebarOpen(false)} className="lg:hidden rounded-lg p-1 text-slate-500 hover:bg-slate-100">
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Tenant Info */}
          <div className="mx-3 mt-3 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-3">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Workspace</p>
              <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                waConnected ? 'text-emerald-700' : 'text-amber-700'
              }`}>
                <span className={`h-1.5 w-1.5 rounded-full ${waConnected ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                {waConnected ? 'Connected' : 'Setup'}
              </span>
            </div>
            <p className="mt-0.5 font-semibold text-slate-900 truncate">{tenant?.name || 'Loading...'}</p>
            {tenant?.use_case_name && (
              <p className="text-xs text-slate-500 mt-0.5 truncate">{tenant.use_case_name}</p>
            )}
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
            {navigation.map((item) => {
              const active = pathname === item.href || (item.href !== '/dashboard' && pathname?.startsWith(item.href))
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  onClick={() => setSidebarOpen(false)}
                  className={`flex items-center min-h-10 px-3 py-2.5 rounded-xl text-sm transition-all ${
                    active
                      ? 'bg-slate-900 text-white font-medium shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <item.icon className={`h-4 w-4 mr-3 ${active ? 'text-emerald-400' : 'text-slate-400'}`} />
                  {item.name}
                </Link>
              )
            })}
          </nav>

          {/* User Profile */}
          <div className="border-t p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center min-w-0 flex-1">
                <div className="h-10 w-10 shrink-0 rounded-full bg-blue-600 flex items-center justify-center text-white font-semibold">
                  {user?.full_name?.[0] || 'U'}
                </div>
                <div className="ml-3 min-w-0 flex-1">
                  <p className="text-sm font-medium text-gray-900 truncate" title={user?.full_name || ''}>
                    {user?.full_name}
                  </p>
                  <p className="text-xs text-gray-500 truncate" title={user?.email || ''}>
                    {user?.email}
                  </p>
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="shrink-0 p-2 text-gray-400 hover:text-red-600 transition"
                title="Logout"
              >
                <LogOut className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="lg:pl-64">
        {/* Top Bar */}
        <div className="sticky top-0 z-40 h-14 sm:h-16 bg-white/90 backdrop-blur border-b border-slate-200/80 flex items-center px-3 sm:px-6">
          <button
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden mr-2 p-2 -ml-1 rounded-lg hover:bg-slate-100"
            aria-label="Open menu"
          >
            <Menu className="h-6 w-6" />
          </button>
          <div className="flex-1" />
          <div className="flex items-center gap-2.5">
            {waConnected !== null && (
              <Link
                href="/dashboard/settings#openwa-qr"
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  waConnected
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${waConnected ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'}`} />
                {waConnected ? 'WhatsApp Connected' : 'Link WhatsApp QR'}
              </Link>
            )}
            <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600">
              {planLabel(tenant)} Plan
            </span>
          </div>
        </div>

        {impersonating && (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-amber-50 px-4 py-3 text-sm text-amber-950 border-b border-amber-200">
            <p>You are viewing {tenant?.name || 'this client'}&apos;s workspace.</p>
            <button type="button" onClick={exitWorkspace} className="min-h-11 rounded-lg bg-amber-900 px-4 font-semibold text-white">
              Back to parent console
            </button>
          </div>
        )}

        {/* Page Content */}
        <main className="p-4 sm:p-6">
          {children}
        </main>
      </div>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
    </div>
  )
}
