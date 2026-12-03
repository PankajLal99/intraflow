'use client'

import { useState, useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import Link from 'next/link'
import axios from 'axios'
import { 
  MessageCircle, Home, Workflow, BarChart3, Settings, 
  Users, MessageSquare, LogOut, Menu, X, Bot, FileText, Sparkles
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
    { name: 'AI Chat', href: '/dashboard/ai', icon: Sparkles },
    { name: 'Workflows', href: '/dashboard/workflows', icon: Workflow },
    { name: 'Templates', href: '/dashboard/templates', icon: FileText },
    { name: 'Agents', href: '/dashboard/agents', icon: Bot },
    { name: 'Conversations', href: '/dashboard/conversations', icon: MessageSquare },
    { name: 'Analytics', href: '/dashboard/analytics', icon: BarChart3 },
    { name: 'Team', href: '/dashboard/team', icon: Users },
    { name: 'Settings', href: '/dashboard/settings', icon: Settings },
  ]

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Sidebar */}
      <div className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r transform transition-transform duration-300 ease-in-out ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="flex items-center justify-between h-16 px-6 border-b">
            <Link href="/dashboard" className="flex items-center">
              <MessageCircle className="h-8 w-8 text-blue-600" />
              <span className="ml-2 text-xl font-bold">IntraFlow</span>
            </Link>
            <button onClick={() => setSidebarOpen(false)} className="lg:hidden">
              <X className="h-6 w-6" />
            </button>
          </div>

          {/* Tenant Info */}
          <div className="px-6 py-4 border-b bg-blue-50">
            <p className="text-sm text-gray-600">Workspace</p>
            <p className="font-semibold text-gray-900">{tenant?.name || 'Loading...'}</p>
            {tenant?.use_case_name && (
              <p className="text-xs text-blue-700 mt-1">{tenant.use_case_name}</p>
            )}
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto">
            {navigation.map((item) => (
              <Link
                key={item.name}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center min-h-11 px-4 py-3 rounded-lg transition ${
                  pathname === item.href || (item.href !== '/dashboard' && pathname?.startsWith(item.href))
                    ? 'bg-blue-50 text-blue-700 font-medium'
                    : 'text-gray-700 hover:bg-blue-50 hover:text-blue-600'
                }`}
              >
                <item.icon className="h-5 w-5 mr-3" />
                {item.name}
              </Link>
            ))}
          </nav>

          {/* User Profile */}
          <div className="border-t p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <div className="h-10 w-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-semibold">
                  {user?.full_name?.[0] || 'U'}
                </div>
                <div className="ml-3 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{user?.full_name}</p>
                  <p className="text-xs text-gray-500 truncate">{user?.email}</p>
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="p-2 text-gray-400 hover:text-red-600 transition"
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
        <div className="sticky top-0 z-40 h-14 sm:h-16 bg-white border-b flex items-center px-3 sm:px-6">
          <button
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden mr-2 p-2 -ml-1 rounded-lg hover:bg-gray-100"
            aria-label="Open menu"
          >
            <Menu className="h-6 w-6" />
          </button>
          <div className="flex-1" />
          <div className="flex items-center space-x-4">
            <span className="text-sm text-gray-600">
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
