'use client'

import { useEffect, useState } from 'react'
import axios from 'axios'
import PricingUsageView from '@/components/PricingUsageView'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

export default function AdminPricingPage() {
  const [days, setDays] = useState(30)
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const token = localStorage.getItem('platform_token')
    if (!token) return
    setLoading(true)
    axios
      .get(`${API}/api/v1/platform/pricing`, {
        params: { days },
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((res) => {
        setData(res.data)
        setError('')
      })
      .catch((err) => setError(err?.response?.data?.detail || 'Failed to load platform pricing'))
      .finally(() => setLoading(false))
  }, [days])

  if (loading && !data) {
    return <div className="p-6 text-sm text-gray-500">Loading all clients usage & pricing…</div>
  }
  if (error && !data) {
    return <div className="p-6 text-sm text-red-600">{error}</div>
  }
  if (!data) return null

  return (
    <PricingUsageView
      title="All Clients — Usage & Pricing"
      subtitle="Platform-wide plan fees, included usage, and metered WhatsApp/AI overage."
      pricingModel={data.pricing_model}
      summary={data.grand_summary}
      tenants={data.tenants}
      days={days}
      onDaysChange={setDays}
    />
  )
}
