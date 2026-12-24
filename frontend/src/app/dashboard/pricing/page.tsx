'use client'

import { useEffect, useState } from 'react'
import axios from 'axios'
import PricingUsageView from '@/components/PricingUsageView'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

export default function TenantPricingPage() {
  const [days, setDays] = useState(30)
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (!token) return
    setLoading(true)
    axios
      .get(`${API}/api/v1/analytics/pricing`, {
        params: { days },
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((res) => {
        setData(res.data)
        setError('')
      })
      .catch((err) => setError(err?.response?.data?.detail || 'Failed to load usage & pricing'))
      .finally(() => setLoading(false))
  }, [days])

  if (loading && !data) {
    return <div className="p-6 text-sm text-gray-500">Loading usage & pricing…</div>
  }
  if (error && !data) {
    return <div className="p-6 text-sm text-red-600">{error}</div>
  }
  if (!data) return null

  return (
    <PricingUsageView
      title="Usage & Pricing"
      subtitle="Your monthly allowance, current usage, and metered overage in one place."
      pricingModel={data.pricing_model}
      currentPlan={data.current_plan}
      planChanges={data.plan_changes || []}
      summary={data.summary}
      daily={data.daily}
      days={days}
      onDaysChange={setDays}
      onPlanChanged={async () => {
        const token = localStorage.getItem('token')
        const response = await axios.get(`${API}/api/v1/analytics/pricing`, {
          params: { days },
          headers: { Authorization: `Bearer ${token}` },
        })
        setData(response.data)
      }}
    />
  )
}
