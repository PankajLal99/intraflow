'use client'

import { motion } from 'motion/react'

interface WorkflowPathProps {
  d: string
  active?: boolean
  viewBox?: string
  className?: string
  strokeColor?: string
}

/** Progressive SVG connector path with subtle animated flow pulse when active. */
export function WorkflowPath({
  d,
  active = true,
  viewBox = '0 0 220 64',
  className = 'h-16 w-full overflow-visible',
  strokeColor = '#10b981',
}: WorkflowPathProps) {
  return (
    <svg viewBox={viewBox} className={className} aria-hidden="true" fill="none">
      <path d={d} stroke="#cbd5e1" strokeOpacity={0.45} strokeWidth={2} strokeDasharray="4 4" />
      <motion.path
        d={d}
        stroke={active ? strokeColor : '#64748b'}
        strokeWidth={2.5}
        strokeLinecap="round"
        initial={{ pathLength: 0, opacity: 0.25 }}
        whileInView={{ pathLength: active ? 1 : 0.35, opacity: active ? 1 : 0.35 }}
        viewport={{ once: true, amount: 0.4 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      />
      {active && (
        <motion.path
          d={d}
          stroke="#ffffff"
          strokeOpacity={0.55}
          strokeWidth={2}
          strokeLinecap="round"
          strokeDasharray="6 18"
          animate={{ strokeDashoffset: [24, 0] }}
          transition={{ duration: 1.4, repeat: Infinity, ease: 'linear' }}
        />
      )}
    </svg>
  )
}
