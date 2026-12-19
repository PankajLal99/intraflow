'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ExternalLink, LayoutDashboard, LogOut, Shield, Users } from 'lucide-react'

const OPENWA_DASHBOARD_URL = process.env.NEXT_PUBLIC_OPENWA_URL || 'http://localhost:2785'

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const [admin, setAdmin] = useState<{ email?: string; full_name?: string } | null>(null)

  useEffect(() => {
    const token = localStorage.getItem('platform_token')
    if (!token) {
      router.push('/admin/login')
      return
    }
    const stored = localStorage.getItem('platform_admin')
    if (stored) setAdmin(JSON.parse(stored))
  }, [router])

  const logout = () => {
    localStorage.removeItem('platform_token')
    localStorage.removeItem('platform_admin')
    router.push('/admin/login')
  }

  const links = [
    { name: 'Overview', href: '/admin', icon: LayoutDashboard },
    { name: 'Clients', href: '/admin/clients', icon: Users },
  ]

  return (
    <div className="min-h-screen bg-slate-100">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col bg-slate-950 text-white lg:flex">
        <div className="flex h-16 items-center gap-2 border-b border-white/10 px-6">
          <Shield className="h-6 w-6" />
          <span className="font-bold">IntraFlow</span>
        </div>
        <p className="px-6 py-4 text-xs uppercase tracking-wide text-slate-400">Parent console</p>
        <nav className="flex-1 space-y-1 px-3">
          {links.map((item) => {
            const active = pathname === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-11 items-center rounded-lg px-3 ${active ? 'bg-white text-slate-950' : 'text-slate-200 hover:bg-white/10'}`}
              >
                <item.icon className="mr-3 h-5 w-5" />
                {item.name}
              </Link>
            )
          })}
          <a
            href={OPENWA_DASHBOARD_URL}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-11 items-center justify-between rounded-lg px-3 text-emerald-300 hover:bg-white/10"
          >
            <span className="flex items-center">
              <ExternalLink className="mr-3 h-5 w-5" />
              OpenWA Gateway
            </span>
          </a>
        </nav>
        <div className="border-t border-white/10 p-4">
          <p className="truncate text-sm">{admin?.full_name || 'Platform admin'}</p>
          <p className="truncate text-xs text-slate-400">{admin?.email}</p>
          <button type="button" onClick={logout} className="mt-3 flex min-h-11 items-center text-sm text-slate-300 hover:text-white">
            <LogOut className="mr-2 h-4 w-4" />
            Log out
          </button>
        </div>
      </aside>
      <div className="lg:pl-64">
        <header className="flex items-center justify-between border-b bg-white px-4 py-3 lg:hidden">
          <div className="flex gap-4 text-sm font-medium">
            <Link href="/admin">Overview</Link>
            <Link href="/admin/clients">Clients</Link>
            <a href={OPENWA_DASHBOARD_URL} target="_blank" rel="noreferrer" className="text-emerald-700">
              OpenWA ↗
            </a>
          </div>
          <button type="button" onClick={logout} className="min-h-11 text-sm text-gray-600">Log out</button>
        </header>
        <main className="p-4 sm:p-6">{children}</main>
      </div>
    </div>
  )
}
