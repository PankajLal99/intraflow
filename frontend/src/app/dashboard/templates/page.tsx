'use client'

import { FormEvent, useEffect, useState } from 'react'
import axios from 'axios'
import { CheckCircle2, Clock, FileText, Plus, RefreshCw, ShieldAlert, Sparkles } from 'lucide-react'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface TemplateComponent {
  type: string
  format?: string
  text?: string
  buttons?: { type?: string; text: string }[]
}

interface WaTemplate {
  name: string
  language: string
  category?: string
  status?: string
  components: TemplateComponent[]
}

function statusBadge(status?: string) {
  const s = (status || 'LOCAL_DRAFT').toUpperCase()
  if (s === 'APPROVED') return { cls: 'bg-emerald-100 text-emerald-800 border-emerald-200', Icon: CheckCircle2, label: 'Approved' }
  if (s === 'PENDING' || s === 'IN_APPEAL') return { cls: 'bg-amber-100 text-amber-800 border-amber-200', Icon: Clock, label: 'Pending Meta Review' }
  if (s === 'REJECTED') return { cls: 'bg-red-100 text-red-800 border-red-200', Icon: ShieldAlert, label: 'Rejected' }
  return { cls: 'bg-slate-100 text-slate-700 border-slate-200', Icon: FileText, label: 'Local Draft' }
}

export default function TemplatesPage() {
  const [templates, setTemplates] = useState<WaTemplate[]>([])
  const [source, setSource] = useState('')
  const [selected, setSelected] = useState<WaTemplate | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [name, setName] = useState('')
  const [category, setCategory] = useState('UTILITY')
  const [language, setLanguage] = useState('en_US')
  const [headerText, setHeaderText] = useState('')
  const [bodyText, setBodyText] = useState('Hi {{1}}, {{2}} is currently {{3}}.')
  const [footerText, setFooterText] = useState('Reply anytime for help.')
  const [submitting, setSubmitting] = useState(false)
  const [autoBusy, setAutoBusy] = useState(false)

  const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` })

  const loadTemplates = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await axios.get(`${API}/api/v1/whatsapp/templates`, { headers: headers() })
      const list = (res.data.templates || []) as WaTemplate[]
      setTemplates(list)
      setSource(res.data.source || 'builtin')
      if (list.length > 0 && !selected) setSelected(list[0])
    } catch {
      setError('Could not load Meta templates.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadTemplates()
  }, [])

  const registerTemplate = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !bodyText.trim()) return
    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      const res = await axios.post(
        `${API}/api/v1/whatsapp/templates`,
        {
          name,
          category,
          language,
          header_text: headerText,
          body_text: bodyText,
          footer_text: footerText,
        },
        { headers: headers() }
      )
      setNotice(
        res.data.meta_submitted
          ? `Submitted "${res.data.template.name}" to Meta WABA (status: ${res.data.template.status}).`
          : res.data.note || `Saved "${res.data.template.name}" locally.`
      )
      setName('')
      setHeaderText('')
      await loadTemplates()
      setSelected(res.data.template)
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Template registration failed.')
    } finally {
      setSubmitting(false)
    }
  }

  const autoCreateFromUseCase = async () => {
    setAutoBusy(true)
    setError('')
    setNotice('')
    try {
      const res = await axios.post(`${API}/api/v1/whatsapp/templates/auto-from-usecase`, {}, { headers: headers() })
      setNotice(
        `Auto-created ${res.data.count} templates for your use case` +
          (res.data.meta_submitted > 0 ? ` (${res.data.meta_submitted} submitted to Meta WABA).` : ' (saved locally for preview & workflows).')
      )
      await loadTemplates()
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Auto-create failed.')
    } finally {
      setAutoBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Meta Templates & Approval</h1>
          <p className="text-slate-600 mt-1 text-sm">
            Register WhatsApp templates with Meta, track approval status, and preview how they look to customers.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={autoCreateFromUseCase}
            disabled={autoBusy}
            className="inline-flex items-center justify-center min-h-10 px-4 rounded-lg bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4 mr-2" />
            {autoBusy ? 'Generating…' : 'Auto-Create from Use Case'}
          </button>
          <button
            onClick={loadTemplates}
            className="inline-flex items-center justify-center min-h-10 px-4 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4 mr-2" />
            Sync from Meta {source === 'meta' ? '(Connected)' : ''}
          </button>
        </div>
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {notice && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}

      {/* Register & Preview Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Registration Form */}
        <form onSubmit={registerTemplate} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3.5 shadow-sm">
          <div className="flex items-center gap-2 font-semibold text-slate-900">
            <Plus className="h-4 w-4 text-blue-600" />
            Register New Meta Template
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Template Name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. product_stock_alert"
                className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-300 px-2.5 text-sm text-slate-900 bg-white"
              >
                <option value="UTILITY">UTILITY</option>
                <option value="MARKETING">MARKETING</option>
                <option value="AUTHENTICATION">AUTHENTICATION</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Header (optional)</label>
              <input
                value={headerText}
                onChange={(e) => setHeaderText(e.target.value)}
                placeholder="e.g. Stock & Pricing Update"
                className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Language</label>
              <input
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Body (use {'{{1}}'}, {'{{2}}'} for variables)</label>
            <textarea
              required
              rows={3}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Footer (optional)</label>
            <input
              value={footerText}
              onChange={(e) => setFooterText(e.target.value)}
              className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-11 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting ? 'Submitting to Meta…' : 'Submit Template for Meta Approval'}
          </button>
        </form>

        {/* Live WhatsApp Preview */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between shadow-sm">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-emerald-600" />
                Template Preview: {selected?.name || 'Draft'}
              </span>
              {selected && (
                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${statusBadge(selected.status).cls}`}>
                  {statusBadge(selected.status).label}
                </span>
              )}
            </div>
            <div className="rounded-xl border border-emerald-200 bg-[#efeae2] p-4 min-h-[200px] flex items-center justify-center">
              {selected ? (
                <div className="w-full max-w-md rounded-2xl bg-white p-3.5 shadow-sm text-sm text-slate-900 space-y-1.5">
                  {selected.components.find((c) => c.type === 'HEADER')?.text && (
                    <p className="font-bold text-slate-900">
                      {selected.components.find((c) => c.type === 'HEADER')?.text}
                    </p>
                  )}
                  <p className="whitespace-pre-wrap">
                    {selected.components.find((c) => c.type === 'BODY')?.text || ''}
                  </p>
                  {selected.components.find((c) => c.type === 'FOOTER')?.text && (
                    <p className="text-xs text-slate-400">
                      {selected.components.find((c) => c.type === 'FOOTER')?.text}
                    </p>
                  )}
                  {selected.components.find((c) => c.type === 'BUTTONS')?.buttons && (
                    <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-1.5">
                      {selected.components.find((c) => c.type === 'BUTTONS')?.buttons?.map((b, i) => (
                        <span key={i} className="flex-1 text-center py-1.5 rounded bg-slate-50 border border-slate-200 text-blue-600 font-medium text-xs">
                          {b.text}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm text-slate-500">Select a template below to preview it.</p>
              )}
            </div>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Approval flow: <strong>Submit → Pending Meta Review → Approved</strong>. Approved templates can be sent anytime outside the 24-hour WhatsApp window.
          </p>
        </div>
      </div>

      {/* All Templates Table */}
      <section className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-semibold text-slate-900">All Templates ({templates.length})</h2>
          <span className="text-xs text-slate-500">Click any row to preview</span>
        </div>
        {loading ? (
          <p className="p-6 text-sm text-slate-500">Loading templates…</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {templates.map((tpl) => {
              const badge = statusBadge(tpl.status)
              const BadgeIcon = badge.Icon
              const body = tpl.components.find((c) => c.type === 'BODY')?.text || ''
              return (
                <button
                  key={tpl.name}
                  type="button"
                  onClick={() => setSelected(tpl)}
                  className={`w-full text-left px-5 py-3.5 hover:bg-slate-50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 transition ${
                    selected?.name === tpl.name ? 'bg-blue-50/70' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-slate-900">{tpl.name}</span>
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                        {tpl.category || 'UTILITY'} · {tpl.language || 'en_US'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 truncate mt-1">{body}</p>
                  </div>
                  <span className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border ${badge.cls}`}>
                    <BadgeIcon className="h-3.5 w-3.5" />
                    {badge.label}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
