'use client'

import { FormEvent, useEffect, useRef, useState } from 'react'
import axios from 'axios'
import {
  AlertCircle, ArrowLeft, Bell, BellOff, Bot, Check, CheckCheck, Clock, Download, FileText, Image as ImageIcon, MessageSquare,
  Paperclip, Phone, Plus, RefreshCw, Search, Send, Sparkles, Tag, Workflow, X,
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
  last_message_direction?: string
  last_message_status?: string
  last_message_error?: string
  whatsapp_id: string
  search_text: string
  message_count: number
  unread_count?: number
  last_message_at?: string
  started_at: string
}

interface Attachment {
  file_id?: string
  filename: string
  content_type: string
  kind: string
  size?: number
}

interface ChatButton {
  label: string
  type?: string
  url: string
}

interface ChatMessage {
  id: string
  direction: string
  content: string
  created_at: string
  sent_at?: string
  attachment?: Attachment | null
  has_image?: boolean
  image_bytes?: number
  buttons?: ChatButton[]
  status?: string
  delivery_error?: string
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
      <a key={index} href={part} target="_blank" rel="noopener noreferrer" className="underline text-[#027eb5] break-all">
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

function avatarColor(seed: string) {
  const colors = ['bg-emerald-600', 'bg-teal-600', 'bg-cyan-600', 'bg-sky-600', 'bg-indigo-600', 'bg-violet-600']
  let hash = 0
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0
  return colors[Math.abs(hash) % colors.length]
}

function initials(name: string) {
  const clean = (name || 'WA').replace(/[^a-zA-Z0-9 ]/g, '').trim()
  if (!clean) return 'WA'
  const parts = clean.split(/\s+/)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return clean.slice(-2).toUpperCase()
}

function playNotificationTone() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(880, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(1174, ctx.currentTime + 0.09)
    gain.gain.setValueAtTime(0.06, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.19)
  } catch {
    // Ignore audio context restrictions
  }
}

function AuthAttachmentPreview({
  attachment,
  onOpen,
}: {
  attachment: Attachment
  onOpen: (att: Attachment) => void
}) {
  const [blobUrl, setBlobUrl] = useState<string>('')
  const [loadFailed, setLoadFailed] = useState(false)
  const isImage = attachment.kind === 'image' || attachment.content_type?.startsWith('image/')
  const isPdf = attachment.content_type === 'application/pdf' || attachment.filename.toLowerCase().endsWith('.pdf')

  useEffect(() => {
    let active = true
    let created = ''
    setLoadFailed(false)
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : ''
    axios
      .get(`${API}/api/v1/conversations/attachments/${attachment.file_id}`, {
        headers: { Authorization: `Bearer ${token}` },
        responseType: 'blob',
      })
      .then((res) => {
        if (!active) return
        created = URL.createObjectURL(res.data)
        setBlobUrl(created)
      })
      .catch(() => {
        if (active) setLoadFailed(true)
      })
    return () => {
      active = false
      if (created) URL.revokeObjectURL(created)
    }
  }, [attachment.file_id])

  if (isImage) {
    return (
      <div className="mb-1.5 overflow-hidden rounded-lg border border-black/10 bg-black/5">
        {blobUrl ? (
          <button type="button" onClick={() => onOpen(attachment)} className="block w-full text-left group relative">
            <img
              src={blobUrl}
              alt={attachment.filename}
              className="max-h-64 w-full max-w-[280px] object-cover rounded-lg transition group-hover:brightness-95"
            />
          </button>
        ) : loadFailed ? (
          <div className="h-24 w-56 flex items-center justify-center gap-2 text-xs text-slate-500 px-3 text-center">
            <ImageIcon className="h-4 w-4 text-slate-400 shrink-0" />
            <span>{attachment.filename || 'Image unavailable'}</span>
          </div>
        ) : (
          <div className="h-36 w-56 flex items-center justify-center gap-2 text-xs text-slate-500">
            <ImageIcon className="h-4 w-4 animate-pulse" />
            Loading image…
          </div>
        )}
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={() => onOpen(attachment)}
      className="mb-1.5 w-full min-w-[220px] max-w-[280px] flex items-center gap-2.5 rounded-lg bg-black/5 hover:bg-black/10 border border-black/10 px-2.5 py-2 text-left transition"
    >
      <div className={`h-9 w-9 rounded-md flex items-center justify-center text-[10px] font-bold text-white shrink-0 ${isPdf ? 'bg-rose-600' : 'bg-slate-600'}`}>
        {isPdf ? 'PDF' : 'DOC'}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-[#111b21] truncate">{attachment.filename}</p>
        <p className="text-[10px] text-[#667781]">{isPdf ? 'PDF Document' : attachment.content_type || 'File'}</p>
      </div>
      <Download className="h-4 w-4 text-[#54656f] shrink-0" />
    </button>
  )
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
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [toast, setToast] = useState<{ id: string; contact: string; preview: string } | null>(null)

  const [query, setQuery] = useState('')
  const [mode, setMode] = useState<'all' | 'name' | 'chat' | 'number'>('all')
  const [readFilter, setReadFilter] = useState<'all' | 'unread' | 'read'>('all')
  const [workflowFilter, setWorkflowFilter] = useState('all')
  const [activeTags, setActiveTags] = useState<string[]>([])

  const [unreadMap, setUnreadMap] = useState<Record<string, number>>({})
  const [notificationsOn, setNotificationsOn] = useState(true)
  const knownCountsRef = useRef<Record<string, number>>({})

  const [showAiPopover, setShowAiPopover] = useState(false)
  const [agentBusy, setAgentBusy] = useState(false)
  const [apiUrl, setApiUrl] = useState('http://127.0.0.1:8000/api/v1/whatsapp/catalog/products')
  const [showTemplates, setShowTemplates] = useState(false)
  const [templates, setTemplates] = useState<WaTemplate[]>([])
  const [selectedTpl, setSelectedTpl] = useState<WaTemplate | null>(null)
  const [tplParams, setTplParams] = useState<string[]>([])
  const [tplSending, setTplSending] = useState(false)
  const [showNewChat, setShowNewChat] = useState(false)
  const [newTo, setNewTo] = useState('')
  const [newName, setNewName] = useState('')
  const [newMsg, setNewMsg] = useState('')
  const [newBusy, setNewBusy] = useState(false)
  const [liveChats, setLiveChats] = useState<{ chat_id: string; name: string; phone: string; is_group: boolean }[]>([])
  const [liveLoading, setLiveLoading] = useState(false)
  const bottomRef = useRef<HTMLDivElement | null>(null)

  const openNewChatModal = () => {
    setShowNewChat(true)
    setLiveLoading(true)
    axios
      .get(`${API}/api/v1/whatsapp/openwa/chats`, { headers: headers() })
      .then((res) => setLiveChats(res.data?.chats || []))
      .catch(() => {})
      .finally(() => setLiveLoading(false))
  }

  const sendNewOpenwaChat = async (e: FormEvent) => {
    e.preventDefault()
    if (!newTo.trim() || !newMsg.trim()) return
    setNewBusy(true)
    setError('')
    try {
      const res = await axios.post(
        `${API}/api/v1/whatsapp/openwa/send`,
        { to: newTo.trim(), contact_name: newName.trim(), message: newMsg.trim() },
        { headers: headers() },
      )
      setShowNewChat(false)
      setNewTo('')
      setNewName('')
      setNewMsg('')
      setNotice('Message queued for OpenWA delivery.')
      await loadList(res.data?.conversation_id)
      if (res.data?.conversation_id) {
        await openConversation(res.data.conversation_id)
      }
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not send message.')
    } finally {
      setNewBusy(false)
    }
  }

  const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` })
  const digits = (value: string) => value.replace(/\D/g, '')

  const toggleNotifications = async () => {
    const next = !notificationsOn
    setNotificationsOn(next)
    if (next && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission().catch(() => {})
    }
  }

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

  const getUnread = (row: ConversationRow) => Math.max(unreadMap[row.id] ?? 0, row.unread_count ?? 0)
  const sortedRows = [...rows].sort((a, b) =>
    (b.last_message_at || b.started_at || '').localeCompare(a.last_message_at || a.started_at || '')
  )
  const unreadChatCount = sortedRows.filter((r) => getUnread(r) > 0).length
  const readChatCount = sortedRows.length - unreadChatCount

  const tagPool = Array.from(new Set(rows.flatMap((row) => row.tags || []))).sort()
  const workflowPool = Array.from(new Set(rows.map((row) => row.workflow).filter(Boolean))).sort()
  const visible = sortedRows.filter((row) => {
    const unread = getUnread(row)
    if (readFilter === 'unread' && unread === 0) return false
    if (readFilter === 'read' && unread > 0) return false
    if (workflowFilter !== 'all' && row.workflow !== workflowFilter) return false
    if (activeTags.length && !activeTags.every((tag) => (row.tags || []).includes(tag))) return false
    return matchesQuery(row)
  })
  const filtering = query.trim() !== '' || activeTags.length > 0 || mode !== 'all' || readFilter !== 'all' || workflowFilter !== 'all'
  const totalUnread = sortedRows.reduce((sum, r) => sum + getUnread(r), 0)

  const notifyNewMessages = (incomingList: ConversationRow[], currentSelected: string) => {
    const prevCounts = knownCountsRef.current
    const initialLoad = Object.keys(prevCounts).length === 0
    const nextCounts: Record<string, number> = {}
    const addedUnread: Record<string, number> = {}

    for (const row of incomingList) {
      nextCounts[row.id] = row.message_count
      if (!initialLoad) {
        const diff = row.message_count - (prevCounts[row.id] ?? 0)
        if (diff > 0 && row.id !== currentSelected) {
          addedUnread[row.id] = diff
          if (notificationsOn) {
            playNotificationTone()
            setToast({ id: row.id, contact: row.contact, preview: row.preview })
            if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
              new Notification(`WhatsApp: ${row.contact}`, { body: row.preview || 'New message received' })
            }
          }
        }
      }
    }
    knownCountsRef.current = nextCounts
    if (Object.keys(addedUnread).length > 0) {
      setUnreadMap((prev) => {
        const updated = { ...prev }
        for (const [id, delta] of Object.entries(addedUnread)) {
          updated[id] = (updated[id] || 0) + delta
        }
        return updated
      })
    }
  }

  const loadList = async (currentSelected = selectedId) => {
    setSyncing(true)
    try {
      const response = await axios.get(`${API}/api/v1/conversations/`, { headers: headers() })
      const list = response.data as ConversationRow[]
      setRows(list)
      notifyNewMessages(list, currentSelected)
      return list
    } finally {
      setSyncing(false)
    }
  }

  const openConversation = async (id: string) => {
    setSelectedId(id)
    setError('')
    setNotice('')
    setUnreadMap((prev) => {
      if (!prev[id]) return prev
      const copy = { ...prev }
      delete copy[id]
      return copy
    })
    setRows((current) => current.map((r) => (r.id === id ? { ...r, unread_count: 0 } : r)))
    axios.post(`${API}/api/v1/conversations/${id}/read`, {}, { headers: headers() }).catch(() => {})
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
    loadList('')
      .then((list) => {
        if (list.length > 0 && window.innerWidth >= 1024) {
          openConversation(list[0].id).catch(() => {})
        }
      })
      .catch(() => setError('Could not load conversations.'))
      .finally(() => setLoading(false))
  }, [])

  // Background live sync every 3s
  useEffect(() => {
    const timer = setInterval(() => {
      loadList(selectedId).catch(() => {})
      if (selectedId) {
        axios
          .get(`${API}/api/v1/conversations/${selectedId}`, { headers: headers() })
          .then((res) => setMessages(res.data.messages || []))
          .catch(() => {})
      }
    }, 3000)
    return () => clearInterval(timer)
  }, [selectedId, notificationsOn])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, selectedId])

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
      }
      await loadList(selectedId)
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
        if (list.length > 0) selectTemplate(list[0])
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
      const body = new FormData()
      body.append('content', previewText)
      const res = await axios.post(
        `${API}/api/v1/conversations/${selectedId}/messages`,
        body,
        { headers: headers() },
      )
      if (res.data.message) {
        setMessages((current) => [...current, res.data.message])
      }
      if (res.data.delivery_error) {
        setNotice(`Message saved in inbox, but OpenWA delivery failed: ${res.data.delivery_error}`)
      }
      setShowTemplates(false)
      await loadList(selectedId)
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Template send failed.')
    } finally {
      setTplSending(false)
    }
  }

  return (
    <div className="-m-4 sm:-m-6 flex flex-col h-[calc(100dvh-3.5rem)] sm:h-[calc(100dvh-4rem)] bg-[#eae6df]">
      {/* Live Notification Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border border-emerald-200 bg-white p-3.5 shadow-xl flex items-start gap-3">
          <div className="h-9 w-9 rounded-full bg-[#25d366] text-white flex items-center justify-center font-bold text-xs shrink-0">
            {initials(toast.contact)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-slate-900 truncate">New WhatsApp from {toast.contact}</p>
            <p className="text-xs text-slate-600 line-clamp-2 mt-0.5">{toast.preview}</p>
            <button
              type="button"
              onClick={() => { openConversation(toast.id); setToast(null) }}
              className="mt-1.5 text-xs font-semibold text-[#00a884] hover:underline"
            >
              Open chat →
            </button>
          </div>
          <button type="button" onClick={() => setToast(null)} className="text-slate-400 hover:text-slate-600">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {(error || notice) && (
        <div className="px-4 py-2 bg-white border-b flex items-center justify-between text-xs">
          <span className={error ? 'text-red-700 font-medium' : 'text-amber-800 font-medium'}>{error || notice}</span>
          <button onClick={() => { setError(''); setNotice('') }} className="text-slate-400 hover:text-slate-600">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {showNewChat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={sendNewOpenwaChat} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">New WhatsApp Chat</h3>
              <button type="button" onClick={() => setShowNewChat(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            {liveLoading ? (
              <p className="text-xs text-slate-500">Syncing live WhatsApp contacts &amp; groups…</p>
            ) : liveChats.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
                  Quick pick from linked WhatsApp
                </p>
                <div className="max-h-28 overflow-y-auto flex flex-wrap gap-1.5">
                  {liveChats.slice(0, 12).map((c) => (
                    <button
                      key={c.chat_id}
                      type="button"
                      onClick={() => { setNewTo(c.chat_id); setNewName(c.name) }}
                      className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 hover:border-[#00a884] hover:bg-emerald-50"
                    >
                      {c.is_group ? '👥 ' : ''}{c.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-3">
              <input
                type="text"
                required
                value={newTo}
                onChange={(e) => setNewTo(e.target.value)}
                placeholder="Phone number (e.g. 919009747829) or group JID"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#00a884]"
              />
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Contact name (optional)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#00a884]"
              />
              <textarea
                required
                rows={3}
                value={newMsg}
                onChange={(e) => setNewMsg(e.target.value)}
                placeholder="Type your WhatsApp message…"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#00a884]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewChat(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={newBusy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#00a884] px-4 py-2 text-xs font-semibold text-white hover:bg-[#008f6f] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {newBusy ? 'Queueing…' : 'Send via OpenWA'}
              </button>
            </div>
          </form>
        </div>
      )}

      {loading ? (
        <div className="flex-1 flex items-center justify-center text-slate-600">Loading WhatsApp inbox…</div>
      ) : rows.length === 0 ? (
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="bg-white rounded-2xl border shadow-sm p-8 text-center max-w-md space-y-4">
            <MessageSquare className="h-12 w-12 text-[#00a884] mx-auto" />
            <div>
              <h2 className="text-lg font-semibold text-slate-900">No WhatsApp chats yet</h2>
              <p className="text-slate-600 mt-1 text-sm">Start a new chat or sync contacts from your linked WhatsApp phone.</p>
            </div>
            <button
              type="button"
              onClick={openNewChatModal}
              className="inline-flex items-center gap-2 rounded-xl bg-[#00a884] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#008f6f]"
            >
              <Plus className="h-4 w-4" />
              New WhatsApp Chat
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-[360px_1fr] min-h-0 overflow-hidden bg-white shadow-sm">
          {/* LEFT: WhatsApp Web Sidebar */}
          <div className={`flex flex-col min-h-0 border-r border-[#d1d7db] bg-white ${selectedId ? 'hidden lg:flex' : 'flex'}`}>
            {/* WhatsApp Web Left Header */}
            <div className="h-14 px-4 bg-[#f0f2f5] border-b border-[#d1d7db] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-full bg-[#00a884] text-white flex items-center justify-center font-bold text-sm">
                  WA
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-sm text-slate-900">Chats</span>
                    {totalUnread > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#25d366] text-white text-[10px] font-bold">
                        {totalUnread}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 text-[10px] text-slate-500">
                    <span className={`h-1.5 w-1.5 rounded-full ${syncing ? 'bg-amber-500 animate-pulse' : 'bg-[#25d366]'}`} />
                    {syncing ? 'Syncing…' : 'Live sync · 3s'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={openNewChatModal}
                  title="New WhatsApp chat"
                  className="p-2 rounded-full hover:bg-slate-200/70 text-[#00a884]"
                >
                  <Plus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={toggleNotifications}
                  title={notificationsOn ? 'Notifications enabled' : 'Notifications muted'}
                  className={`p-2 rounded-full hover:bg-slate-200/70 ${notificationsOn ? 'text-[#00a884]' : 'text-slate-400'}`}
                >
                  {notificationsOn ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => loadList(selectedId).catch(() => {})}
                  title="Refresh now"
                  className="p-2 rounded-full hover:bg-slate-200/70 text-slate-600"
                >
                  <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* Search & Filters */}
            <div className="p-2.5 border-b border-[#e9edef] space-y-2 shrink-0 bg-white">
              <div className="relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search or start new chat"
                  className="w-full h-9 rounded-lg bg-[#f0f2f5] pl-9 pr-8 text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-1 focus:ring-[#00a884]"
                />
                {query && (
                  <button type="button" onClick={() => setQuery('')} className="absolute right-2.5 top-2.5 text-slate-500">
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {([
                  { key: 'all', label: `All (${sortedRows.length})` },
                  { key: 'unread', label: `Unread (${unreadChatCount})` },
                  { key: 'read', label: `Read (${readChatCount})` },
                ] as const).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setReadFilter(item.key)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition ${
                      readFilter === item.key ? 'bg-[#e7fce3] text-[#008069]' : 'bg-[#f0f2f5] text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
                {filtering && (
                  <button
                    type="button"
                    onClick={() => { setQuery(''); setMode('all'); setReadFilter('all'); setWorkflowFilter('all'); setActiveTags([]) }}
                    className="ml-auto text-[11px] font-semibold text-[#008069]"
                  >
                    Reset
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1">
                {(['all', 'name', 'chat', 'number'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setMode(item)}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium transition ${
                      mode === item ? 'bg-slate-800 text-white' : 'text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    {item === 'all' ? 'Any field' : item === 'chat' ? 'Chat' : item === 'name' ? 'Name' : 'Number'}
                  </button>
                ))}
              </div>

              {workflowPool.length > 0 && (
                <select
                  value={workflowFilter}
                  onChange={(e) => setWorkflowFilter(e.target.value)}
                  className="w-full h-8 rounded-lg border border-[#e9edef] bg-[#f0f2f5] px-2.5 text-xs text-slate-800"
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
                <div className="flex flex-wrap gap-1">
                  {tagPool.map((tag) => {
                    const on = activeTags.includes(tag)
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setActiveTags((current) => on ? current.filter((item) => item !== tag) : [...current, tag])}
                        className={`rounded-full px-2 py-0.5 text-[11px] ${on ? 'bg-[#00a884] text-white' : 'bg-[#f0f2f5] text-slate-600'}`}
                      >
                        {tag}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Chat Heads List */}
            <div className="flex-1 overflow-y-auto divide-y divide-[#f0f2f5]">
              {visible.length === 0 && (
                <p className="p-6 text-center text-sm text-slate-500">No chats match these filters.</p>
              )}
              {visible.map((row) => {
                const unread = getUnread(row)
                const isSelected = selectedId === row.id
                const lastOut = row.last_message_direction === 'outbound'
                const lastStatus = (row.last_message_status || '').toLowerCase()
                const lastFailed = lastOut && (lastStatus === 'failed' || lastStatus === 'skipped' || lastStatus === 'queued_intraflow' || Boolean(row.last_message_error))
                const lastQueued = lastOut && !lastFailed && (lastStatus === 'queued' || lastStatus === 'pending')
                const lastSent = lastOut && !lastFailed && !lastQueued && (lastStatus === 'sent' || lastStatus === 'delivered' || lastStatus === 'read')
                return (
                  <button
                    key={row.id}
                    onClick={() => openConversation(row.id)}
                    className={`w-full text-left px-3.5 py-3 flex items-center gap-3 hover:bg-[#f5f6f6] transition ${
                      isSelected ? 'bg-[#f0f2f5]' : 'bg-white'
                    }`}
                  >
                    <div className={`h-11 w-11 rounded-full ${avatarColor(row.contact)} text-white flex items-center justify-center font-semibold text-sm shrink-0`}>
                      {initials(row.contact)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-medium text-sm text-[#111b21] truncate">{row.contact}</p>
                        <span className={`text-[11px] shrink-0 ${unread > 0 ? 'text-[#25d366] font-semibold' : 'text-[#667781]'}`}>
                          {formatTime(row.last_message_at || row.started_at)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className={`text-xs truncate flex items-center gap-1 min-w-0 ${unread > 0 ? 'text-[#111b21] font-semibold' : 'text-[#667781]'}`}>
                          {lastFailed && (
                            <span className="inline-flex items-center gap-0.5 text-rose-600 font-medium shrink-0" title={row.last_message_error || 'Not delivered on WhatsApp'}>
                              <AlertCircle className="h-3 w-3" />
                              Failed
                            </span>
                          )}
                          {lastQueued && (
                            <span className="inline-flex items-center gap-0.5 text-amber-700 font-medium shrink-0" title="Queued for WhatsApp delivery">
                              <Clock className="h-3 w-3" />
                              Queued
                            </span>
                          )}
                          {lastSent && (
                            lastStatus === 'read' ? (
                              <CheckCheck className="h-3.5 w-3.5 text-[#53bdeb] shrink-0" />
                            ) : lastStatus === 'delivered' ? (
                              <CheckCheck className="h-3.5 w-3.5 text-[#667781] shrink-0" />
                            ) : (
                              <Check className="h-3.5 w-3.5 text-[#667781] shrink-0" />
                            )
                          )}
                          <span className="truncate">{row.preview || 'No messages'}</span>
                        </p>
                        {unread > 0 && (
                          <span className="h-5 min-w-5 px-1.5 rounded-full bg-[#25d366] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                            {unread}
                          </span>
                        )}
                      </div>
                      {row.workflow && (
                        <p className="text-[10px] text-[#008069] truncate mt-0.5">{row.workflow}</p>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* RIGHT: WhatsApp Web Chat Canvas */}
          <div className={`flex flex-col min-h-0 ${selectedId ? 'flex' : 'hidden lg:flex'}`}>
            {/* Chat Header */}
            <div className="h-14 px-4 bg-[#f0f2f5] border-b border-[#d1d7db] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button onClick={() => setSelectedId('')} className="lg:hidden p-1.5 rounded-full hover:bg-slate-200 text-slate-700">
                  <ArrowLeft className="h-5 w-5" />
                </button>
                {selectedId ? (
                  <>
                    <div className={`h-10 w-10 rounded-full ${avatarColor(activeContact.contact)} text-white flex items-center justify-center font-semibold text-sm shrink-0`}>
                      {initials(activeContact.contact)}
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-semibold text-sm text-[#111b21] truncate">{activeContact.contact}</h2>
                      <div className="flex items-center gap-2 text-[11px] text-[#667781] truncate">
                        {activeContact.phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3 w-3" />
                            {activeContact.phone}
                          </span>
                        )}
                        {activeContact.workflow && (
                          <span className="inline-flex items-center gap-1 text-[#008069] font-medium truncate">
                            <Workflow className="h-3 w-3" />
                            {activeContact.workflow}
                          </span>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <span className="text-sm text-[#667781]">Select a chat</span>
                )}
              </div>

              {selectedId && (
                <div className="flex items-center gap-2 shrink-0">
                  <div className="hidden sm:flex items-center gap-1">
                    {tags.map((tag) => (
                      <button key={tag} onClick={() => saveTags(tags.filter((item) => item !== tag))} className="inline-flex items-center rounded-full bg-white border border-[#d1d7db] px-2 py-0.5 text-[11px] text-[#111b21]">
                        {tag}
                        <X className="h-3 w-3 ml-1 text-slate-400" />
                      </button>
                    ))}
                  </div>
                  <form onSubmit={addTag} className="flex items-center gap-1">
                    <Tag className="h-3.5 w-3.5 text-slate-400" />
                    <input
                      value={tagDraft}
                      onChange={(event) => setTagDraft(event.target.value)}
                      placeholder="Add tag…"
                      className="h-8 w-24 sm:w-28 rounded-lg border border-[#d1d7db] bg-white px-2 text-xs text-slate-900"
                    />
                  </form>
                </div>
              )}
            </div>

            {/* WhatsApp Wallpaper & Messages */}
            <div
              className="flex-1 overflow-y-auto px-4 sm:px-8 py-4 space-y-2"
              style={{
                backgroundColor: '#efeae2',
                backgroundImage:
                  'radial-gradient(rgba(17, 27, 33, 0.04) 1px, transparent 1px), radial-gradient(rgba(17, 27, 33, 0.03) 1px, transparent 1px)',
                backgroundSize: '28px 28px',
                backgroundPosition: '0 0, 14px 14px',
              }}
            >
              {selectedId && (
                <div className="flex justify-center my-2">
                  <span className="rounded-lg bg-white/90 px-3 py-1 text-[11px] font-medium text-[#54656f] shadow-sm">
                    End-to-end WhatsApp flow via IntraFlow
                  </span>
                </div>
              )}

              {messages.map((message) => {
                const outbound = message.direction === 'outbound'
                const msgStatus = (message.status || '').toLowerCase()
                const isFailed = msgStatus === 'failed' || msgStatus === 'skipped' || msgStatus === 'queued_intraflow' || Boolean(message.delivery_error)
                const isQueued = !isFailed && (msgStatus === 'queued' || msgStatus === 'pending')
                const isTest = msgStatus === 'dry_run' || msgStatus === 'test'
                const isDeliveredOrRead = !isFailed && !isQueued && !isTest && (msgStatus === 'delivered' || msgStatus === 'read')
                const imageStatusLabel = isFailed
                  ? 'Image failed'
                  : isQueued
                    ? 'Image queued'
                    : isTest
                      ? 'Image (test)'
                      : 'Image sent'
                return (
                  <div key={message.id} className={`flex ${outbound ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`relative max-w-[82%] sm:max-w-[68%] rounded-lg px-3 py-2 text-[14px] leading-snug shadow-sm whitespace-pre-wrap ${
                        outbound
                          ? isFailed
                            ? 'bg-rose-50 text-[#111b21] border border-rose-200 rounded-tr-none'
                            : 'bg-[#d9fdd3] text-[#111b21] rounded-tr-none'
                          : 'bg-white text-[#111b21] rounded-tl-none'
                      }`}
                    >
                      {message.attachment && message.attachment.file_id ? (
                        <AuthAttachmentPreview
                          attachment={message.attachment}
                          onOpen={(att) => openAttachment(att)}
                        />
                      ) : (message.has_image || message.attachment) ? (
                        <div className="mb-1.5 flex items-center gap-2 rounded-lg bg-black/5 border border-black/10 px-2.5 py-2 text-xs text-[#54656f]">
                          <ImageIcon className={`h-4 w-4 shrink-0 ${isFailed ? 'text-rose-600' : isQueued ? 'text-amber-600' : 'text-[#008069]'}`} />
                          <div className="min-w-0">
                            <p className="font-medium text-[#111b21] truncate">
                              {imageStatusLabel}
                              {message.attachment?.filename ? ` · ${message.attachment.filename}` : ''}
                            </p>
                            {(message.image_bytes || message.attachment?.size) ? (
                              <p className="text-[10px] text-[#667781]">
                                {Math.max(1, Math.round((message.image_bytes || message.attachment?.size || 0) / 1024))} KB
                                {!message.attachment?.file_id ? ' · preview not stored on server' : ''}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      ) : null}
                      {message.content && !(message.attachment && message.content === `Sent ${message.attachment.filename}`) ? (
                        <p>{linkify(message.content)}</p>
                      ) : null}
                      {message.buttons && message.buttons.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-black/10 flex flex-wrap gap-1.5">
                          {message.buttons.map((btn, bIdx) => (
                            <a
                              key={bIdx}
                              href={btn.url}
                              target={btn.type === 'phone' ? undefined : '_blank'}
                              rel={btn.type === 'phone' ? undefined : 'noopener noreferrer'}
                              className="inline-flex items-center gap-1 rounded-lg bg-white/90 hover:bg-white border border-black/10 px-3 py-1.5 text-xs font-semibold text-[#027eb5] shadow-sm transition"
                            >
                              {btn.label}
                            </a>
                          ))}
                        </div>
                      )}
                      {outbound && isFailed && (
                        <div className="mt-1.5 flex items-start gap-1 text-[11px] font-medium text-rose-700">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                          <span>{message.delivery_error || 'Not delivered on WhatsApp'}</span>
                        </div>
                      )}
                      <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-[#667781]">
                        <span>{formatTime(message.sent_at || message.created_at)}</span>
                        {outbound && (
                          isFailed ? (
                            <span title={message.delivery_error || 'Not sent on WhatsApp'} className="inline-flex items-center gap-0.5 text-rose-600 font-medium">
                              <AlertCircle className="h-3.5 w-3.5" />
                              Failed
                            </span>
                          ) : isQueued ? (
                            <span title="Queued for WhatsApp delivery" className="inline-flex items-center gap-0.5 text-amber-700">
                              <Clock className="h-3 w-3" />
                              Queued
                            </span>
                          ) : isTest ? (
                            <span className="text-[10px] text-slate-500">Test</span>
                          ) : isDeliveredOrRead ? (
                            <CheckCheck className={`h-3.5 w-3.5 ${msgStatus === 'read' ? 'text-[#53bdeb]' : 'text-[#667781]'}`} />
                          ) : (
                            <span title="Sent to WhatsApp">
                              <Check className="h-3.5 w-3.5 text-[#667781]" />
                            </span>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
              <div ref={bottomRef} />
            </div>

            {/* Bottom Composer */}
            {selectedId && (
              <div className="relative bg-[#f0f2f5] border-t border-[#d1d7db] px-3 py-2.5 sm:px-4 space-y-2 shrink-0">
                {showAiPopover && (
                  <div className="rounded-xl border border-[#d1d7db] bg-white p-3 shadow-lg space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                        <Bot className="h-4 w-4 text-indigo-600" />
                        AI + External API Agent
                      </span>
                      <button type="button" onClick={() => setShowAiPopover(false)} className="text-slate-400 hover:text-slate-600">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="url"
                        value={apiUrl}
                        onChange={(e) => setApiUrl(e.target.value)}
                        placeholder="External API URL (optional)"
                        className="flex-1 h-8 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={() => { askAgent(); setShowAiPopover(false) }}
                        disabled={agentBusy}
                        className="h-8 px-3.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 shrink-0"
                      >
                        {agentBusy ? 'Querying API…' : 'Draft Reply'}
                      </button>
                    </div>
                  </div>
                )}

                {showTemplates && (
                  <div className="rounded-xl border border-[#d1d7db] bg-white p-3 grid grid-cols-1 md:grid-cols-2 gap-3 shadow-lg">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800 flex items-center gap-1">
                          <Sparkles className="h-3.5 w-3.5 text-[#00a884]" />
                          Saved OpenWA Message
                        </span>
                        <div className="flex items-center gap-1.5">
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
                          <button type="button" onClick={() => setShowTemplates(false)} className="text-slate-400 hover:text-slate-600">
                            <X className="h-4 w-4" />
                          </button>
                        </div>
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
                        className="w-full h-9 rounded-lg bg-[#00a884] text-white text-xs font-semibold hover:bg-[#008f70] disabled:opacity-50"
                      >
                        {tplSending ? 'Sending via OpenWA…' : 'Send via OpenWA'}
                      </button>
                    </div>
                    <div className="rounded-lg border border-emerald-200 bg-[#efeae2] p-3">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                        WhatsApp Live Preview
                      </div>
                      {selectedTpl && (
                        <div className="rounded-lg bg-white p-2.5 shadow-sm text-xs text-slate-900 space-y-1">
                          {selectedTpl.components.find((c) => c.type === 'HEADER')?.text && (
                            <p className="font-bold">{selectedTpl.components.find((c) => c.type === 'HEADER')?.text}</p>
                          )}
                          <p className="whitespace-pre-wrap">{renderTemplateBody(selectedTpl, tplParams)}</p>
                          {selectedTpl.components.find((c) => c.type === 'FOOTER')?.text && (
                            <p className="text-[11px] text-slate-400">{selectedTpl.components.find((c) => c.type === 'FOOTER')?.text}</p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {file && (
                  <div className="inline-flex items-center gap-2 rounded-lg bg-white border border-[#d1d7db] px-2.5 py-1 text-xs text-slate-700 shadow-sm">
                    <Paperclip className="h-3.5 w-3.5 text-[#00a884]" />
                    <span className="truncate max-w-[220px] font-medium">{file.name}</span>
                    <button type="button" onClick={() => setFile(null)} className="text-slate-400 hover:text-slate-600">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <form onSubmit={send} className="flex items-center gap-1.5">
                  <label
                    title="Attach image or PDF"
                    className="h-9 w-9 inline-flex items-center justify-center rounded-full text-[#54656f] hover:bg-slate-200/80 cursor-pointer shrink-0"
                  >
                    <Paperclip className="h-5 w-5" />
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif,.pdf,.txt,.csv,.doc,.docx,.xls,.xlsx"
                      className="hidden"
                      onChange={(event) => setFile(event.target.files?.[0] || null)}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => { setShowAiPopover((v) => !v); setShowTemplates(false) }}
                    title="AI + API Agent"
                    className={`h-9 w-9 inline-flex items-center justify-center rounded-full shrink-0 transition ${
                      showAiPopover || agentBusy ? 'bg-indigo-100 text-indigo-700' : 'text-[#54656f] hover:bg-slate-200/80'
                    }`}
                  >
                    <Bot className={`h-5 w-5 ${agentBusy ? 'animate-pulse' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowAiPopover(false); toggleTemplates() }}
                    title="Saved OpenWA Messages"
                    className={`h-9 w-9 inline-flex items-center justify-center rounded-full shrink-0 transition ${
                      showTemplates ? 'bg-[#d9fdd3] text-[#008069]' : 'text-[#54656f] hover:bg-slate-200/80'
                    }`}
                  >
                    <FileText className="h-5 w-5" />
                  </button>
                  <textarea
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && !event.shiftKey) {
                        event.preventDefault()
                        send()
                      }
                    }}
                    rows={1}
                    placeholder="Type a message"
                    className="flex-1 min-h-10 max-h-28 rounded-xl bg-white px-4 py-2.5 text-sm text-[#111b21] focus:outline-none resize-none"
                  />
                  <button
                    type="submit"
                    disabled={sending}
                    className="h-10 w-10 inline-flex items-center justify-center rounded-full bg-[#00a884] text-white hover:bg-[#008f70] disabled:bg-slate-300 shrink-0"
                    aria-label="Send message"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
