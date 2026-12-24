'use client'

import { useState } from 'react'
import { ChevronDown, ChevronRight, Sparkles, MessageSquare, Users, Bot } from 'lucide-react'
import axios from 'axios'
import { API } from '@/lib/workspace'

export type BreakdownRow = {
  target: string
  whatsapp_id: string
  event_type: string
  direction: string
  count: number
  total_inr: number
  total_usd: number
  meta_equivalent_inr: number
  meta_equivalent_usd: number
}

export type DailyRow = {
  date: string
  total_messages: number
  outbound_messages: number
  inbound_messages: number
  distinct_targets: number
  ai_workflow_runs: number
  openwa_inr: number
  openwa_usd: number
  ai_inr: number
  ai_usd: number
  total_inr: number
  total_usd: number
  meta_equivalent_inr: number
  meta_equivalent_usd: number
  savings_inr: number
  savings_usd: number
  breakdown: BreakdownRow[]
}

export type PricingSummary = {
  total_messages: number
  outbound_messages: number
  inbound_messages: number
  distinct_targets: number
  ai_workflow_runs: number
  openwa_inr: number
  openwa_usd: number
  ai_inr: number
  ai_usd: number
  total_inr: number
  total_usd: number
  meta_equivalent_inr: number
  meta_equivalent_usd: number
  savings_inr: number
  savings_usd: number
  monthly_inr?: number | null
  included_messages?: number | null
  additional_messages?: number | null
  hard_message_limit?: number | null
  monthly_messages_remaining?: number | null
  message_limit_reached?: boolean
  billable_units?: number
  overage_units?: number
  overage_inr?: number
  estimated_invoice_inr?: number | null
  allowance_remaining?: number | null
}

export type PricingModel = {
  provider: string
  billing_basis: string
  openwa_per_msg_inr: number
  openwa_per_msg_usd: number
  openwa_repeat_msg_inr?: number
  openwa_repeat_msg_usd?: number
  is_custom?: boolean
  plan_label?: string | null
  ai_run_inr: number
  ai_run_usd: number
  meta_utility_inr: number
  meta_utility_usd: number
  meta_marketing_inr: number
  meta_marketing_usd: number
  usd_inr_rate: number
  meta_pricing_url: string
  openwa_capabilities: string[]
  plans: {
    id: string
    label: string
    monthly_inr: number | null
    included_messages: number | null
    max_workflows: number | null
  }[]
}

export type TenantPricingRow = {
  tenant_id: string
  name: string
  slug: string
  status: string
  summary: PricingSummary
  daily: DailyRow[]
}

type PlanChangeEvent = {
  id: string
  actor: string
  created_at: string
  before: { plan_label: string; monthly_inr: number | null }
  after: { plan_label: string; monthly_inr: number | null }
  monthly_delta_inr: number | null
  notification: { status: string; recipients?: string[]; detail?: string }
}

function fmtInr(v: number) {
  return `₹${Number(v || 0).toFixed(2)}`
}

function DailyTable({ daily }: { daily: DailyRow[] }) {
  const [expandedDay, setExpandedDay] = useState<string | null>(daily[0]?.date || null)

  if (!daily.length) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-6 text-center text-sm text-gray-500">
        No messages or AI workflow runs recorded in this period.
      </div>
    )
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
      <table className="min-w-full divide-y divide-gray-200 text-sm">
        <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
          <tr>
            <th className="px-4 py-3">Date</th>
            <th className="px-4 py-3 text-right">Messages (Out / In)</th>
            <th className="px-4 py-3 text-right">Groups / Targets</th>
            <th className="px-4 py-3 text-right">AI Runs</th>
            <th className="px-4 py-3 text-right">Rate-Based Usage Value</th>
            <th className="px-4 py-3 text-right">Included Units</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {daily.map((day) => {
            const isOpen = expandedDay === day.date
            return (
              <>
                <tr
                  key={day.date}
                  onClick={() => setExpandedDay(isOpen ? null : day.date)}
                  className="cursor-pointer hover:bg-emerald-50/40 transition-colors"
                >
                  <td className="px-4 py-3 font-medium text-gray-900 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5">
                      {isOpen ? <ChevronDown className="h-4 w-4 text-gray-500" /> : <ChevronRight className="h-4 w-4 text-gray-500" />}
                      {day.date}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-gray-700">
                    <span className="font-semibold text-gray-900">{day.total_messages}</span>{' '}
                    <span className="text-xs text-gray-500">({day.outbound_messages} / {day.inbound_messages})</span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-gray-700">{day.distinct_targets}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-gray-700">{day.ai_workflow_runs}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <div className="font-semibold text-emerald-700">{fmtInr(day.total_inr)}</div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums font-medium text-blue-700">
                    <div>{day.outbound_messages + day.ai_workflow_runs}</div>
                  </td>
                </tr>
                {isOpen && (
                  <tr key={`${day.date}-details`} className="bg-slate-50/70">
                    <td colSpan={6} className="px-6 py-3">
                      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
                        Per-Group & Message Breakdown — {day.date}
                      </div>
                      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                        <table className="min-w-full divide-y divide-slate-100 text-xs">
                          <thead className="bg-slate-50 text-left text-slate-500">
                            <tr>
                              <th className="px-3 py-2">Group / Contact</th>
                              <th className="px-3 py-2">Event Type</th>
                              <th className="px-3 py-2">Direction</th>
                              <th className="px-3 py-2 text-right">Count</th>
                              <th className="px-3 py-2 text-right">Message Charge (INR)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {day.breakdown.map((b, idx) => (
                              <tr key={`${day.date}-${idx}`}>
                                <td className="px-3 py-2 font-medium text-slate-900">{b.target}</td>
                                <td className="px-3 py-2 text-slate-600">{b.event_type}</td>
                                <td className="px-3 py-2 text-slate-600">{b.direction}</td>
                                <td className="px-3 py-2 text-right tabular-nums font-semibold">{b.count}</td>
                                <td className="px-3 py-2 text-right tabular-nums text-emerald-700">
                                  {fmtInr(b.total_inr)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </td>
                  </tr>
                )}
              </>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export default function PricingUsageView({
  title,
  subtitle,
  pricingModel,
  summary,
  daily,
  tenants,
  days,
  onDaysChange,
  currentPlan,
  onPlanChanged,
  planChanges = [],
}: {
  title: string
  subtitle: string
  pricingModel: PricingModel
  summary: PricingSummary
  daily?: DailyRow[]
  tenants?: TenantPricingRow[]
  days: number
  onDaysChange: (d: number) => void
  currentPlan?: string
  onPlanChanged?: () => Promise<void>
  planChanges?: PlanChangeEvent[]
}) {
  const [expandedTenant, setExpandedTenant] = useState<string | null>(tenants?.[0]?.tenant_id || null)
  const [selectedPlan, setSelectedPlan] = useState(currentPlan === 'business' ? 'professional' : currentPlan || 'starter')
  const [planBusy, setPlanBusy] = useState(false)
  const [planNotice, setPlanNotice] = useState('')

  const changePlan = async () => {
    setPlanBusy(true)
    setPlanNotice('')
    try {
      const response = await axios.post(
        `${API}/api/v1/auth/plan`,
        { plan: selectedPlan },
        { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } },
      )
      const tenant = response.data?.tenant
      if (tenant) localStorage.setItem('tenant', JSON.stringify(tenant))
      const change = response.data?.plan_change
      const delta = change?.monthly_delta_inr
      const impact = delta === null || delta === undefined
        ? 'custom commercial impact'
        : `${delta >= 0 ? '+' : ''}₹${Number(delta).toLocaleString('en-IN')}/month`
      const delivery = change?.notification?.status === 'sent'
        ? 'confirmation email sent'
        : 'email not sent; event recorded'
      setPlanNotice(`Plan changed to ${tenant?.plan_label || selectedPlan} · ${impact} · ${delivery}.`)
      if (onPlanChanged) await onPlanChanged()
    } catch (err: any) {
      setPlanNotice(err?.response?.data?.detail || 'Could not change the plan.')
    } finally {
      setPlanBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
          <p className="text-sm text-gray-600">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          {[1, 7, 30].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => onDaysChange(d)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium border ${
                days === d
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
              }`}
            >
              {d === 1 ? 'Today' : `Last ${d} days`}
            </button>
          ))}
        </div>
      </div>

      {!tenants && currentPlan && (
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-semibold text-slate-950">Your plan</h2>
              <p className="mt-1 text-xs text-slate-500">
                {pricingModel.is_custom
                  ? `${pricingModel.plan_label || 'Custom'} legacy contract: usage is charged at the agreed message and AI rates.`
                  : 'Free during launch: no platform fee, message fee, or AI-run fee for now.'}
              </p>
            </div>
            {!pricingModel.is_custom ? <div className="flex flex-col gap-2 sm:flex-row">
              <select
                value={selectedPlan}
                onChange={(event) => setSelectedPlan(event.target.value)}
                className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
              >
                {pricingModel.plans.map((plan) => (
                  <option key={plan.id} value={plan.id}>
                    {plan.label} · {plan.monthly_inr === null ? 'Custom' : `₹${plan.monthly_inr.toLocaleString('en-IN')}/month`}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={changePlan}
                disabled={planBusy || selectedPlan === (currentPlan === 'business' ? 'professional' : currentPlan)}
                className="min-h-11 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-40"
              >
                {planBusy ? 'Saving…' : 'Change plan'}
              </button>
            </div> : (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">
                {pricingModel.plan_label || 'Custom'} plan
              </span>
            )}
          </div>
          {planNotice && <p className="mt-3 text-xs text-slate-700">{planNotice}</p>}
        </section>
      )}

      {planChanges.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="font-semibold text-slate-950">Plan change history</h2>
          <div className="mt-3 divide-y divide-slate-100">
            {[...planChanges].reverse().map((event) => (
              <div key={event.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    {event.before.plan_label} → {event.after.plan_label}
                  </p>
                  <p className="text-xs text-slate-500">
                    {new Date(event.created_at).toLocaleString()} · {event.actor}
                  </p>
                </div>
                <div className="text-xs text-slate-600 sm:text-right">
                  <p>
                    {event.monthly_delta_inr == null
                      ? 'Custom monthly impact'
                      : `${event.monthly_delta_inr >= 0 ? '+' : ''}₹${event.monthly_delta_inr.toLocaleString('en-IN')}/month`}
                  </p>
                  <p className={event.notification.status === 'sent' ? 'text-emerald-700' : 'text-amber-700'}>
                    {event.notification.status === 'sent'
                      ? 'Confirmation email sent'
                      : event.notification.status === 'not_configured'
                        ? 'Email not configured; event recorded'
                        : 'Email delivery failed; event recorded'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* OpenWA + AI allowances */}
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 sm:p-5 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-emerald-950 font-semibold">
            <Sparkles className="h-5 w-5 text-emerald-700" />
            <span>{pricingModel.provider} — Rates and allowances</span>
          </div>
          <span className="text-xs font-medium text-emerald-800">Paired WhatsApp · OpenWA gateway</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-lg bg-white p-3 border border-emerald-100">
            <div className="text-gray-500">{pricingModel.is_custom ? 'First / repeat message' : 'Message overage'}</div>
            <div className="text-base font-bold text-emerald-700 mt-0.5">
              {fmtInr(pricingModel.openwa_per_msg_inr)}
              {pricingModel.is_custom && <> / {fmtInr(pricingModel.openwa_repeat_msg_inr || 0)}</>}
              <span className="text-xs font-normal text-gray-500"> {pricingModel.is_custom ? 'same target/day' : '/ message'}</span>
            </div>
          </div>
          <div className="rounded-lg bg-white p-3 border border-emerald-100">
            <div className="text-gray-500">{pricingModel.is_custom ? 'AI run rate' : 'AI run overage'}</div>
            <div className="text-base font-bold text-emerald-700 mt-0.5">
              {fmtInr(pricingModel.ai_run_inr)} <span className="text-xs font-normal text-gray-500">/ AI run</span>
            </div>
          </div>
          <div className="rounded-lg bg-white p-3 border border-emerald-100">
            <div className="text-gray-500">Primary provider</div>
            <div className="text-base font-bold text-gray-800 mt-0.5">OpenWA + paired WhatsApp</div>
          </div>
        </div>
        <ul className="space-y-1 text-xs text-emerald-900 list-disc pl-4">
          {pricingModel.openwa_capabilities.map((cap, i) => (
            <li key={i}>{cap}</li>
          ))}
        </ul>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-gray-500">
            <span>Total Messages</span>
            <MessageSquare className="h-4 w-4 text-gray-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-gray-900 tabular-nums">{summary.total_messages}</div>
          <div className="text-xs text-gray-500 mt-0.5">
            {summary.outbound_messages} outbound · {summary.inbound_messages} inbound
          </div>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-gray-500">
            <span>Groups / Targets & AI Runs</span>
            <Users className="h-4 w-4 text-gray-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-gray-900 tabular-nums">{summary.distinct_targets}</div>
          <div className="text-xs text-gray-500 mt-0.5 flex items-center gap-1">
            <Bot className="h-3.5 w-3.5" /> {summary.ai_workflow_runs} AI workflow runs
          </div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-white p-4 shadow-sm">
          <div className="text-xs text-gray-500">{tenants ? 'Platform Usage Value' : 'Estimated Bill'}</div>
          <div className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
            {tenants ? fmtInr(summary.total_inr) : summary.estimated_invoice_inr == null ? 'Custom' : fmtInr(summary.estimated_invoice_inr)}
          </div>
          <div className="text-xs text-gray-500 mt-0.5">
            {tenants ? 'Live WhatsApp message usage before tenant allowances' : summary.included_messages == null
              ? 'Custom allowance'
              : `${summary.allowance_remaining ?? 0} of ${summary.included_messages} included remaining · ${summary.monthly_messages_remaining ?? 0} total slots left · test messages excluded`}
          </div>
        </div>
        <div className="rounded-xl border border-blue-200 bg-white p-4 shadow-sm">
          <div className="text-xs text-gray-500">OpenWA Provider Status</div>
          <div className="mt-2 text-xl font-bold text-blue-700">Paired</div>
          <div className="text-xs text-gray-500 mt-0.5">QR session, groups, media, and direct replies</div>
        </div>
      </div>

      {/* Admin: All-Tenants Expandable Table */}
      {tenants ? (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-gray-900">All Clients Usage & Charges (Click to expand)</h2>
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Client / Workspace</th>
                  <th className="px-4 py-3 text-right">Messages</th>
                  <th className="px-4 py-3 text-right">Groups / Targets</th>
                  <th className="px-4 py-3 text-right">AI Runs</th>
                  <th className="px-4 py-3 text-right">Charge (INR / USD)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {tenants.map((t) => {
                  const isOpen = expandedTenant === t.tenant_id
                  return (
                    <>
                      <tr
                        key={t.tenant_id}
                        onClick={() => setExpandedTenant(isOpen ? null : t.tenant_id)}
                        className="cursor-pointer hover:bg-emerald-50/40"
                      >
                        <td className="px-4 py-3 font-medium text-gray-900">
                          <span className="inline-flex items-center gap-1.5">
                            {isOpen ? <ChevronDown className="h-4 w-4 text-gray-500" /> : <ChevronRight className="h-4 w-4 text-gray-500" />}
                            {t.name} <span className="text-xs text-gray-400">({t.slug})</span>
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">{t.summary.total_messages}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{t.summary.distinct_targets}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{t.summary.ai_workflow_runs}</td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          <div className="font-semibold text-emerald-700">{fmtInr(t.summary.total_inr)}</div>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr key={`${t.tenant_id}-days`} className="bg-slate-50/60">
                          <td colSpan={5} className="p-4">
                            <DailyTable daily={t.daily} />
                          </td>
                        </tr>
                      )}
                    </>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-gray-900">Day-by-Day Usage & Charges (Click any day to expand)</h2>
          <DailyTable daily={daily || []} />
        </div>
      )}

      <p className="text-xs text-gray-500 pt-2">
        {pricingModel.is_custom
          ? 'This workspace uses its custom legacy usage contract; public launch pricing does not replace it.'
          : 'Platform access and usage are free during the current launch period. Included unit limits still apply.'}{' '}
        <a href="/privacy-policy#honest-pricing" className="underline hover:text-gray-700">
          Learn more
        </a>
      </p>
    </div>
  )
}
