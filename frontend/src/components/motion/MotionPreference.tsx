'use client'

import { MotionConfig } from 'motion/react'

/** Enforces OS prefers-reduced-motion across all Motion for React components. */
export function MotionPreference({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>
}
