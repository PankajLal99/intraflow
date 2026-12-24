import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Create an OpenWA WhatsApp Automation Workspace',
  description: 'Choose a plan and create an IntraFlow workspace for OpenWA WhatsApp workflows.',
  alternates: { canonical: '/signup' },
  robots: { index: false, follow: true },
}

export default function SignupLayout({ children }: { children: React.ReactNode }) {
  return children
}
