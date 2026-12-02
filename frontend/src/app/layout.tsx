import './globals.css'
import type { Metadata } from 'next'
import { Inter } from 'next/font/google'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  metadataBase: new URL('https://intraflow.in'),
  title: {
    default: 'IntraFlow — AI-Powered WhatsApp Business Workflows & Multi-Agent Automation',
    template: '%s | IntraFlow',
  },
  description:
    'Build, deploy, and monitor AI-powered WhatsApp Business workflows, Meta templates, live agent orchestration, and MCP-connected customer automation.',
  keywords: [
    'IntraFlow',
    'WhatsApp Business automation',
    'WhatsApp AI agent',
    'Meta Cloud API',
    'workflow builder',
    'MCP agent platform',
    'customer support automation',
  ],
  authors: [{ name: 'Intra Techno Solutions', url: 'https://intraflow.in' }],
  creator: 'IntraFlow',
  publisher: 'Intra Techno Solutions',
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '32x32', type: 'image/x-icon' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    shortcut: '/favicon.ico',
    apple: '/icon.svg',
  },
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: 'https://intraflow.in',
    siteName: 'IntraFlow',
    title: 'IntraFlow — AI-Powered WhatsApp Business Workflows & Multi-Agent Automation',
    description:
      'Multi-tenant WhatsApp Business automation with Parent Agent guardrails, visual workflow builder, Meta templates, and live MCP tool integration.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'IntraFlow — AI-Powered WhatsApp Business Automation',
    description:
      'Automate WhatsApp support, catalog inquiries, and order workflows with AI agents and MCP.',
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className={inter.className}>{children}</body>
    </html>
  )
}
