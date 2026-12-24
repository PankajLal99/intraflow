import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'OpenWA WhatsApp Automation Tutorial',
  description: 'Step-by-step tutorial for pairing WhatsApp, building and testing OpenWA workflows, and activating safe replies.',
  alternates: { canonical: '/tutorial' },
  robots: { index: true, follow: true },
}

export default function TutorialLayout({ children }: { children: React.ReactNode }) {
  return children
}
