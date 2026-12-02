'use client'

import { FormEvent, useEffect, useRef, useState } from 'react'
import axios from 'axios'
import {
  ArrowLeft, Bot, CheckCheck, FileText, MessageSquare, Paperclip, Phone, RefreshCw, Search, Send, Sparkles, Tag, Workflow, X,
} from 'lucide-react'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface ConversationRow {
  id: string
  contact: string
  phone: string
  status: string
  workflow: string
  blocked: boolean
  tags: string[]
  preview: string
  whatsapp_id: string
  search_text: string
  message_count: number
  started_at: string
}

interface Attachment {
  file_id: string
  filename: string
  content_type: string
  kind: string
}

interface ChatMessage {
  id: string
  direction: string
  content: string
  created_at: string
  attachment?: Attachment | null
  delivered?: boolean
}

interface WaTemplateComponent {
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
  components: WaTemplateComponent[]
}

function linkify(text: string) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g)
  return parts.map((part, index) =>
    part.startsWith('http') ? (
      <a key={index} href={part} target="_blank" rel="noopener noreferrer" className="underline break-all">
        {part}
      </a>
    ) : (
      <span key={index}>{part}</span>
    )
  )
}

function formatTime(iso?: string) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export default function ConversationsPage() {
  const [rows, setRows] = useState<ConversationRow[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [tags, setTags] = useState<string[]>([])
  const [tagDraft, setTagDraft] = useState('')
  const [activeContact, setActiveContact] = useState<{ contact: string; phone: string; workflow: string }>({
    contact: '',
    phone: '',
    workflow: '',
  })
  const [draft, setDraft] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [mode, setMode] = useState<'all' | 'name' | 'chat' | 'number'>('all')
  const [workflowFilter, setWorkflowFilter] = useState('all')
  const [activeTags, setActiveTags] = useState<string[]>([])
  const [agentBusy, setAgentBusy] = useState(false)
  const [apiUrl, setApiUrl] = useState('http://127.0.0.1:8000/api/v1/whatsapp/catalog/products')
  const [showTemplates, setShowTemplates] = useState(false)
  const [templates, setTemplates] = useState<WaTemplate[]>([])
  const [selectedTpl, setSelectedTpl] = useState<WaTemplate | null>(null)
  const [tplParams, setTplParams] = useState<string[]>([])
  const [tplSending, setTplSending] = useState(false)
  const bottomRef = useRef<HTMLDivElement | null>(null)

  const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` })
  const digits = (value: string) => value.replace(/\D/g, '')

  const matchesQuery = (row: ConversationRow) => {
    const needle = query.trim().toLowerCase()
    if (!needle) return true
    const name = row.contact.toLowerCase()
    const chat = (row.search_text || row.preview || '').toLowerCase()
    const number = digits(`${row.phone || ''} ${row.whatsapp_id || ''}`)
    const tagText = (row.tags || []).join(' ').toLowerCase()
    if (mode === 'name') return name.includes(needle)
    if (mode === 'chat') return chat.includes(needle)
    if (mode === 'number') {
      const wanted = digits(needle)
      return wanted !== '' && number.includes(wanted)
    }
    return name.includes(needle) || chat.includes(needle) || tagText.includes(needle) || (digits(needle) !== '' && number.includes(digits(needle)))
  }

  const tagPool = Array.from(new Set(rows.flatMap((row) => row.tags || []))).sort()
  const workflowPool = Array.from(new Set(rows.map((row) => row.workflow).filter(Boolean))).sort()
  const visible = rows.filter((row) => {
    if (workflowFilter !== 'all' && row.workflow !== workflowFilter) return false
    if (activeTags.length && !activeTags.every((tag) => (row.tags || []).includes(tag))) return false
    return matchesQuery(row)
  })
  const filtering = query.trim() !== '' || activeTags.length > 0 || mode !== 'all' || workflowFilter !== 'all'

  const loadList = async () => {
    const response = await axios.get(`${API}/api/v1/conversations/`, { headers: headers() })
    setRows(response.data)
    return response.data as ConversationRow[]
  }

  const openConversation = async (id: string) => {
    setSelectedId(id)
    setError('')
    setNotice('')
    const response = await axios.get(`${API}/api/v1/conversations/${id}`, { headers: headers() })
    setMessages(response.data.messages || [])
    setTags(response.data.tags || [])
    setActiveContact({
      contact: response.data.contact || 'WhatsApp contact',
      phone: response.data.phone || '',
      workflow: response.data.workflow || '',
    })
  }

  useEffect(() => {
    loadList()
      .then((list) => {
        if (list.length > 0 && window.innerWidth >= 1024) {
          openConversation(list[0].id).catch(() => {})
        }
      })
      .catch(() => setError('Could not load conversations.'))
      .finally(() => setLoading(false))
  }, [])

  // Auto-refresh active thread & list every 5s so live WhatsApp messages appear automatically
  useEffect(() => {
    const timer = setInterval(() => {
      loadList().catch(() => {})
      if (selectedId) {
        axios
          .get(`${API}/api/v1/conversations/${selectedId}`, { headers: headers() })
          .then((res) => setMessages(res.data.messages || []))
          .catch(() => {})
      }
    }, 5000)
    return () => clearInterval(timer)
  }, [selectedId])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  const saveTags = async (next: string[]) => {
    if (!selectedId) return
    const response = await axios.patch(`${API}/api/v1/conversations/${selectedId}/tags`, { tags: next }, { headers: headers() })
    setTags(response.data.tags)
    setRows((current) => current.map((row) => (row.id === selectedId ? { ...row, tags: response.data.tags } : row)))
  }

  const addTag = async (event: FormEvent) => {
    event.preventDefault()
    const next = tagDraft.trim()
    if (!next) return
    setTagDraft('')
    await saveTags([...tags, next])
  }

  const openAttachment = async (attachment: Attachment) => {
    const response = await axios.get(`${API}/api/v1/conversations/attachments/${attachment.file_id}`, {
      headers: headers(),
      responseType: 'blob',
    })
    const url = URL.createObjectURL(response.data)
    window.open(url, '_blank', 'noopener')
  }

  const send = async (event?: FormEvent) => {
    if (event) event.preventDefault()
    if (!selectedId || (!draft.trim() && !file)) return
    setSending(true)
    setError('')
    setNotice('')
    try {
      const body = new FormData()
      body.append('content', draft)
      if (file) body.append('file', file)
      const response = await axios.post(`${API}/api/v1/conversations/${selectedId}/messages`, body, { headers: headers() })
      setMessages((current) => [...current, response.data])
      setDraft('')
      setFile(null)
      if (response.data.delivery_error) {
        setNotice(`Saved in inbox, but WhatsApp delivery failed: ${response.data.delivery_error}`)
      } else if (response.data.delivered) {
        setNotice('Sent to WhatsApp.')
      }
      await loadList()
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'The message was not sent.')
    } finally {
      setSending(false)
    }
  }

  const askAgent = async () => {
    if (!selectedId) return
    setAgentBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await axios.post(
        `${API}/api/v1/conversations/${selectedId}/agent-suggest`,
        { prompt: draft, api_url: apiUrl },
        { headers: headers() }
      )
      setDraft(response.data.suggestion || '')
      setNotice('Agent fetched API data and drafted a reply below.')
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Agent assist failed.')
    } finally {
      setAgentBusy(false)
    }
  }

  const toggleTemplates = async () => {
    const next = !showTemplates
    setShowTemplates(next)
    if (next && templates.length === 0) {
      try {
        const res = await axios.get(`${API}/api/v1/whatsapp/templates`, { headers: headers() })
        const list = (res.data.templates || []) as WaTemplate[]
        setTemplates(list)
        if (list.length > 0) {
          selectTemplate(list[0])
        }
      } catch {
        setError('Could not load WhatsApp templates.')
      }
    }
  }

  const selectTemplate = (tpl: WaTemplate) => {
    setSelectedTpl(tpl)
    const bodyText = tpl.components.find((c) => c.type === 'BODY')?.text || ''
    const matches = bodyText.match(/\{\{\d+\}\}/g) || []
    setTplParams(matches.map((_, idx) => `Value ${idx + 1}`))
  }

  const renderTemplateBody = (tpl: WaTemplate | null, params: string[]) => {
    if (!tpl) return ''
    let body = tpl.components.find((c) => c.type === 'BODY')?.text || ''
    params.forEach((val, idx) => {
      body = body.replaceAll(`{{${idx + 1}}}`, val || `{{${idx + 1}}}`)
    })
    return body
  }

  const sendTemplate = async () => {
    if (!selectedId || !selectedTpl) return
    setTplSending(true)
    setError('')
    setNotice('')
    try {
      const previewText = renderTemplateBody(selectedTpl, tplParams)
      const res = await axios.post(
        `${API}/api/v1/whatsapp/templates/send`,
        {
          conversation_id: selectedId,
          template_name: selectedTpl.name,
          language_code: selectedTpl.language || 'en_US',
          body_params: tplParams,
          preview_text: previewText,
        },
        { headers: headers() }
      )
      if (res.data.message) {
        setMessages((current) => [...current, res.data.message])
      }
      if (res.data.delivery_error) {
        setNotice(`Template saved in inbox, but Meta delivery failed: ${res.data.delivery_error}`)
      } else if (res.data.delivered) {
        setNotice(`Template "${selectedTpl.name}" sent to WhatsApp.`)
      }
      setShowTemplates(false)
      await loadList()
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Template send failed.')
    } finally {
      setTplSending(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Conversations</h1>
          <p className="text-slate-600 mt-1 text-sm">
            Live WhatsApp inbox — incoming messages and replies update automatically every 5 seconds.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            loadList().catch(() => {})
            if (selectedId) openConversation(selectedId).catch(() => {})
          }}
          className="inline-flex items-center justify-center min-h-10 px-3.5 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 self-start sm:self-auto"
        >
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh
        </button>
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {notice && <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{notice}</div>}

      {loading ? (
        <p className="text-slate-600">Loading conversations…</p>
      ) : rows.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-8 text-center">
          <MessageSquare className="h-12 w-12 text-slate-300 mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-slate-900">No conversations yet</h2>
          <p className="text-slate-600 mt-1 text-sm">Send a WhatsApp message or run a workflow test and the thread will show up here.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-4 h-[74vh]">
          {/* Left Thread List */}
          <div className={`flex flex-col gap-3 min-h-0 ${selectedId ? 'hidden lg:flex' : 'flex'}`}>
            <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-3 space-y-2.5 shrink-0">
              <div className="relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-3.5" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={mode === 'number' ? 'Search mobile number' : mode === 'chat' ? 'Search inside chats' : mode === 'name' ? 'Search contact name' : 'Search name, chat, number, or tag'}
                  className="w-full min-h-10 rounded-lg border border-slate-300 pl-9 pr-9 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {query && (
                  <button type="button" onClick={() => setQuery('')} className="absolute right-2.5 top-2.5 text-slate-500" aria-label="Clear search">
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <div className="flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                {(['all', 'name', 'chat', 'number'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setMode(item)}
                    className={`min-h-8 flex-1 px-2 rounded-md text-xs font-medium ${mode === item ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
                  >
                    {item === 'all' ? 'All' : item === 'chat' ? 'Chat' : item === 'name' ? 'Name' : 'Number'}
                  </button>
                ))}
              </div>
              {workflowPool.length > 0 && (
                <select
                  value={workflowFilter}
                  onChange={(e) => setWorkflowFilter(e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800"
                  aria-label="Filter by workflow"
                >
                  <option value="all">All Workflows ({rows.length})</option>
                  {workflowPool.map((wf) => (
                    <option key={wf} value={wf}>
                      {wf} ({rows.filter((r) => r.workflow === wf).length})
                    </option>
                  ))}
                </select>
              )}
              {tagPool.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {tagPool.map((tag) => {
                    const on = activeTags.includes(tag)
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setActiveTags((current) => on ? current.filter((item) => item !== tag) : [...current, tag])}
                        className={`rounded-full px-2.5 py-0.5 text-xs border ${on ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-700 border-slate-300'}`}
                      >
                        {tag}
                      </button>
                    )
                  })}
                </div>
              )}
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>{visible.length} of {rows.length} threads</span>
                {filtering && (
                  <button type="button" onClick={() => { setQuery(''); setMode('all'); setWorkflowFilter('all'); setActiveTags([]) }} className="font-medium text-slate-900">
                    Clear
                  </button>
                )}
              </div>
            </section>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-y-auto flex-1 divide-y divide-slate-100">
              {visible.length === 0 && (
                <p className="p-4 text-sm text-slate-600">No conversations match these filters.</p>
              )}
              {visible.map((row) => (
                <button
                  key={row.id}
                  onClick={() => openConversation(row.id)}
                  className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition ${selectedId === row.id ? 'bg-blue-50/80 border-l-4 border-l-blue-600' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-sm text-slate-900 truncate">{row.contact}</p>
                    <span className={`shrink-0 text-[11px] font-medium px-2 py-0.5 rounded-full ${row.blocked ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
                      {row.blocked ? 'Steered' : row.status}
                    </span>
                  </div>
                  {row.workflow && (
                    <p className="text-[11px] text-blue-700 font-medium truncate mt-0.5">{row.workflow}</p>
                  )}
                  <p className="text-xs text-slate-600 line-clamp-2 mt-1">{row.preview || 'No messages'}</p>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                    <span>{row.message_count} msg{row.message_count === 1 ? '' : 's'}</span>
                    <span>{formatTime(row.started_at)}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Right Chat Pane */}
          <div className={`bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col min-h-0 ${selectedId ? 'flex' : 'hidden lg:flex'}`}>
            <div className="border-b border-slate-200 px-4 py-3 shrink-0">
              <button onClick={() => setSelectedId('')} className="lg:hidden mb-2 inline-flex items-center text-sm text-slate-700">
                <ArrowLeft className="h-4 w-4 mr-1" />
                All conversations
              </button>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-semibold text-slate-900 text-base">
                    {activeContact.contact || 'Select a conversation'}
                  </h2>
                  {selectedId && (
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-0.5">
                      {activeContact.phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3 w-3" />
                          {activeContact.phone}
                        </span>
                      )}
                      {activeContact.workflow && (
                        <span className="inline-flex items-center gap-1 text-blue-700 font-medium">
                          <Workflow className="h-3 w-3" />
                          {activeContact.workflow}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                {selectedId && (
                  <form onSubmit={addTag} className="flex items-center gap-1.5">
                    <Tag className="h-3.5 w-3.5 text-slate-400" />
                    <input
                      value={tagDraft}
                      onChange={(event) => setTagDraft(event.target.value)}
                      placeholder="Add tag…"
                      className="h-8 w-32 rounded-lg border border-slate-300 px-2.5 text-xs text-slate-900"
                    />
                  </form>
                )}
              </div>
              {tags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {tags.map((tag) => (
                    <button key={tag} onClick={() => saveTags(tags.filter((item) => item !== tag))} className="inline-flex items-center rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-xs text-blue-800">
                      {tag}
                      <X className="h-3 w-3 ml-1" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Messages */}
            <div className="flex-1 space-y-3 overflow-y-auto p-4 bg-slate-50/70">
              {messages.map((message) => {
                const outbound = message.direction === 'outbound'
                return (
                  <div key={message.id} className={`flex ${outbound ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm whitespace-pre-wrap ${
                      outbound
                        ? 'bg-blue-600 text-white rounded-br-sm'
                        : 'bg-white border border-slate-200 text-slate-900 rounded-bl-sm'
                    }`}>
                      {message.content ? <p>{linkify(message.content)}</p> : null}
                      {message.attachment && (
                        <button type="button" onClick={() => openAttachment(message.attachment as Attachment)} className="mt-2 block text-left underline text-xs">
                          Open {message.attachment.kind === 'image' ? 'image' : 'file'} · {message.attachment.filename}
                        </button>
                      )}
                      <div className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${outbound ? 'text-blue-100' : 'text-slate-400'}`}>
                        <span>{formatTime(message.created_at)}</span>
                        {outbound && <CheckCheck className="h-3 w-3" />}
                      </div>
                    </div>
                  </div>
                )
              })}
              <div ref={bottomRef} />
            </div>

            {selectedId && (
              <div className="border-t border-slate-200 p-3 bg-white space-y-2.5 shrink-0">
                {/* Agent + Meta Template Toolbar */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={askAgent}
                    disabled={agentBusy}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
                  >
                    <Bot className="h-3.5 w-3.5" />
                    {agentBusy ? 'Querying API…' : 'Ask AI + API Agent'}
                  </button>
                  <button
                    type="button"
                    onClick={toggleTemplates}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      showTemplates
                        ? 'border-emerald-400 bg-emerald-100 text-emerald-900'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Meta Templates & Preview
                  </button>
                  <input
                    type="url"
                    value={apiUrl}
                    onChange={(e) => setApiUrl(e.target.value)}
                    placeholder="Product / Inventory API URL"
                    className="flex-1 min-w-[200px] h-8 rounded-lg border border-slate-200 px-2.5 text-xs text-slate-700"
                    title="External API URL used by Ask AI + API Agent"
                  />
                </div>

                {/* Meta Template Picker & Live WhatsApp Preview */}
                {showTemplates && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-800 flex items-center gap-1">
                          <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                          Select Meta Template
                        </span>
                        <select
                          value={selectedTpl?.name || ''}
                          onChange={(e) => {
                            const found = templates.find((t) => t.name === e.target.value)
                            if (found) selectTemplate(found)
                          }}
                          className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900"
                        >
                          {templates.map((t) => (
                            <option key={t.name} value={t.name}>
                              {t.name} ({t.category || 'TEMPLATE'})
                            </option>
                          ))}
                        </select>
                      </div>
                      {tplParams.length > 0 && (
                        <div className="space-y-1.5">
                          {tplParams.map((val, idx) => (
                            <input
                              key={idx}
                              type="text"
                              value={val}
                              onChange={(e) => {
                                const next = [...tplParams]
                                next[idx] = e.target.value
                                setTplParams(next)
                              }}
                              placeholder={`Variable {{${idx + 1}}}`}
                              className="w-full h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                            />
                          ))}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={sendTemplate}
                        disabled={tplSending || !selectedTpl}
                        className="w-full h-9 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {tplSending ? 'Sending template…' : 'Send Template to WhatsApp'}
                      </button>
                    </div>

                    {/* Live WhatsApp Bubble Preview */}
                    <div className="rounded-lg border border-emerald-200 bg-[#efeae2] p-3 flex flex-col justify-between">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                        WhatsApp Live Preview
                      </div>
                      {selectedTpl && (
                        <div className="rounded-xl bg-white p-2.5 shadow-sm text-xs text-slate-900 space-y-1">
                          {selectedTpl.components.find((c) => c.type === 'HEADER')?.text && (
                            <p className="font-bold text-slate-900">
                              {selectedTpl.components.find((c) => c.type === 'HEADER')?.text}
                            </p>
                          )}
                          <p className="whitespace-pre-wrap">{renderTemplateBody(selectedTpl, tplParams)}</p>
                          {selectedTpl.components.find((c) => c.type === 'FOOTER')?.text && (
                            <p className="text-[11px] text-slate-400">
                              {selectedTpl.components.find((c) => c.type === 'FOOTER')?.text}
                            </p>
                          )}
                          {selectedTpl.components.find((c) => c.type === 'BUTTONS')?.buttons && (
                            <div className="pt-1.5 border-t border-slate-100 flex flex-wrap gap-1.5">
                              {selectedTpl.components.find((c) => c.type === 'BUTTONS')?.buttons?.map((b, i) => (
                                <span key={i} className="flex-1 text-center py-1 rounded bg-slate-50 border border-slate-200 text-blue-600 font-medium text-[11px]">
                                  {b.text}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <form onSubmit={send} className="space-y-2">
                  {file && <p className="text-xs text-slate-600">Attached: {file.name}</p>}
                  <div className="flex items-end gap-2">
                    <label className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer">
                      <Paperclip className="h-4 w-4" />
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif,.pdf,.txt,.csv,.doc,.docx,.xls,.xlsx"
                        className="hidden"
                        onChange={(event) => setFile(event.target.files?.[0] || null)}
                      />
                    </label>
                    <textarea
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && !event.shiftKey) {
                          event.preventDefault()
                          send()
                        }
                      }}
                      rows={2}
                      placeholder="Write a WhatsApp reply… (Enter to send)"
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button type="submit" disabled={sending} className="min-h-11 px-4 rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:bg-slate-300">
                      <Send className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
