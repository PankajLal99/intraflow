'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  Plus,
  RefreshCw,
  Send,
  Share2,
  Trash2,
  Users,
} from 'lucide-react'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface WorkspaceGroup {
  id: string
  group_id: string
  group_name: string
  description: string
  invite_link: string
  whatsapp_share_url: string
  phones: string[]
  events: string[]
  enabled: boolean
  is_meta_live: boolean
  meta_note: string
  created_at: string
}

const EVENT_OPTIONS = [
  { id: 'attendance_checkin', label: 'Attendance Check-In' },
  { id: 'attendance_checkout', label: 'Attendance Check-Out' },
  { id: 'credit_invoice_image', label: 'Credit Invoice (PNG + Ledger)' },
  { id: 'stock_update', label: 'Morning Stock Update' },
  { id: 'payment_reminder', label: 'Payment Reminder' },
  { id: 'group_broadcast', label: 'General Group Update' },
]

export default function GroupsPage() {
  const [groups, setGroups] = useState<WorkspaceGroup[]>([])
  const [phoneId, setPhoneId] = useState('')
  const [waNumber, setWaNumber] = useState('')
  const [allowedEvents, setAllowedEvents] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [copiedId, setCopiedId] = useState('')

  // Create form state
  const [groupName, setGroupName] = useState('')
  const [description, setDescription] = useState('')
  const [phonesInput, setPhonesInput] = useState('')
  const [inviteLinkInput, setInviteLinkInput] = useState('')
  const [selectedEvents, setSelectedEvents] = useState<string[]>([
    'attendance_checkin',
    'attendance_checkout',
  ])
  const [sendInvitesOnCreate, setSendInvitesOnCreate] = useState(false)

  // Per-group inline invite link edit & quick post composer
  const [linkDrafts, setLinkDrafts] = useState<Record<string, string>>({})
  const [phonesDrafts, setPhonesDrafts] = useState<Record<string, string>>({})
  const [activeComposerId, setActiveComposerId] = useState<string | null>(null)
  const [postEventType, setPostEventType] = useState('attendance_checkin')
  const [postMessage, setPostMessage] = useState('')
  const [postDryRun, setPostDryRun] = useState(true)
  const [actionBusyId, setActionBusyId] = useState('')

  const authHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
  })

  const loadGroups = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await axios.get(`${API}/api/v1/whatsapp/groups`, {
        headers: authHeaders(),
      })
      const list: WorkspaceGroup[] = res.data?.groups || []
      setGroups(list)
      setPhoneId(res.data?.phone_number_id || '')
      setWaNumber(res.data?.whatsapp_phone_number || '')
      setAllowedEvents(res.data?.allowed_auto_events || [])
      const nextLinks: Record<string, string> = {}
      const nextPhones: Record<string, string> = {}
      for (const g of list) {
        nextLinks[g.id] = g.invite_link || ''
        nextPhones[g.id] = (g.phones || []).join(', ')
      }
      setLinkDrafts(nextLinks)
      setPhonesDrafts(nextPhones)
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not load WhatsApp groups.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadGroups()
  }, [loadGroups])

  const toggleEvent = (id: string) => {
    setSelectedEvents((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    if (!groupName.trim()) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const phones = phonesInput
        .split(/[,\n;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
      const res = await axios.post(
        `${API}/api/v1/whatsapp/groups`,
        {
          group_name: groupName.trim(),
          description: description.trim(),
          invite_link: inviteLinkInput.trim(),
          phones,
          events: selectedEvents.length ? selectedEvents : ['attendance_checkin', 'attendance_checkout'],
          send_invites: sendInvitesOnCreate,
        },
        { headers: authHeaders() }
      )
      const created: WorkspaceGroup = res.data.group
      setGroupName('')
      setDescription('')
      setPhonesInput('')
      setInviteLinkInput('')
      if (created.is_meta_live) {
        setNotice(
          `Created live Meta WhatsApp group "${created.group_name}"${
            created.invite_link ? ` — Invite link ready: ${created.invite_link}` : ''
          }`
        )
      } else {
        setNotice(
          `Saved "${created.group_name}". ${
            res.data.meta_note ||
            'Updates will deliver to member numbers automatically and sync to Meta once Groups tier is unlocked.'
          }`
        )
      }
      await loadGroups()
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to create group.')
    } finally {
      setBusy(false)
    }
  }

  const copyLink = async (id: string, link: string) => {
    if (!link) return
    await navigator.clipboard.writeText(link)
    setCopiedId(id)
    setTimeout(() => setCopiedId(''), 2000)
  }

  const saveGroupDetails = async (g: WorkspaceGroup) => {
    setActionBusyId(g.id)
    setError('')
    setNotice('')
    try {
      const phones = (phonesDrafts[g.id] || '')
        .split(/[,\n;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
      await axios.put(
        `${API}/api/v1/whatsapp/groups/${g.id}`,
        {
          invite_link: (linkDrafts[g.id] || '').trim(),
          phones,
        },
        { headers: authHeaders() }
      )
      setNotice(`Updated invite link & member numbers for "${g.group_name}".`)
      await loadGroups()
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not update group.')
    } finally {
      setActionBusyId('')
    }
  }

  const syncWithMeta = async (g: WorkspaceGroup) => {
    setActionBusyId(g.id)
    setError('')
    setNotice('')
    try {
      const res = await axios.post(
        `${API}/api/v1/whatsapp/groups/${g.id}/sync-meta`,
        {},
        { headers: authHeaders() }
      )
      if (res.data.synced) {
        setNotice(
          `Synced "${g.group_name}" on Meta Cloud API${
            res.data.group?.invite_link ? ` — Link: ${res.data.group.invite_link}` : '!'
          }`
        )
      } else {
        setNotice(res.data.meta_note || 'Meta Groups tier is still pending on this number.')
      }
      await loadGroups()
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Meta sync failed.')
    } finally {
      setActionBusyId('')
    }
  }

  const sendInviteViaBot = async (g: WorkspaceGroup) => {
    setActionBusyId(g.id)
    setError('')
    setNotice('')
    try {
      const res = await axios.post(
        `${API}/api/v1/whatsapp/groups/${g.id}/share-link`,
        {},
        { headers: authHeaders() }
      )
      setNotice(
        `Sent group invite link via WhatsApp to ${res.data.sent_count}/${res.data.results?.length || 0} member(s).`
      )
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not send invite link via WhatsApp.')
    } finally {
      setActionBusyId('')
    }
  }

  const deleteGroup = async (g: WorkspaceGroup) => {
    setActionBusyId(g.id)
    setError('')
    setNotice('')
    try {
      await axios.delete(`${API}/api/v1/whatsapp/groups/${g.id}`, {
        headers: authHeaders(),
      })
      setNotice(`Removed "${g.group_name}".`)
      await loadGroups()
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not delete group.')
    } finally {
      setActionBusyId('')
    }
  }

  const openComposer = (g: WorkspaceGroup, preset: 'checkin' | 'checkout' | 'custom') => {
    setActiveComposerId(g.id)
    const today = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
    if (preset === 'checkin') {
      setPostEventType('attendance_checkin')
      setPostMessage(
        `✅ *Attendance Check-In*\n👤 *Staff Member* (EMP-001)\n📅 Date: ${today}\n🕘 Checked In: *10:02 AM IST* (On Time ✅)`
      )
    } else if (preset === 'checkout') {
      setPostEventType('attendance_checkout')
      setPostMessage(
        `🏁 *Attendance Check-Out*\n👤 *Staff Member* (EMP-001)\n📅 Date: ${today}\n🕒 Checked Out: *08:15 PM IST*\n⏱️ Worked: 10.2 hrs`
      )
    } else {
      setPostEventType(allowedEvents[0] || 'attendance_checkin')
      setPostMessage(`📢 *Update — ${g.group_name}*\n`)
    }
  }

  const dispatchGroupUpdate = async (g: WorkspaceGroup) => {
    if (!postMessage.trim()) return
    setActionBusyId(g.id)
    setError('')
    setNotice('')
    try {
      const res = await axios.post(
        `${API}/api/v1/whatsapp/groups/dispatch`,
        {
          event_type: postEventType,
          group_name: g.group_name,
          group_jid: g.group_id,
          group_link: g.invite_link,
          tag: postEventType,
          message: postMessage,
          dry_run: postDryRun,
        },
        { headers: authHeaders() }
      )
      if (res.data.status === 'blocked_by_policy') {
        setError(res.data.detail || 'Blocked by workspace automation policy.')
      } else {
        setNotice(
          postDryRun
            ? `Simulated "${postEventType}" in "${g.group_name}" (recorded in Conversations without external WhatsApp send).`
            : `Dispatched "${postEventType}" for "${g.group_name}" (status: ${res.data.status} → target: ${res.data.target}).`
        )
      }
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to dispatch update.')
    } finally {
      setActionBusyId('')
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
            WhatsApp Groups &amp; Invite Links
          </p>
          <h1 className="mt-0.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Groups &amp; Automated Broadcasts
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create groups owned by your business WhatsApp number{waNumber ? ` (${waNumber})` : ''}, copy &amp; share invite links, and post attendance or invoice updates.
          </p>
        </div>
        <button
          type="button"
          onClick={loadGroups}
          className="inline-flex items-center self-start gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-4 text-xs text-slate-700 space-y-1">
        <p className="font-semibold text-slate-900 flex items-center gap-1.5">
          <MessageCircle className="h-4 w-4 text-emerald-600" />
          How Meta WhatsApp Cloud API Groups Work {phoneId ? `(Phone ID: ${phoneId})` : ''}
        </p>
        <p>
          1. Create a group below — when your WhatsApp number has Meta&apos;s Cloud Groups tier enabled, Meta creates the group directly under your business number and generates an official <code className="rounded bg-white px-1 py-0.5">https://chat.whatsapp.com/...</code> invite link so anyone who joins receives updates directly in the group.
        </p>
        <p>
          2. If your number is newly onboarded and still waiting on Meta&apos;s Groups tier (<code className="rounded bg-white px-1 py-0.5">#131215</code>), IntraFlow saves your group in <strong>Member Broadcast Mode</strong> — updates automatically deliver to all member phone numbers, and you can click <strong>Sync on Meta</strong> anytime to generate the live group &amp; link.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      {/* Create Group Form */}
      <form
        onSubmit={handleCreate}
        className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4"
      >
        <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <Plus className="h-4 w-4 text-emerald-600" />
          Create WhatsApp Group
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Group Name *
            </label>
            <input
              required
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="e.g. Manish Traders — Staff Attendance"
              className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Description
            </label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Automated attendance check-in/out & store updates"
              className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Member WhatsApp Numbers (for Invite &amp; Fallback Delivery)
            </label>
            <input
              value={phonesInput}
              onChange={(e) => setPhonesInput(e.target.value)}
              placeholder="918305486161, 919009747829"
              className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Optional Existing Invite Link (auto-filled when Meta creates group)
            </label>
            <input
              value={inviteLinkInput}
              onChange={(e) => setInviteLinkInput(e.target.value)}
              placeholder="https://chat.whatsapp.com/..."
              className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Automated Events Routed to This Group
          </label>
          <div className="flex flex-wrap gap-2">
            {EVENT_OPTIONS.map((ev) => {
              const checked = selectedEvents.includes(ev.id)
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => toggleEvent(ev.id)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                    checked
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {checked ? '✓ ' : '+ '}
                  {ev.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={sendInvitesOnCreate}
              onChange={(e) => setSendInvitesOnCreate(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            Send group invite link on WhatsApp to member numbers once link is ready
          </label>
          <button
            type="submit"
            disabled={busy || !groupName.trim()}
            className="h-10 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:bg-emerald-300 transition"
          >
            {busy ? 'Creating…' : 'Create Group'}
          </button>
        </div>
      </form>

      {/* Groups List */}
      <div className="space-y-4">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
          Your Workspace Groups ({groups.length})
        </h2>

        {loading ? (
          <p className="text-sm text-slate-500">Loading groups…</p>
        ) : groups.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            No groups created yet. Create your first group above to get started.
          </div>
        ) : (
          groups.map((g) => (
            <div
              key={g.id}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">{g.group_name}</h3>
                    {g.is_meta_live ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" />
                        Live Meta Group
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                        <AlertTriangle className="h-3 w-3" />
                        Member Broadcast Mode (Meta Tier Pending)
                      </span>
                    )}
                  </div>
                  {g.description && (
                    <p className="mt-0.5 text-xs text-slate-500">{g.description}</p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {g.events.map((ev) => (
                      <span
                        key={ev}
                        className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-700"
                      >
                        {ev}
                      </span>
                    ))}
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                      <Users className="h-3 w-3" />
                      {g.phones.length} member(s)
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={actionBusyId === g.id}
                    onClick={() => syncWithMeta(g)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {g.is_meta_live ? 'Refresh Meta Link' : 'Sync on Meta'}
                  </button>
                  <button
                    type="button"
                    disabled={actionBusyId === g.id}
                    onClick={() => deleteGroup(g)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>

              {g.meta_note && !g.is_meta_live && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-xs text-amber-900">
                  {g.meta_note}
                </div>
              )}

              {/* Invite Link & Member Numbers Row */}
              <div className="grid gap-3 sm:grid-cols-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                    WhatsApp Group Invite Link
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={linkDrafts[g.id] ?? ''}
                      onChange={(e) =>
                        setLinkDrafts((prev) => ({ ...prev, [g.id]: e.target.value }))
                      }
                      placeholder="https://chat.whatsapp.com/..."
                      className="flex-1 h-9 rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-800"
                    />
                    {g.invite_link && (
                      <button
                        type="button"
                        onClick={() => copyLink(g.id, g.invite_link)}
                        className="inline-flex items-center gap-1 h-9 rounded-lg bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        {copiedId === g.id ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedId === g.id ? 'Copied' : 'Copy'}
                      </button>
                    )}
                  </div>
                  {g.invite_link && (
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <a
                        href={g.whatsapp_share_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        Share on WhatsApp <ExternalLink className="h-3 w-3" />
                      </a>
                      {g.phones.length > 0 && (
                        <button
                          type="button"
                          disabled={actionBusyId === g.id}
                          onClick={() => sendInviteViaBot(g)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-emerald-700 underline"
                        >
                          <Send className="h-3 w-3" />
                          Send Link via Bot ({g.phones.length})
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                    Member WhatsApp Numbers
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={phonesDrafts[g.id] ?? ''}
                      onChange={(e) =>
                        setPhonesDrafts((prev) => ({ ...prev, [g.id]: e.target.value }))
                      }
                      placeholder="918305486161, 919009747829"
                      className="flex-1 h-9 rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-800"
                    />
                    <button
                      type="button"
                      disabled={actionBusyId === g.id}
                      onClick={() => saveGroupDetails(g)}
                      className="h-9 rounded-lg border border-emerald-600 bg-white px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                    >
                      Save
                    </button>
                  </div>
                </div>
              </div>

              {/* Post / Simulate Attendance & Group Updates */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs font-semibold text-slate-600">Send / Simulate Update:</span>
                <button
                  type="button"
                  onClick={() => openComposer(g, 'checkin')}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:border-emerald-200"
                >
                  ✅ Check-In Time
                </button>
                <button
                  type="button"
                  onClick={() => openComposer(g, 'checkout')}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:border-emerald-200"
                >
                  🏁 Check-Out Time
                </button>
                <button
                  type="button"
                  onClick={() => openComposer(g, 'custom')}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:border-emerald-200"
                >
                  📢 Custom Message
                </button>
              </div>

              {activeComposerId === g.id && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-semibold text-slate-700">Event:</label>
                      <select
                        value={postEventType}
                        onChange={(e) => setPostEventType(e.target.value)}
                        className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800"
                      >
                        {EVENT_OPTIONS.map((ev) => (
                          <option key={ev.id} value={ev.id}>
                            {ev.label} ({ev.id})
                          </option>
                        ))}
                      </select>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={postDryRun}
                        onChange={(e) => setPostDryRun(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600"
                      />
                      Simulate Only (Dry-Run — records in Conversations without external send)
                    </label>
                  </div>

                  <textarea
                    rows={4}
                    value={postMessage}
                    onChange={(e) => setPostMessage(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-900 font-mono"
                  />

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveComposerId(null)}
                      className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={actionBusyId === g.id || !postMessage.trim()}
                      onClick={() => dispatchGroupUpdate(g)}
                      className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:bg-emerald-300"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {postDryRun ? 'Simulate Update' : 'Send Live Update'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  )
}
