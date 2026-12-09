'use client'

import { useEffect, useState, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import {
  Bot, FileText, Globe, Save, ArrowLeft, Plus, Trash2, MessageSquare, GitBranch, Zap, Code, X, List, Network, Sparkles, Wrench,
} from 'lucide-react'
import axios from 'axios'
import GraphView, { visibleEdges } from './GraphView'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface Node {
  id: string
  type: string
  data: {
    label?: string
    message?: string
    condition?: string
    condition_mode?: string
    action?: string
    agent_type?: string
    api_id?: string
    api_url?: string
    template_name?: string
    template_language?: string
    template_params?: string[]
    tool_name?: string
    arguments?: Record<string, unknown>
    options?: string[]
    wait_for_reply?: boolean
  }
}

interface TenantApi {
  id: string
  name: string
  url: string
  method: string
  description?: string
}

const nodeTypes = [
  { type: 'trigger', label: 'Trigger', icon: Zap, color: 'bg-emerald-100 text-emerald-700' },
  { type: 'message', label: 'Message', icon: MessageSquare, color: 'bg-blue-100 text-blue-700' },
  { type: 'menu', label: 'Interactive Menu', icon: List, color: 'bg-teal-100 text-teal-700' },
  { type: 'template', label: 'Meta Template', icon: FileText, color: 'bg-violet-100 text-violet-700' },
  { type: 'condition', label: 'Condition', icon: GitBranch, color: 'bg-purple-100 text-purple-700' },
  { type: 'mcp_tool', label: 'Client MCP Tool', icon: Wrench, color: 'bg-sky-100 text-sky-700' },
  { type: 'api', label: 'External API', icon: Globe, color: 'bg-cyan-100 text-cyan-700' },
  { type: 'agent', label: 'AI Agent', icon: Bot, color: 'bg-indigo-100 text-indigo-700' },
  { type: 'action', label: 'Action', icon: Code, color: 'bg-amber-100 text-amber-700' },
]

function WorkflowBuilderContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const workflowId = searchParams?.get('id')

  const [workflow, setWorkflow] = useState({
    name: 'New workflow',
    description: '',
    nodes: [] as Node[],
    edges: [] as { source: string; target: string }[],
  })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(Boolean(workflowId))
  const [view, setView] = useState<'graph' | 'list'>('graph')
  const [aiPrompt, setAiPrompt] = useState('')
  const [aiBusy, setAiBusy] = useState(false)
  const [testMessage, setTestMessage] = useState('Where is order ORD-1001?')
  const [testBusy, setTestBusy] = useState(false)
  const [testResult, setTestResult] = useState<{ reply: string; blocked?: boolean; trace: { id: string; type: string; label: string; output?: string; matched?: boolean }[] } | null>(null)
  const [showAiPanel, setShowAiPanel] = useState(false)
  const [showTestPanel, setShowTestPanel] = useState(false)
  const [tenantApis, setTenantApis] = useState<TenantApi[]>([])
  const [newApiName, setNewApiName] = useState('')
  const [newApiUrl, setNewApiUrl] = useState('')
  const [addingApi, setAddingApi] = useState(false)

  const selectedNode = workflow.nodes.find((node) => node.id === selectedId) || null

  const loadTenantApis = () => {
    const token = localStorage.getItem('token')
    if (!token) return
    axios
      .get(`${API}/api/v1/apis/`, { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => setTenantApis(res.data || []))
      .catch(() => {})
  }

  useEffect(() => {
    loadTenantApis()
  }, [])

  useEffect(() => {
    if (!workflowId) return
    const token = localStorage.getItem('token')
    axios
      .get(`${API}/api/v1/workflows/${workflowId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((response) => {
        const definition = response.data.definition || {}
        setWorkflow({
          name: response.data.name || 'Untitled',
          description: response.data.description || '',
          nodes: definition.nodes || [],
          edges: definition.edges || [],
        })
      })
      .catch(() => setNotice('Could not load this workflow.'))
      .finally(() => setLoading(false))
  }, [workflowId])

  const addNode = (type: string) => {
    const meta = nodeTypes.find((item) => item.type === type)
    const node: Node = {
      id: `node-${Date.now()}`,
      type,
      data: {
        label: meta?.label || type,
        message: '',
        condition: '',
        action: type === 'action' ? 'lookup_order' : '',
      },
    }
    setWorkflow((current) => {
      const edges = visibleEdges(current.nodes, current.edges)
      const source = selectedId && current.nodes.some((item) => item.id === selectedId)
        ? selectedId
        : current.nodes[current.nodes.length - 1]?.id
      return {
        ...current,
        nodes: [...current.nodes, node],
        edges: source ? [...edges, { source, target: node.id }] : edges,
      }
    })
    setSelectedId(node.id)
  }

  const deleteNode = (nodeId: string) => {
    setWorkflow((current) => ({
      ...current,
      nodes: current.nodes.filter((node) => node.id !== nodeId),
      edges: current.edges.filter((edge) => edge.source !== nodeId && edge.target !== nodeId),
    }))
    if (selectedId === nodeId) setSelectedId(null)
  }

  const updateNodeData = (nodeId: string, data: Partial<Node['data']>) => {
    setWorkflow((current) => ({
      ...current,
      nodes: current.nodes.map((node) =>
        node.id === nodeId ? { ...node, data: { ...node.data, ...data } } : node
      ),
    }))
  }

  const setOutgoingTarget = (sourceId: string, slotIndex: number, targetId: string) => {
    setWorkflow((current) => {
      const baseEdges = visibleEdges(current.nodes, current.edges)
      const others = baseEdges.filter((e) => e.source !== sourceId)
      const mine = baseEdges.filter((e) => e.source === sourceId)
      const nextMine = [...mine]
      if (targetId) {
        nextMine[slotIndex] = { source: sourceId, target: targetId }
      } else {
        nextMine.splice(slotIndex, 1)
      }
      return {
        ...current,
        edges: [...others, ...nextMine.filter((e) => e && e.target)],
      }
    })
  }

  const saveWorkflow = async () => {
    setSaving(true)
    setNotice('')
    try {
      const token = localStorage.getItem('token')
      const payload = {
        name: workflow.name.trim() || 'Untitled workflow',
        description: workflow.description,
        definition: {
          nodes: workflow.nodes,
          edges: visibleEdges(workflow.nodes, workflow.edges),
          variables: {},
        },
      }
      const headers = { Authorization: `Bearer ${token}` }
      if (workflowId) {
        await axios.put(`${API}/api/v1/workflows/${workflowId}`, payload, { headers })
      } else {
        await axios.post(`${API}/api/v1/workflows/`, payload, { headers })
      }
      router.push('/dashboard/workflows')
    } catch (error: any) {
      console.error('Failed to save workflow:', error)
      setNotice(error?.response?.data?.detail || 'Save failed. Stay on this page and try again.')
    } finally {
      setSaving(false)
    }
  }

  const buildWithAi = async () => {
    setAiBusy(true)
    setNotice('')
    try {
      const token = localStorage.getItem('token')
      const response = await axios.post(
        `${API}/api/v1/workflows/ai-draft`,
        { prompt: aiPrompt },
        { headers: { Authorization: `Bearer ${token}` } }
      )
      const definition = response.data.definition || {}
      setWorkflow({
        name: response.data.name || 'AI workflow',
        description: response.data.description || '',
        nodes: definition.nodes || [],
        edges: definition.edges || [],
      })
      setSelectedId(null)
      setView('graph')
    } catch (error: any) {
      setNotice(error?.response?.data?.detail || 'Could not draft a workflow.')
    } finally {
      setAiBusy(false)
    }
  }

  const runTest = async () => {
    setTestBusy(true)
    setNotice('')
    setTestResult(null)
    try {
      const token = localStorage.getItem('token')
      const headers = { Authorization: `Bearer ${token}` }
      const definition = {
        nodes: workflow.nodes,
        edges: visibleEdges(workflow.nodes, workflow.edges),
        variables: {},
      }
      const response = workflowId
        ? await axios.post(`${API}/api/v1/workflows/${workflowId}/test`, { message: testMessage, definition }, { headers })
        : await axios.post(`${API}/api/v1/workflows/test`, { message: testMessage, definition }, { headers })
      setTestResult(response.data)
    } catch (error: any) {
      setNotice(error?.response?.data?.detail || 'The test run failed.')
    } finally {
      setTestBusy(false)
    }
  }

  const palette = (
    <div className="space-y-2">
      {nodeTypes.map((nodeType) => (
        <button
          key={nodeType.type}
          onClick={() => addNode(nodeType.type)}
          className={`w-full min-h-11 flex items-center p-3 rounded-lg border hover:shadow-sm ${nodeType.color}`}
        >
          <nodeType.icon className="h-5 w-5 mr-3 shrink-0" />
          <span className="font-medium">{nodeType.label}</span>
        </button>
      ))}
    </div>
  )

  const properties = selectedNode ? (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Label</label>
        <input
          type="text"
          value={selectedNode.data.label || ''}
          onChange={(event) => updateNodeData(selectedNode.id, { label: event.target.value })}
          className="w-full min-h-11 px-3 py-2 border rounded-lg text-gray-900 focus:ring-2 focus:ring-blue-500"
        />
      </div>
      {(selectedNode.type === 'message' || selectedNode.type === 'menu' || selectedNode.type === 'template') && (
        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Message</label>
            <textarea
              value={selectedNode.data.message || ''}
              onChange={(event) => updateNodeData(selectedNode.id, { message: event.target.value })}
              className="w-full px-3 py-2 border rounded-lg text-gray-900 focus:ring-2 focus:ring-blue-500"
              rows={4}
              placeholder="What should WhatsApp send?"
            />
          </div>
          {selectedNode.type === 'menu' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Menu Buttons (comma-separated)</label>
              <input
                type="text"
                value={(selectedNode.data.options || []).join(', ')}
                onChange={(event) =>
                  updateNodeData(selectedNode.id, {
                    options: event.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                    wait_for_reply: true,
                  })
                }
                placeholder="Add to Cart, Search Another, View Cart"
                className="w-full min-h-10 px-3 py-2 border rounded-lg text-sm text-gray-900"
              />
            </div>
          )}
          {selectedNode.type === 'template' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Template Name</label>
              <input
                type="text"
                value={selectedNode.data.template_name || ''}
                onChange={(event) => updateNodeData(selectedNode.id, { template_name: event.target.value })}
                placeholder="manish_traders_contact_card"
                className="w-full min-h-10 px-3 py-2 border rounded-lg text-sm text-gray-900"
              />
            </div>
          )}
        </div>
      )}
      {selectedNode.type === 'mcp_tool' && (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Client MCP Tool Name</label>
          <input
            type="text"
            value={selectedNode.data.tool_name || 'search_products'}
            onChange={(event) => updateNodeData(selectedNode.id, { tool_name: event.target.value })}
            placeholder="search_products"
            className="w-full min-h-10 px-3 py-2 border rounded-lg text-sm text-gray-900"
          />
        </div>
      )}
      {selectedNode.type === 'condition' && (
        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Condition Mode</label>
            <select
              value={selectedNode.data.condition_mode || 'auto'}
              onChange={(event) => updateNodeData(selectedNode.id, { condition_mode: event.target.value })}
              className="w-full min-h-10 px-3 py-2 border rounded-lg text-sm text-gray-900 focus:ring-2 focus:ring-blue-500"
            >
              <option value="auto">Hybrid (Keywords / Regex + AI)</option>
              <option value="ai_prompt">AI Prompt</option>
              <option value="keywords">Comma-separated Keywords</option>
              <option value="regex">Regex Pattern</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Condition</label>
            <textarea
              value={selectedNode.data.condition || ''}
              onChange={(event) => updateNodeData(selectedNode.id, { condition: event.target.value })}
              className="w-full px-3 py-2 border rounded-lg text-sm text-gray-900 focus:ring-2 focus:ring-blue-500"
              rows={3}
              placeholder={
                selectedNode.data.condition_mode === 'regex'
                  ? '(?i)\\bORD-\\d+\\b|refund|return'
                  : selectedNode.data.condition_mode === 'keywords'
                    ? 'order, tracking, delivery, ORD-'
                    : selectedNode.data.condition_mode === 'ai_prompt'
                      ? 'Customer is asking about product pricing or stock availability'
                      : 'Prompt, regex (/pattern/), or comma-separated keywords'
              }
            />
          </div>
        </div>
      )}
      {selectedNode.type === 'action' && (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Action</label>
          <select
            value={selectedNode.data.action || 'lookup_order'}
            onChange={(event) => updateNodeData(selectedNode.id, { action: event.target.value })}
            className="w-full min-h-11 px-3 py-2 border rounded-lg text-gray-900 focus:ring-2 focus:ring-blue-500"
          >
            <option value="lookup_order">Look up an order</option>
            <option value="save_lead">Save a lead</option>
            <option value="ai_reply">AI Agent reply</option>
            <option value="handoff">Hand off to a person</option>
            <option value="cart_add">Add item to cart</option>
            <option value="cart_view">View cart</option>
            <option value="cart_submit">Confirm &amp; submit cart</option>
            <option value="cart_clear">Clear cart</option>
            <option value="notify_master">Notify master WhatsApp</option>
          </select>
        </div>
      )}
      {selectedNode.type === 'api' && (
        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Select Customer API</label>
            <select
              value={selectedNode.data.api_id || ''}
              onChange={(event) => {
                const chosen = tenantApis.find((a) => a.id === event.target.value)
                updateNodeData(selectedNode.id, {
                  api_id: event.target.value,
                  api_url: chosen?.url || '',
                  label: chosen?.name || selectedNode.data.label,
                })
              }}
              className="w-full min-h-10 px-3 py-2 border rounded-lg text-sm text-gray-900 focus:ring-2 focus:ring-blue-500"
            >
              <option value="">-- Choose workspace API --</option>
              {tenantApis.map((api) => (
                <option key={api.id} value={api.id}>
                  {api.name} ({api.method})
                </option>
              ))}
            </select>
            {tenantApis.length === 0 && (
              <p className="mt-1 text-xs text-amber-700">No APIs registered for this customer workspace yet.</p>
            )}
          </div>
          <div className="rounded-lg border bg-gray-50 p-2.5 space-y-2">
            <p className="text-xs font-semibold text-gray-700">Add API to this workspace</p>
            <input
              type="text"
              value={newApiName}
              onChange={(e) => setNewApiName(e.target.value)}
              placeholder="API Name (e.g. Product Catalog)"
              className="w-full h-9 px-2.5 border rounded text-xs text-gray-900 bg-white"
            />
            <input
              type="url"
              value={newApiUrl}
              onChange={(e) => setNewApiUrl(e.target.value)}
              placeholder="https://api.example.com/products"
              className="w-full h-9 px-2.5 border rounded text-xs text-gray-900 bg-white"
            />
            <button
              type="button"
              disabled={addingApi || !newApiName.trim() || !newApiUrl.trim()}
              onClick={async () => {
                setAddingApi(true)
                try {
                  const res = await axios.post(
                    `${API}/api/v1/apis/`,
                    { name: newApiName, url: newApiUrl, method: 'GET' },
                    { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }
                  )
                  setTenantApis((prev) => [...prev, res.data])
                  updateNodeData(selectedNode.id, {
                    api_id: res.data.id,
                    api_url: res.data.url,
                    label: res.data.name,
                  })
                  setNewApiName('')
                  setNewApiUrl('')
                } finally {
                  setAddingApi(false)
                }
              }}
              className="w-full h-8 rounded bg-cyan-600 text-white text-xs font-semibold hover:bg-cyan-700 disabled:opacity-50"
            >
              {addingApi ? 'Adding…' : 'Save API to Workspace'}
            </button>
          </div>
        </div>
      )}
      {selectedNode.type === 'agent' && (
        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Agent Type</label>
            <select
              value={selectedNode.data.agent_type || 'general'}
              onChange={(event) => updateNodeData(selectedNode.id, { agent_type: event.target.value })}
              className="w-full min-h-10 px-3 py-2 border rounded-lg text-sm text-gray-900 focus:ring-2 focus:ring-blue-500"
            >
              <option value="general">General Assistant</option>
              <option value="product_search">Product Search & Stock</option>
              <option value="order_management">Order Management</option>
              <option value="customer_support">Customer Support</option>
              <option value="lead_qualification">Lead Qualification</option>
              <option value="api_summarizer">API Data Summarizer</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Agent instruction</label>
            <textarea
              value={selectedNode.data.message || ''}
              onChange={(event) => updateNodeData(selectedNode.id, { message: event.target.value })}
              className="w-full px-3 py-2 border rounded-lg text-gray-900 focus:ring-2 focus:ring-blue-500"
              rows={3}
              placeholder="Describe how this agent should respond..."
            />
          </div>
        </div>
      )}
      {/* Outgoing Connections / Branches */}
      <div className="pt-3 border-t border-gray-200 space-y-2.5">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
          {selectedNode.type === 'condition' ? 'Branches' : 'Next Step'}
        </p>
        {(() => {
          const allEdges = visibleEdges(workflow.nodes, workflow.edges)
          const outgoing = allEdges.filter((e) => e.source === selectedNode.id)
          const targets = workflow.nodes.filter((n) => n.id !== selectedNode.id)
          if (selectedNode.type === 'condition') {
            return (
              <>
                <div>
                  <label className="block text-xs font-medium text-emerald-700 mb-1">Yes branch →</label>
                  <select
                    value={outgoing[0]?.target || ''}
                    onChange={(e) => setOutgoingTarget(selectedNode.id, 0, e.target.value)}
                    className="w-full h-9 px-2.5 border rounded-lg text-xs text-gray-900 bg-white"
                  >
                    <option value="">-- End flow --</option>
                    {targets.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.data.label || t.type} ({t.type})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-red-700 mb-1">No branch →</label>
                  <select
                    value={outgoing[1]?.target || ''}
                    onChange={(e) => setOutgoingTarget(selectedNode.id, 1, e.target.value)}
                    className="w-full h-9 px-2.5 border rounded-lg text-xs text-gray-900 bg-white"
                  >
                    <option value="">-- End flow --</option>
                    {targets.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.data.label || t.type} ({t.type})
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )
          }
          return (
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Connects to →</label>
              <select
                value={outgoing[0]?.target || ''}
                onChange={(e) => setOutgoingTarget(selectedNode.id, 0, e.target.value)}
                className="w-full h-9 px-2.5 border rounded-lg text-xs text-gray-900 bg-white"
              >
                <option value="">-- End flow --</option>
                {targets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.data.label || t.type} ({t.type})
                  </option>
                ))}
              </select>
            </div>
          )
        })()}
      </div>

      <button
        onClick={() => deleteNode(selectedNode.id)}
        className="w-full min-h-11 inline-flex items-center justify-center px-4 py-2 border border-red-200 text-red-600 rounded-lg hover:bg-red-50"
      >
        <Trash2 className="h-4 w-4 mr-2" />
        Delete step
      </button>
    </div>
  ) : (
    <p className="text-sm text-gray-500 py-6 text-center">Select a step to edit it.</p>
  )

  if (loading) {
    return <p className="text-gray-600 py-12 text-center">Loading workflow…</p>
  }

  return (
    <div className="-m-4 sm:-m-6 flex flex-col min-h-[calc(100dvh-3.5rem)] sm:min-h-[calc(100dvh-4rem)] bg-gray-50">
      <header className="bg-white border-b px-3 sm:px-5 py-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2 min-w-0 flex-1">
          <button
            onClick={() => router.push('/dashboard/workflows')}
            className="p-2 rounded-lg hover:bg-gray-100 shrink-0"
            aria-label="Back to workflows"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <input
              type="text"
              value={workflow.name}
              onChange={(event) => setWorkflow({ ...workflow, name: event.target.value })}
              className="w-full text-lg sm:text-xl font-semibold text-gray-900 bg-transparent focus:outline-none focus:ring-2 focus:ring-blue-500 rounded px-1"
              aria-label="Workflow name"
            />
            <input
              type="text"
              value={workflow.description}
              onChange={(event) => setWorkflow({ ...workflow, description: event.target.value })}
              className="w-full text-sm text-gray-600 bg-transparent focus:outline-none focus:ring-2 focus:ring-blue-500 rounded px-1 placeholder:text-gray-400"
              placeholder="Add a short description"
              aria-label="Workflow description"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          <button
            type="button"
            onClick={() => { setShowAiPanel((v) => !v); setShowTestPanel(false) }}
            className={`inline-flex items-center justify-center min-h-10 px-3.5 rounded-lg border text-sm font-medium ${
              showAiPanel ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Sparkles className="h-4 w-4 mr-1.5" />
            AI Draft
          </button>
          <button
            type="button"
            onClick={() => { setShowTestPanel((v) => !v); setShowAiPanel(false) }}
            className={`inline-flex items-center justify-center min-h-10 px-3.5 rounded-lg border text-sm font-medium ${
              showTestPanel ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            Test Flow
          </button>
          <button
            onClick={saveWorkflow}
            disabled={saving}
            className="inline-flex items-center justify-center min-h-10 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:bg-gray-400"
          >
            <Save className="h-4 w-4 mr-2" />
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </header>

      {showAiPanel && (
        <section className="mx-3 sm:mx-5 mt-3 rounded-xl border bg-white p-3 sm:p-4 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
            <Sparkles className="h-4 w-4 text-blue-600" />
            Build with AI
          </div>
          <p className="mt-1 text-xs sm:text-sm text-gray-600">
            Describe the WhatsApp flow. The model uses triggers, messages, conditions, APIs, agents, and actions.
          </p>
          <div className="mt-2 flex flex-col sm:flex-row gap-2">
            <textarea
              value={aiPrompt}
              onChange={(event) => setAiPrompt(event.target.value)}
              rows={2}
              placeholder="When someone asks where their order is, look it up and reply with the status."
              className="flex-1 rounded-lg border px-3 py-2 text-sm text-gray-900 focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="button"
              onClick={buildWithAi}
              disabled={aiBusy || aiPrompt.trim().length < 8}
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-gray-900 px-4 text-sm font-medium text-white hover:bg-gray-800 disabled:bg-gray-300 shrink-0"
            >
              <Sparkles className="mr-2 h-4 w-4" />
              {aiBusy ? 'Drafting…' : 'Draft workflow'}
            </button>
          </div>
        </section>
      )}

      {showTestPanel && (
        <section className="mx-3 sm:mx-5 mt-3 rounded-xl border bg-white p-3 sm:p-4 shadow-sm">
          <div className="text-sm font-semibold text-gray-900">Test this workflow</div>
          <p className="mt-1 text-xs text-gray-600">
            Send a sample WhatsApp message. Highlighted green nodes in the graph show the exact path executed.
          </p>
          <div className="mt-2 flex flex-col sm:flex-row gap-2">
            <textarea
              value={testMessage}
              onChange={(event) => setTestMessage(event.target.value)}
              rows={2}
              className="flex-1 rounded-lg border px-3 py-2 text-sm text-gray-900 focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="button"
              onClick={runTest}
              disabled={testBusy || workflow.nodes.length === 0}
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-emerald-600 px-5 text-sm font-medium text-white hover:bg-emerald-700 disabled:bg-gray-300 shrink-0"
            >
              {testBusy ? 'Running…' : 'Run test'}
            </button>
          </div>
          {testResult && (
            <div className="mt-3 space-y-2">
              <p className={`rounded-lg px-3 py-2 text-sm text-gray-900 whitespace-pre-wrap ${testResult.blocked ? 'bg-amber-50' : 'bg-green-50'}`}>{testResult.reply || 'No reply.'}</p>
              <ol className="text-xs text-gray-600 space-y-1">
                {testResult.trace.map((step, idx) => (
                  <li key={`${step.id}-${idx}`}>
                    {idx + 1}. {step.type}: {step.label} — {step.output}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>
      )}

      {notice && (
        <div className="mx-3 sm:mx-5 mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {notice}
        </div>
      )}

      <div className="lg:hidden px-3 pt-3">
        <p className="text-xs font-medium uppercase tracking-wide text-gray-500 mb-2">Add a step</p>
        <div className="flex gap-2 overflow-x-auto pb-2">
          {nodeTypes.map((nodeType) => (
            <button
              key={nodeType.type}
              onClick={() => addNode(nodeType.type)}
              className={`shrink-0 min-h-11 inline-flex items-center px-3 rounded-full border ${nodeType.color}`}
            >
              <nodeType.icon className="h-4 w-4 mr-2" />
              {nodeType.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 flex min-h-0">
        <aside className="hidden lg:block w-60 xl:w-64 bg-white border-r p-4 overflow-y-auto">
          <h2 className="font-semibold text-gray-900 mb-3">Add a step</h2>
          {palette}
          <p className="mt-6 text-sm text-gray-500">{workflow.nodes.length} steps</p>
        </aside>

        <section className="flex-1 p-3 sm:p-5 overflow-auto pb-28 lg:pb-5">
          <div className={view === 'graph' ? '' : 'bg-white rounded-xl border p-4 sm:p-6 min-h-[50vh]'}>
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-base sm:text-lg font-semibold text-gray-900">
                {view === 'graph' ? 'Graph' : 'Steps'}
              </h2>
              <div className="inline-flex rounded-lg border bg-white p-1">
                <button
                  type="button"
                  onClick={() => setView('graph')}
                  className={`min-h-9 inline-flex items-center px-3 rounded-md text-sm font-medium ${
                    view === 'graph' ? 'bg-blue-600 text-white' : 'text-gray-700'
                  }`}
                >
                  <Network className="h-4 w-4 mr-1.5" />
                  Graph
                </button>
                <button
                  type="button"
                  onClick={() => setView('list')}
                  className={`min-h-9 inline-flex items-center px-3 rounded-md text-sm font-medium ${
                    view === 'list' ? 'bg-blue-600 text-white' : 'text-gray-700'
                  }`}
                >
                  <List className="h-4 w-4 mr-1.5" />
                  List
                </button>
              </div>
            </div>
            {workflow.nodes.length === 0 ? (
              <div className="bg-white rounded-xl border text-center py-12 px-2">
                <Plus className="h-12 w-12 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-600 text-sm sm:text-base">
                  Add a trigger, then a message, condition, or action.
                </p>
              </div>
            ) : view === 'graph' ? (
              <GraphView
                nodes={workflow.nodes}
                edges={workflow.edges}
                selectedId={selectedId}
                onSelect={setSelectedId}
                activeTraceIds={testResult?.trace?.map((step) => step.id) || []}
              />
            ) : (
              <ol className="space-y-3">
                {workflow.nodes.map((node, index) => {
                  const meta = nodeTypes.find((item) => item.type === node.type)
                  const active = selectedId === node.id
                  return (
                    <li key={node.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(node.id)}
                        className={`w-full text-left p-3 sm:p-4 border-2 rounded-xl transition ${
                          active ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-semibold shrink-0 ${meta?.color || 'bg-gray-100'}`}>
                            {index + 1}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block font-semibold text-gray-900 capitalize">{node.type}</span>
                            <span className="block text-sm text-gray-600 truncate">
                              {node.data.message || node.data.condition || node.data.label || 'Untitled step'}
                            </span>
                          </span>
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(event) => {
                              event.stopPropagation()
                              deleteNode(node.id)
                            }}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.stopPropagation()
                                deleteNode(node.id)
                              }
                            }}
                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                            aria-label="Delete step"
                          >
                            <Trash2 className="h-4 w-4" />
                          </span>
                        </div>
                      </button>
                      {index < workflow.nodes.length - 1 && (
                        <div className="ml-7 h-3 border-l-2 border-dashed border-gray-300" />
                      )}
                    </li>
                  )
                })}
              </ol>
            )}
          </div>
        </section>

        <aside className="hidden lg:block w-80 xl:w-84 bg-white border-l p-4 lg:sticky lg:top-0 lg:max-h-[calc(100dvh-8rem)] overflow-y-auto">
          <h2 className="font-semibold text-gray-900 mb-4">Properties</h2>
          {properties}
        </aside>
      </div>

      {selectedNode && (
        <div className="lg:hidden fixed inset-x-0 bottom-0 z-30 bg-white border-t rounded-t-2xl shadow-2xl max-h-[55vh] overflow-y-auto p-4 pb-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-gray-900 capitalize">{selectedNode.type}</h2>
            <button onClick={() => setSelectedId(null)} className="p-2 rounded-lg hover:bg-gray-100" aria-label="Close properties">
              <X className="h-5 w-5" />
            </button>
          </div>
          {properties}
        </div>
      )}
    </div>
  )
}

export default function WorkflowBuilderPage() {
  return (
    <Suspense fallback={<p className="text-gray-600 py-12 text-center">Loading builder…</p>}>
      <WorkflowBuilderContent />
    </Suspense>
  )
}
