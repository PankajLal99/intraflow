import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'OpenWA WhatsApp Automation Demo',
  description: 'See a paired WhatsApp message move through an AI-assisted OpenWA workflow, branch trace, and reply.',
  alternates: { canonical: '/demo' },
  robots: { index: true, follow: true },
}

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return children
}
