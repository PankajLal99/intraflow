'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import {
  Plus, Play, Edit, Trash2, Headphones, Package, UserPlus,
  ArrowRight, CheckCircle2, ShieldAlert, Send, Smartphone, RefreshCw, Activity, Bot, Sparkles,
} from 'lucide-react'
import axios from 'axios'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface WorkflowNode {
  id: string
  type: string
  data?: { label?: string; message?: string; condition?: string; action?: string }
}

interface Workflow {
  id: string
  name: string
  description: string
  status: string
  version: number
  updated_at: string
  definition?: { nodes?: WorkflowNode[]; edges?: { source: string; target: string }[] }
}

interface TraceStep {
  id: string
  type: string
  label: string
  output?: string
  matched?: boolean
}

interface FlowExecution {
  id: string
  workflow_id: string
  workflow_name: string
  status: string
  message: string
  reply: string
  from: string
  trace: TraceStep[]
  started_at: string | null
}

interface WhatsAppSession {
  id: string
  session_id: string
  phone_number: string
  status: string
  qr_code?: string | null
}

const templates = [
  {
    name: 'Customer Support Bot',
    description: 'Answer common questions and hand off when someone asks for a person.',
    icon: Headphones,
    nodes: [
      { id: 'support-trigger', type: 'trigger', data: { label: 'New WhatsApp message' } },
      { id: 'support-check', type: 'condition', data: { label: 'Asks for a person', condition: "message contains 'agent' or 'human'" } },
      { id: 'support-handoff', type: 'action', data: { label: 'Hand off to team', action: 'handoff' } },
      { id: 'support-reply', type: 'agent', data: { label: 'AI Support Reply', message: 'Help the customer politely' } },
    ],
    edges: [
      { source: 'support-trigger', target: 'support-check' },
      { source: 'support-check', target: 'support-handoff' },
      { source: 'support-check', target: 'support-reply' },
    ],
  },
  {
    name: 'Order Tracking',
    description: 'Look up an order and send the current delivery status.',
    icon: Package,
    nodes: [
      { id: 'order-trigger', type: 'trigger', data: { label: 'Customer asks about an order' } },
      { id: 'order-action', type: 'action', data: { label: 'Look up order', action: 'lookup_order' } },
    ],
    edges: [{ source: 'order-trigger', target: 'order-action' }],
  },
  {
    name: 'Lead Qualification',
    description: 'Collect a name, need, and time, then save the lead.',
    icon: UserPlus,
    nodes: [
      { id: 'lead-trigger', type: 'trigger', data: { label: 'New lead message' } },
      { id: 'lead-ask', type: 'message', data: { label: 'Ask what they need', message: 'What are you looking for, and when works for a quick call?' } },
      { id: 'lead-action', type: 'action', data: { label: 'Save lead', action: 'save_lead' } },
    ],
    edges: [
      { source: 'lead-trigger', target: 'lead-ask' },
      { source: 'lead-ask', target: 'lead-action' },
    ],
  },
]

function statusClass(status: string) {
  if (status === 'active') return 'bg-emerald-100 text-emerald-800 border-emerald-200'
  if (status === 'paused') return 'bg-amber-100 text-amber-800 border-amber-200'
  return 'bg-slate-100 text-slate-700 border-slate-200'
}

function nodePillClass(type: string) {
  if (type === 'trigger') return 'bg-emerald-50 text-emerald-700 border-emerald-200'
  if (type === 'condition') return 'bg-purple-50 text-purple-700 border-purple-200'
  if (type === 'agent') return 'bg-indigo-50 text-indigo-700 border-indigo-200'
  if (type === 'action') return 'bg-amber-50 text-amber-700 border-amber-200'
  return 'bg-blue-50 text-blue-700 border-blue-200'
}

export default function WorkflowsPage() {
  const [workflows, setWorkflows] = useState<Workflow[]>([])
  const [executions, setExecutions] = useState<FlowExecution[]>([])
  const [sessions, setSessions] = useState<WhatsAppSession[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyTemplate, setBusyTemplate] = useState('')

  const [testId, setTestId] = useState('')
  const [testMessage, setTestMessage] = useState('Where is order ORD-1001?')
  const [testBusy, setTestBusy] = useState(false)
  const [testResult, setTestResult] = useState<{ reply: string; blocked?: boolean; trace?: TraceStep[] } | null>(null)

  const [simMessage, setSimMessage] = useState('Where is my order ORD-1002?')
  const [simBusy, setSimBusy] = useState(false)
  const [simResult, setSimResult] = useState<any>(null)
  const [sessionBusy, setSessionBusy] = useState(false)

  const [showSetup, setShowSetup] = useState(false)
  const [setupName, setSetupName] = useState('Product Stock & Price Agent')
  const [setupApiUrl, setSetupApiUrl] = useState('http://127.0.0.1:8000/api/v1/whatsapp/catalog/products')
  const [setupApiKey, setSetupApiKey] = useState('')
  const [setupFields, setSetupFields] = useState('name, brand, category, price, availability')
  const [setupTplBody, setSetupTplBody] = useState('Hi {{1}}, here is what we found ({{2}}): {{3}}.')
  const [setupBusy, setSetupBusy] = useState(false)
  const [setupNotice, setSetupNotice] = useState('')
  const [statusTab, setStatusTab] = useState<'all' | 'active' | 'disabled'>('all')
  const [wfSearch, setWfSearch] = useState('')

  const authHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem('token')}`,
  })

  const loadAll = async () => {
    try {
      setError('')
      const [wfRes, exRes, sessRes] = await Promise.all([
        axios.get(`${API}/api/v1/workflows/`, { headers: authHeaders() }),
        axios.get(`${API}/api/v1/workflows/executions`, { headers: authHeaders() }).catch(() => ({ data: [] })),
        axios.get(`${API}/api/v1/whatsapp/sessions`, { headers: authHeaders() }).catch(() => ({ data: [] })),
      ])
      setWorkflows(wfRes.data || [])
      setExecutions(exRes.data || [])
      setSessions(sessRes.data || [])
    } catch (err) {
      console.error('Failed to load workflows:', err)
      setError('Could not load workflows. Check that you are signed in and the API is running.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAll()
  }, [])

  const setLive = async (workflow: Workflow) => {
    setError('')
    try {
      await axios.put(
        `${API}/api/v1/workflows/${workflow.id}`,
        { status: workflow.status === 'active' ? 'draft' : 'active' },
        { headers: authHeaders() }
      )
      await loadAll()
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not update that workflow.')
    }
  }

  const deleteWorkflow = async (id: string) => {
    if (!confirm('Delete this workflow?')) return
    try {
      await axios.delete(`${API}/api/v1/workflows/${id}`, { headers: authHeaders() })
      setWorkflows((current) => current.filter((workflow) => workflow.id !== id))
    } catch (err) {
      console.error('Failed to delete workflow:', err)
      setError('Could not delete that workflow.')
    }
  }

  const runCardTest = async (id: string) => {
    setTestId(id)
    setTestBusy(true)
    setTestResult(null)
    setError('')
    try {
      const response = await axios.post(
        `${API}/api/v1/workflows/${id}/test`,
        { message: testMessage },
        { headers: authHeaders() }
      )
      setTestResult(response.data)
      await loadAll()
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'The test run failed.')
    } finally {
      setTestBusy(false)
    }
  }

  const runWhatsAppSimulation = async () => {
    if (!simMessage.trim()) return
    setSimBusy(true)
    setError('')
    try {
      const response = await axios.post(
        `${API}/api/v1/whatsapp/simulate`,
        {
          message: simMessage,
          session_id: sessions[0]?.session_id || 'simulator',
        },
        { headers: authHeaders() }
      )
      setSimResult(response.data)
      await loadAll()
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'WhatsApp simulation failed.')
    } finally {
      setSimBusy(false)
    }
  }

  const createWhatsAppSession = async () => {
    setSessionBusy(true)
    setError('')
    try {
      await axios.post(`${API}/api/v1/whatsapp/sessions`, {}, { headers: authHeaders() })
      await loadAll()
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not create WhatsApp session.')
    } finally {
      setSessionBusy(false)
    }
  }

  const runAgentSetup = async () => {
    if (!setupName.trim() || !setupApiUrl.trim()) return
    setSetupBusy(true)
    setError('')
    setSetupNotice('')
    try {
      const res = await axios.post(
        `${API}/api/v1/whatsapp/agent-setup`,
        {
          workflow_name: setupName,
          api_url: setupApiUrl,
          api_key: setupApiKey,
          fields: setupFields,
          template_body: setupTplBody,
          activate: true,
        },
        { headers: authHeaders() }
      )
      setSetupNotice(
        `Created template "${res.data.template?.name}" and activated workflow "${res.data.workflow?.name}".`
      )
      await loadAll()
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Agent setup failed.')
    } finally {
      setSetupBusy(false)
    }
  }

  const useTemplate = async (template: (typeof templates)[number]) => {
    setBusyTemplate(template.name)
    setError('')
    try {
      await axios.post(
        `${API}/api/v1/workflows/`,
        {
          name: template.name,
          description: template.description,
          definition: { nodes: template.nodes, edges: template.edges || [], variables: {} },
        },
        { headers: authHeaders() }
      )
      await loadAll()
    } catch (err: any) {
      console.error('Failed to create template:', err)
      setError(err?.response?.data?.detail || 'Could not create that template.')
    } finally {
      setBusyTemplate('')
    }
  }

  const activeWorkflow = workflows.find((w) => w.status === 'active')
  const filteredWorkflows = workflows.filter((w) => {
    const q = wfSearch.trim().toLowerCase()
    if (q && !`${w.name} ${w.description || ''}`.toLowerCase().includes(q)) return false
    if (statusTab === 'active') return w.status === 'active'
    if (statusTab === 'disabled') return w.status !== 'active'
    return true
  })
  const activeGroup = filteredWorkflows.filter((w) => w.status === 'active')
  const disabledGroup = filteredWorkflows.filter((w) => w.status !== 'active')

  const renderWorkflowCard = (workflow: Workflow) => {
    const nodes = workflow.definition?.nodes || []
    return (
      <article key={workflow.id} className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 min-w-0 flex flex-col justify-between shadow-sm hover:shadow transition">
        <div>
          <div className="flex items-start gap-3 mb-2">
            <div className="min-w-0 flex-1">
              <h3 className="text-base sm:text-lg font-semibold text-slate-900 truncate">{workflow.name}</h3>
              <p className="text-sm text-slate-600 mt-0.5 line-clamp-2">
                {workflow.description || 'No description'}
              </p>
            </div>
            <span className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-semibold capitalize border ${statusClass(workflow.status)}`}>
              {workflow.status}
            </span>
          </div>

          <div className="my-3 rounded-lg bg-slate-50 border border-slate-200/80 p-2.5">
            {nodes.length === 0 ? (
              <p className="text-xs text-slate-400">No steps configured yet</p>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {nodes.slice(0, 5).map((node, idx) => (
                  <div key={node.id} className="flex items-center gap-1">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border ${nodePillClass(node.type)}`}>
                      {node.data?.label || node.type}
                    </span>
                    {idx < Math.min(nodes.length, 5) - 1 && (
                      <ArrowRight className="h-3 w-3 text-slate-400 shrink-0" />
                    )}
                  </div>
                ))}
                {nodes.length > 5 && (
                  <span className="text-xs text-slate-500">+{nodes.length - 5} more</span>
                )}
              </div>
            )}
          </div>

          <p className="text-xs text-slate-500 mb-3">
            v{workflow.version} · {nodes.length} step{nodes.length === 1 ? '' : 's'} · Updated {new Date(workflow.updated_at).toLocaleDateString()}
          </p>
        </div>

        <div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/dashboard/workflows/builder?id=${workflow.id}`}
              className="flex-1 inline-flex items-center justify-center min-h-10 px-3 border border-slate-300 rounded-lg hover:bg-slate-50 text-sm font-medium text-slate-900"
            >
              <Edit className="h-4 w-4 mr-1.5" />
              Open Builder
            </Link>
            <button
              onClick={() => {
                setTestId(testId === workflow.id ? '' : workflow.id)
                setTestResult(null)
              }}
              className="min-h-10 px-3 inline-flex items-center justify-center border border-slate-300 rounded-lg text-sm font-medium text-slate-900 hover:bg-slate-50"
            >
              <Play className="h-4 w-4 mr-1.5" />
              Test
            </button>
            <button
              onClick={() => setLive(workflow)}
              className={`min-h-10 px-3 inline-flex items-center justify-center rounded-lg text-sm font-medium border ${
                workflow.status === 'active'
                  ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              }`}
            >
              {workflow.status === 'active' ? 'Pause' : 'Set live'}
            </button>
            <button
              onClick={() => deleteWorkflow(workflow.id)}
              className="min-h-10 min-w-10 inline-flex items-center justify-center border border-red-200 text-red-600 rounded-lg hover:bg-red-50"
              aria-label={`Delete ${workflow.name}`}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>

          {testId === workflow.id && (
            <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
              <textarea
                value={testMessage}
                onChange={(event) => setTestMessage(event.target.value)}
                rows={2}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
              <button
                onClick={() => runCardTest(workflow.id)}
                disabled={testBusy}
                className="min-h-10 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white disabled:bg-slate-300"
              >
                {testBusy ? 'Running…' : 'Run test'}
              </button>
              {testResult && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-sm space-y-1.5">
                  <p className="text-slate-900 whitespace-pre-wrap">{testResult.reply || 'No reply.'}</p>
                  {testResult.trace && testResult.trace.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {testResult.trace.map((step, i) => (
                        <span key={`${step.id}-${i}`} className="text-[11px] bg-white border border-emerald-200 rounded px-1.5 py-0.5 text-emerald-800">
                          {i + 1}. {step.label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </article>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Workflows & Live Flows</h1>
          <p className="text-slate-600 mt-1 text-sm sm:text-base">
            Build branching WhatsApp automations, connect OpenWA, and watch messages flow through step-by-step.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => setShowSetup((v) => !v)}
            className="inline-flex items-center justify-center min-h-11 px-3.5 border border-indigo-300 bg-indigo-50 text-indigo-800 rounded-lg hover:bg-indigo-100 text-sm font-medium"
          >
            <Bot className="h-4 w-4 mr-2" />
            AI Agent + Template Setup
          </button>
          <button
            onClick={loadAll}
            className="inline-flex items-center justify-center min-h-11 px-3.5 border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50 text-sm font-medium"
          >
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </button>
          <Link
            href="/dashboard/workflows/builder"
            className="inline-flex items-center justify-center min-h-11 bg-blue-600 text-white px-4 sm:px-5 py-2.5 rounded-lg hover:bg-blue-700 transition font-medium"
          >
            <Plus className="h-5 w-5 mr-2" />
            Create workflow
          </Link>
        </div>
      </div>

      {showSetup && (
        <section className="bg-white rounded-xl border border-indigo-200 p-4 sm:p-5 space-y-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              Guided Datasource, Meta Template & Flow Setup
            </div>
            <button onClick={() => setShowSetup(false)} className="text-xs text-slate-500 hover:text-slate-800">
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">1. Workflow / Agent Name</label>
              <input
                value={setupName}
                onChange={(e) => setSetupName(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-300 px-3 text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">2. Where to fetch data? (API URL)</label>
              <input
                type="url"
                value={setupApiUrl}
                onChange={(e) => setSetupApiUrl(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-300 px-3 text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">3. How to authenticate? (Optional Bearer / API Key)</label>
              <input
                type="password"
                value={setupApiKey}
                onChange={(e) => setSetupApiKey(e.target.value)}
                placeholder="Leave blank for public or local catalog API"
                className="w-full h-10 rounded-lg border border-slate-300 px-3 text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">4. What fields does your API return?</label>
              <input
                value={setupFields}
                onChange={(e) => setSetupFields(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-300 px-3 text-slate-900"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">5. Meta WhatsApp Template Body</label>
              <input
                value={setupTplBody}
                onChange={(e) => setSetupTplBody(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-300 px-3 text-slate-900"
              />
            </div>
          </div>
          {setupNotice && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              {setupNotice}
            </div>
          )}
          <div className="flex justify-end">
            <button
              onClick={runAgentSetup}
              disabled={setupBusy}
              className="min-h-10 px-5 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
            >
              {setupBusy ? 'Creating Template & Flow…' : 'Create Template & Activate Flow'}
            </button>
          </div>
        </section>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* OpenWA Connection + Live WhatsApp Simulator */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <Smartphone className="h-5 w-5 text-emerald-600" />
                OpenWA WhatsApp
              </div>
              <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${
                sessions.some((s) => s.status === 'connected')
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}>
                {sessions.length > 0 ? sessions[0].status : 'Not connected'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600">
              {sessions.length > 0
                ? `Session: ${sessions[0].session_id}${sessions[0].phone_number ? ` (${sessions[0].phone_number})` : ''}`
                : 'Create a session to bind incoming OpenWA webhooks to this workspace.'}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Active flow:{' '}
              <span className="font-semibold text-slate-800">
                {activeWorkflow ? activeWorkflow.name : 'None (Agent Orchestrator fallback)'}
              </span>
            </p>
          </div>
          <div className="mt-4">
            <button
              onClick={createWhatsAppSession}
              disabled={sessionBusy}
              className="w-full min-h-10 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-sm font-medium text-slate-800 disabled:opacity-50"
            >
              {sessionBusy ? 'Connecting…' : sessions.length > 0 ? 'Add another session' : 'Connect WhatsApp session'}
            </button>
          </div>
        </div>

        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <Send className="h-4 w-4 text-blue-600" />
              Test Inbound WhatsApp Flow
            </div>
            <span className="text-xs text-slate-500">Runs Parent Agent → Active Workflow / AI Agent → Execution Log</span>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={simMessage}
              onChange={(e) => setSimMessage(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && runWhatsAppSimulation()}
              placeholder="Type a customer WhatsApp message (e.g. Where is my order ORD-1002?)"
              className="flex-1 min-h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
            <button
              onClick={runWhatsAppSimulation}
              disabled={simBusy}
              className="min-h-11 px-5 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:bg-slate-300 shrink-0"
            >
              {simBusy ? 'Running…' : 'Send & Trace'}
            </button>
          </div>
          {simResult && (
            <div className={`mt-3 rounded-lg border p-3 text-sm ${
              simResult.blocked ? 'bg-amber-50 border-amber-200' : 'bg-emerald-50/70 border-emerald-200'
            }`}>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <span className="font-semibold text-slate-900">
                  {simResult.blocked ? 'Blocked by Parent Agent' : `Reply (${simResult.workflow_name || 'AI Orchestrator'})`}
                </span>
                {simResult.trace?.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    {simResult.trace.map((step: TraceStep, idx: number) => (
                      <span key={`${step.id}-${idx}`} className="inline-flex items-center gap-1 text-xs bg-white border border-slate-200 rounded px-1.5 py-0.5 text-slate-700">
                        <span className="font-semibold">{idx + 1}.</span> {step.label}
                        {step.output === 'yes' || step.output === 'no' ? ` (${step.output})` : ''}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <p className="text-slate-800 whitespace-pre-wrap">{simResult.reply || 'No reply generated.'}</p>
            </div>
          )}
        </div>
      </section>

      {/* Workflows Grid */}
      {loading ? (
        <div className="text-center py-12">
          <div className="inline-block animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600" />
          <p className="mt-4 text-slate-600">Loading workflows...</p>
        </div>
      ) : workflows.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 sm:p-12 text-center">
          <Play className="h-14 w-14 text-slate-300 mx-auto mb-4" />
          <h3 className="text-lg sm:text-xl font-semibold text-slate-900 mb-2">No workflows yet</h3>
          <p className="text-slate-600 mb-6 text-sm sm:text-base">
            Start from a template below, or build one step at a time.
          </p>
          <Link
            href="/dashboard/workflows/builder"
            className="inline-flex items-center justify-center min-h-11 bg-blue-600 text-white px-5 py-2.5 rounded-lg hover:bg-blue-700 transition"
          >
            <Plus className="h-5 w-5 mr-2" />
            Create your first workflow
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-xl border border-slate-200 p-3">
            <div className="flex items-center gap-1.5">
              {([
                { id: 'all', label: `All (${workflows.length})` },
                { id: 'active', label: `Active (${workflows.filter((w) => w.status === 'active').length})` },
                { id: 'disabled', label: `Paused & Drafts (${workflows.filter((w) => w.status !== 'active').length})` },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setStatusTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    statusTab === tab.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={wfSearch}
              onChange={(e) => setWfSearch(e.target.value)}
              placeholder="Filter workflows…"
              className="h-9 sm:w-64 rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
            />
          </div>

          {activeGroup.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-emerald-700">
                Active / Live ({activeGroup.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {activeGroup.map(renderWorkflowCard)}
              </div>
            </div>
          )}

          {disabledGroup.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
                Paused & Drafts ({disabledGroup.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {disabledGroup.map(renderWorkflowCard)}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Recent Flow Executions ("Flows Going Through") */}
      <section className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-blue-600" />
            <h2 className="text-base sm:text-lg font-semibold text-slate-900">Recent Flow Runs</h2>
          </div>
          <span className="text-xs text-slate-500">{executions.length} recorded run{executions.length === 1 ? '' : 's'}</span>
        </div>
        {executions.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            No flow runs yet. Send a message in the WhatsApp simulator above or test a workflow to see executions here.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {executions.slice(0, 10).map((ex) => (
              <div key={ex.id} className="py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    {ex.status === 'blocked' ? (
                      <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    )}
                    <span className="font-semibold text-sm text-slate-900">{ex.workflow_name}</span>
                    <span className="text-xs text-slate-500">from {ex.from}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                      ex.status === 'blocked' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                    }`}>
                      {ex.status}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-700 truncate">
                    <span className="font-medium text-slate-500">In:</span> {ex.message}
                    {ex.reply ? (
                      <>
                        {' '}· <span className="font-medium text-slate-500">Out:</span> {ex.reply}
                      </>
                    ) : null}
                  </p>
                  {ex.trace?.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1">
                      {ex.trace.map((step, idx) => (
                        <span key={`${ex.id}-${step.id}-${idx}`} className="inline-flex items-center gap-1 text-[11px] bg-slate-50 border border-slate-200 rounded px-1.5 py-0.5 text-slate-600">
                          {idx + 1}. {step.label}
                          {step.output === 'yes' || step.output === 'no' ? ` (${step.output})` : ''}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="text-xs text-slate-400 shrink-0">
                  {ex.started_at ? new Date(ex.started_at).toLocaleString() : ''}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Quick Start Templates */}
      <section className="bg-blue-50/70 border border-blue-100 rounded-xl p-4 sm:p-6">
        <h2 className="text-base sm:text-lg font-semibold text-slate-900 mb-3">Quick start templates</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {templates.map((template) => (
            <div key={template.name} className="bg-white p-4 rounded-lg border border-slate-200 min-w-0">
              <div className="flex items-center gap-2 mb-2">
                <template.icon className="h-5 w-5 text-blue-600 shrink-0" />
                <h3 className="font-semibold text-slate-900">{template.name}</h3>
              </div>
              <p className="text-sm text-slate-600 mb-3">{template.description}</p>
              <button
                onClick={() => useTemplate(template)}
                disabled={busyTemplate === template.name}
                className="min-h-10 text-blue-700 text-sm font-semibold hover:text-blue-800 disabled:text-slate-400"
              >
                {busyTemplate === template.name ? 'Creating…' : 'Use template'}
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
