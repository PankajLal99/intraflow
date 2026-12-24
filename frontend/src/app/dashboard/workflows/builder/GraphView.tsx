'use client'

import { useId, useState } from 'react'
import { Bot, Code, FileText, GitBranch, Globe, List, MessageSquare, Wrench, ZoomIn, ZoomOut, Zap } from 'lucide-react'

export interface GraphNode {
  id: string
  type: string
  data: {
    label?: string
    message?: string
    condition?: string
    condition_mode?: string
    yes_label?: string
    no_label?: string
    action?: string
    agent_type?: string
    template_name?: string
    tool_name?: string
    options?: string[]
    wait_for_reply?: boolean
  }
}

export interface GraphEdge {
  source: string
  target: string
  branch?: 'yes' | 'no'
}

const NODE_W = 228
const NODE_H = 92
const GAP_X = 32
const GAP_Y = 76

const styles: Record<string, { ring: string; chip: string; Icon: typeof Zap }> = {
  trigger: { ring: 'border-emerald-300', chip: 'bg-emerald-100 text-emerald-700', Icon: Zap },
  message: { ring: 'border-blue-300', chip: 'bg-blue-100 text-blue-700', Icon: MessageSquare },
  menu: { ring: 'border-teal-300', chip: 'bg-teal-100 text-teal-700', Icon: List },
  template: { ring: 'border-violet-300', chip: 'bg-violet-100 text-violet-700', Icon: FileText },
  condition: { ring: 'border-purple-300', chip: 'bg-purple-100 text-purple-700', Icon: GitBranch },
  action: { ring: 'border-amber-300', chip: 'bg-amber-100 text-amber-700', Icon: Code },
  agent: { ring: 'border-indigo-300', chip: 'bg-indigo-100 text-indigo-700', Icon: Bot },
  api: { ring: 'border-cyan-300', chip: 'bg-cyan-100 text-cyan-700', Icon: Globe },
  mcp_tool: { ring: 'border-sky-300', chip: 'bg-sky-100 text-sky-700', Icon: Wrench },
}

export function visibleEdges(nodes: GraphNode[], edges: GraphEdge[]): GraphEdge[] {
  const ids = new Set(nodes.map((node) => node.id))
  const kept = edges.filter((edge) => ids.has(edge.source) && ids.has(edge.target))
  const conditionIds = new Set(nodes.filter((node) => node.type === 'condition').map((node) => node.id))
  const conditionIndexes = new Map<string, number>()
  const normalized: GraphEdge[] = kept.map((edge) => {
    if (!conditionIds.has(edge.source)) return edge
    if (edge.branch === 'yes' || edge.branch === 'no') return edge
    const index = conditionIndexes.get(edge.source) || 0
    conditionIndexes.set(edge.source, index + 1)
    return { ...edge, branch: (index === 0 ? 'yes' : 'no') as 'yes' | 'no' }
  })
  if (normalized.length > 0 || nodes.length < 2) return normalized
  return nodes.slice(1).map((node, index) => ({
    source: nodes[index].id,
    target: node.id,
  }))
}

function layout(nodes: GraphNode[], edges: GraphEdge[]) {
  const rawAdj = new Map<string, string[]>()
  nodes.forEach((node) => rawAdj.set(node.id, []))
  edges.forEach((edge) => {
    const list = rawAdj.get(edge.source)
    if (list) list.push(edge.target)
  })

  // Detect cycle/loop back-edges via DFS so layout always terminates cleanly on cyclic workflows
  const backEdges = new Set<string>()
  const state = new Map<string, number>() // 0=unvisited, 1=visiting, 2=done

  const dfs = (id: string) => {
    state.set(id, 1)
    for (const child of rawAdj.get(id) || []) {
      const st = state.get(child) || 0
      if (st === 1) {
        backEdges.add(`${id}->${child}`)
      } else if (st === 0) {
        dfs(child)
      }
    }
    state.set(id, 2)
  }

  const triggers = nodes.filter((n) => n.type === 'trigger')
  triggers.forEach((n) => {
    if (!state.get(n.id)) dfs(n.id)
  })
  nodes.forEach((n) => {
    if (!state.get(n.id)) dfs(n.id)
  })

  const children = new Map<string, string[]>()
  const incoming = new Map<string, number>()
  nodes.forEach((node) => incoming.set(node.id, 0))
  edges.forEach((edge) => {
    if (backEdges.has(`${edge.source}->${edge.target}`)) return
    incoming.set(edge.target, (incoming.get(edge.target) || 0) + 1)
    const list = children.get(edge.source) || []
    list.push(edge.target)
    children.set(edge.source, list)
  })

  const maxDepthCap = Math.max(1, nodes.length)
  const rank = new Map<string, number>()
  const queue = nodes.filter((node) => (incoming.get(node.id) || 0) === 0).map((node) => node.id)
  queue.forEach((id) => rank.set(id, 0))
  if (queue.length === 0 && nodes[0]) {
    queue.push(nodes[0].id)
    rank.set(nodes[0].id, 0)
  }
  let guard = 0
  const maxSteps = Math.max(64, nodes.length * (edges.length + 2))
  while (queue.length && guard < maxSteps) {
    guard += 1
    const id = queue.shift() as string
    const level = rank.get(id) || 0
    if (level + 1 >= maxDepthCap) continue
    for (const child of children.get(id) || []) {
      if ((rank.get(child) ?? -1) < level + 1) {
        rank.set(child, level + 1)
        queue.push(child)
      }
    }
  }
  nodes.forEach((node, index) => {
    if (!rank.has(node.id)) rank.set(node.id, index)
  })

  const rows = new Map<number, string[]>()
  nodes.forEach((node) => {
    const level = rank.get(node.id) || 0
    const row = rows.get(level) || []
    row.push(node.id)
    rows.set(level, row)
  })

  const widest = Math.max(1, ...Array.from(rows.values()).map((row) => row.length))
  const width = Math.max(320, widest * NODE_W + (widest - 1) * GAP_X + 64)
  const depth = Math.max(0, ...Array.from(rank.values()))
  const height = 32 + (depth + 1) * NODE_H + depth * GAP_Y + 32
  const pos = new Map<string, { x: number; y: number }>()

  rows.forEach((ids, level) => {
    const rowWidth = ids.length * NODE_W + (ids.length - 1) * GAP_X
    const start = (width - rowWidth) / 2
    ids.forEach((id, index) => {
      pos.set(id, {
        x: start + index * (NODE_W + GAP_X),
        y: 24 + level * (NODE_H + GAP_Y),
      })
    })
  })

  return { width, height, pos }
}

export default function GraphView({
  nodes,
  edges,
  selectedId,
  onSelect,
  activeTraceIds = [],
}: {
  nodes: GraphNode[]
  edges: GraphEdge[]
  selectedId: string | null
  onSelect: (id: string) => void
  activeTraceIds?: string[]
}) {
  const [zoom, setZoom] = useState(1)
  const markerId = useId().replace(/:/g, '')
  const activeMarkerId = `${markerId}-active`
  const links = visibleEdges(nodes, edges)
  const { width, height, pos } = layout(nodes, links)
  const nodeById = new Map(nodes.map((n) => [n.id, n]))
  const traceIndex = new Map(activeTraceIds.map((id, idx) => [id, idx + 1]))

  // Track outgoing edge index per source so condition branches can be labeled Yes / No
  const outgoingCounts = new Map<string, number>()

  return (
    <div className="relative overflow-auto rounded-xl border border-slate-200 bg-slate-50/70 min-h-[58vh] max-h-[76vh] bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:20px_20px]">
      <div className="sticky top-2 left-2 z-20 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white/95 px-2 py-1 shadow-sm m-2">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.15).toFixed(2))))}
          className="p-1 rounded hover:bg-slate-100 text-slate-700"
          aria-label="Zoom out"
        >
          <ZoomOut className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom(1)}
          className="px-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded py-0.5"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))))}
          className="p-1 rounded hover:bg-slate-100 text-slate-700"
          aria-label="Zoom in"
        >
          <ZoomIn className="h-4 w-4" />
        </button>
      </div>
      <div
        className="relative mx-auto origin-top-left"
        style={{ width: width * zoom, height: height * zoom }}
      >
        <div
          className="relative origin-top-left"
          style={{ width, height, transform: `scale(${zoom})` }}
        >
        <svg className="absolute inset-0" width={width} height={height} aria-hidden="true">
          <defs>
            <marker id={markerId} markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
              <path d="M0,0 L7,3 L0,6 Z" fill="#64748b" />
            </marker>
            <marker id={activeMarkerId} markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
              <path d="M0,0 L7,3 L0,6 Z" fill="#10b981" />
            </marker>
          </defs>
          {links.map((edge) => {
            const from = pos.get(edge.source)
            const to = pos.get(edge.target)
            if (!from || !to) return null

            const branchIdx = outgoingCounts.get(edge.source) || 0
            outgoingCounts.set(edge.source, branchIdx + 1)
            const sourceNode = nodeById.get(edge.source)
            const isCondition = sourceNode?.type === 'condition'
            const branchKind = edge.branch === 'no' || edge.branch === 'yes'
              ? edge.branch
              : branchIdx === 0 ? 'yes' : 'no'
            const branchMeaning = branchKind === 'yes'
              ? sourceNode?.data.yes_label
              : sourceNode?.data.no_label
            const branchLabel = isCondition
              ? `${branchKind === 'yes' ? 'Yes' : 'No'}${branchMeaning ? ` · ${branchMeaning}` : ''}`
              : ''
            const branchWidth = Math.max(36, Math.min(160, branchLabel.length * 5.8 + 18))

            const sStep = traceIndex.get(edge.source)
            const tStep = traceIndex.get(edge.target)
            const isActiveEdge = Boolean(sStep && tStep && tStep === sStep + 1)

            const x1 = from.x + NODE_W / 2
            const y1 = from.y + NODE_H
            const x2 = to.x + NODE_W / 2
            const y2 = to.y
            const isBackLoop = y2 <= y1
            const mid = (y1 + y2) / 2
            const lx = (x1 + x2) / 2
            const ly = mid - 6
            const loopOutX = Math.max(x1, x2) + NODE_W * 0.75
            const pathD = isBackLoop
              ? `M ${x1} ${y1} C ${loopOutX} ${y1 + 40}, ${loopOutX} ${y2 - 40}, ${x2} ${y2}`
              : `M ${x1} ${y1} C ${x1} ${mid}, ${x2} ${mid}, ${x2} ${y2}`

            return (
              <g key={`${edge.source}-${edge.target}-${branchIdx}`}>
                <path
                  d={pathD}
                  fill="none"
                  stroke={isActiveEdge ? '#10b981' : isBackLoop ? '#94a3b8' : '#64748b'}
                  strokeWidth={isActiveEdge ? '3' : isBackLoop ? '1.5' : '2'}
                  strokeDasharray={isBackLoop ? '5 4' : undefined}
                  markerEnd={`url(#${isActiveEdge ? activeMarkerId : markerId})`}
                />
                {branchLabel && (
                  <g>
                    <rect
                      x={lx - branchWidth / 2}
                      y={ly - 10}
                      width={branchWidth}
                      height="18"
                      rx="9"
                      fill={branchKind === 'yes' ? '#dcfce7' : '#fee2e2'}
                      stroke={branchKind === 'yes' ? '#86efac' : '#fca5a5'}
                    />
                    <text
                      x={lx}
                      y={ly + 3}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="600"
                      fill={branchKind === 'yes' ? '#166534' : '#991b1b'}
                    >
                      {branchLabel}
                    </text>
                  </g>
                )}
              </g>
            )
          })}
        </svg>
        {nodes.map((node) => {
          const point = pos.get(node.id)
          if (!point) return null
          const style = styles[node.type] || styles.action
          const Icon = style.Icon
          const detail = node.data.message || node.data.condition || node.data.label || node.type
          const selected = selectedId === node.id
          const stepNum = traceIndex.get(node.id)
          return (
            <button
              key={node.id}
              type="button"
              onClick={() => onSelect(node.id)}
              className={`absolute text-left rounded-xl border-2 bg-white px-3.5 py-3 shadow-sm transition-all hover:shadow-md ${
                selected
                  ? 'border-blue-500 ring-2 ring-blue-200'
                  : stepNum
                    ? 'border-emerald-500 ring-2 ring-emerald-200'
                    : style.ring
              }`}
              style={{ left: point.x, top: point.y, width: NODE_W, height: NODE_H }}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 min-w-0">
                  <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${style.chip}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 truncate">
                    {node.type}
                    {node.type === 'condition' && node.data.condition_mode ? ` · ${node.data.condition_mode}` : ''}
                    {node.type === 'agent' && node.data.agent_type ? ` · ${node.data.agent_type.replace('_', ' ')}` : ''}
                  </span>
                </span>
                {stepNum && (
                  <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 px-1.5 text-[11px] font-bold text-white">
                    {stepNum}
                  </span>
                )}
              </span>
              <span className="mt-1.5 block text-sm font-medium text-slate-900 truncate">{detail}</span>
            </button>
          )
        })}
        </div>
      </div>
    </div>
  )
}
