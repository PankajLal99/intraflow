'use client'

import { useState } from 'react'
import { ChevronDown, ChevronRight, ExternalLink, Sparkles, MessageSquare, Users, Bot } from 'lucide-react'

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
}

export type PricingModel = {
  provider: string
  billing_basis: string
  openwa_per_msg_inr: number
  openwa_per_msg_usd: number
  ai_run_inr: number
  ai_run_usd: number
  meta_utility_inr: number
  meta_utility_usd: number
  meta_marketing_inr: number
  meta_marketing_usd: number
  usd_inr_rate: number
  meta_pricing_url: string
  openwa_capabilities: string[]
}

export type TenantPricingRow = {
  tenant_id: string
  name: string
  slug: string
  status: string
  summary: PricingSummary
  daily: DailyRow[]
}

function fmtInr(v: number) {
  return `₹${Number(v || 0).toFixed(2)}`
}

function fmtUsd(v: number) {
  return `$${Number(v || 0).toFixed(4)}`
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
            <th className="px-4 py-3 text-right">IntraFlow Charge (INR / USD)</th>
            <th className="px-4 py-3 text-right">Meta Utility Ref.</th>
            <th className="px-4 py-3 text-right">You Save</th>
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
                    <div className="text-xs text-gray-500">{fmtUsd(day.total_usd)}</div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-gray-500">
                    <div>{fmtInr(day.meta_equivalent_inr)}</div>
                    <div className="text-xs">{fmtUsd(day.meta_equivalent_usd)}</div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums font-medium text-blue-700">
                    <div>{fmtInr(day.savings_inr)}</div>
                    <div className="text-xs">{fmtUsd(day.savings_usd)}</div>
                  </td>
                </tr>
                {isOpen && (
                  <tr key={`${day.date}-details`} className="bg-slate-50/70">
                    <td colSpan={7} className="px-6 py-3">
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
                              <th className="px-3 py-2 text-right">Message Charge (INR / USD)</th>
                              <th className="px-3 py-2 text-right">Meta Ref.</th>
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
                                  {fmtInr(b.total_inr)} <span className="text-slate-400">({fmtUsd(b.total_usd)})</span>
                                </td>
                                <td className="px-3 py-2 text-right tabular-nums text-slate-500">
                                  {fmtInr(b.meta_equivalent_inr)} <span className="text-slate-400">({fmtUsd(b.meta_equivalent_usd)})</span>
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
}: {
  title: string
  subtitle: string
  pricingModel: PricingModel
  summary: PricingSummary
  daily?: DailyRow[]
  tenants?: TenantPricingRow[]
  days: number
  onDaysChange: (d: number) => void
}) {
  const [expandedTenant, setExpandedTenant] = useState<string | null>(tenants?.[0]?.tenant_id || null)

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

      {/* OpenWA + AI Workflow Model vs Official Meta Pricing */}
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 sm:p-5 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-emerald-950 font-semibold">
            <Sparkles className="h-5 w-5 text-emerald-700" />
            <span>{pricingModel.provider} — Usage-Based Rates (INR & USD)</span>
          </div>
          <a
            href={pricingModel.meta_pricing_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline"
          >
            Official Meta API Pricing <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-lg bg-white p-3 border border-emerald-100">
            <div className="text-gray-500">IntraFlow WhatsApp Message</div>
            <div className="text-base font-bold text-emerald-700 mt-0.5">
              {fmtInr(pricingModel.openwa_per_msg_inr)} <span className="text-xs font-normal text-gray-500">/ {fmtUsd(pricingModel.openwa_per_msg_usd)}</span>
            </div>
          </div>
          <div className="rounded-lg bg-white p-3 border border-emerald-100">
            <div className="text-gray-500">AI Workflow / Reply Run</div>
            <div className="text-base font-bold text-emerald-700 mt-0.5">
              {fmtInr(pricingModel.ai_run_inr)} <span className="text-xs font-normal text-gray-500">/ {fmtUsd(pricingModel.ai_run_usd)}</span>
            </div>
          </div>
          <div className="rounded-lg bg-white p-3 border border-emerald-100">
            <div className="text-gray-500">Official Meta Utility / Marketing Ref.</div>
            <div className="text-base font-bold text-gray-800 mt-0.5">
              {fmtInr(pricingModel.meta_utility_inr)} – {fmtInr(pricingModel.meta_marketing_inr)}{' '}
              <span className="text-xs font-normal text-gray-500">/ {fmtUsd(pricingModel.meta_utility_usd)} – {fmtUsd(pricingModel.meta_marketing_usd)}</span>
            </div>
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
          <div className="text-xs text-gray-500">IntraFlow Message + AI Charge</div>
          <div className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">{fmtInr(summary.total_inr)}</div>
          <div className="text-xs text-gray-500 mt-0.5 tabular-nums">{fmtUsd(summary.total_usd)} USD (1 USD = ₹{pricingModel.usd_inr_rate})</div>
        </div>
        <div className="rounded-xl border border-blue-200 bg-white p-4 shadow-sm">
          <div className="text-xs text-gray-500">Meta Utility Equivalent & Savings</div>
          <div className="mt-2 text-2xl font-bold text-blue-700 tabular-nums">Save {fmtInr(summary.savings_inr)}</div>
          <div className="text-xs text-gray-500 mt-0.5 tabular-nums">
            Meta ref: {fmtInr(summary.meta_equivalent_inr)} ({fmtUsd(summary.meta_equivalent_usd)})
          </div>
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
                  <th className="px-4 py-3 text-right">Meta Ref.</th>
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
                          <div className="text-xs text-gray-500">{fmtUsd(t.summary.total_usd)}</div>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-gray-500">
                          <div>{fmtInr(t.summary.meta_equivalent_inr)}</div>
                          <div className="text-xs">{fmtUsd(t.summary.meta_equivalent_usd)}</div>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr key={`${t.tenant_id}-days`} className="bg-slate-50/60">
                          <td colSpan={6} className="p-4">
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
        Honest Pricing Policy: Usage charges cover ~35% WhatsApp gateway delivery, ~35% cloud server &amp; media infrastructure, and ~30% platform engineering &amp; support — with zero fixed monthly fees.{' '}
        <a href="/privacy-policy#honest-pricing" className="underline hover:text-gray-700">
          Learn more
        </a>
      </p>
    </div>
  )
}
