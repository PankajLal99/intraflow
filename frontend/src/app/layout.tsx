import './globals.css'
import type { Metadata } from 'next'
import { Inter } from 'next/font/google'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  metadataBase: new URL('https://intraflow.in'),
  title: {
    default: 'OpenWA WhatsApp Automation + ChatGPT & Gemini MCP Workflows | IntraFlow',
    template: '%s | IntraFlow',
  },
  description:
    'Automate your paired WhatsApp account with OpenWA, connect ChatGPT & Gemini via OAuth MCP to build AI workflows automatically, and test every branch before going live.',
  keywords: [
    'IntraFlow',
    'OpenWA WhatsApp automation',
    'ChatGPT WhatsApp MCP',
    'Gemini WhatsApp MCP',
    'IntraFlow MCP OAuth',
    'connect ChatGPT to WhatsApp',
    'connect Gemini to WhatsApp',
    'WhatsApp workflow builder',
    'WhatsApp automation India',
    'WhatsApp AI workflow',
    'OpenWA automation software',
  ],
  alternates: {
    canonical: '/',
  },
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
    title: 'OpenWA WhatsApp Automation + ChatGPT & Gemini MCP | IntraFlow',
    description:
      'Pair WhatsApp with OpenWA, build and test AI workflows, then monitor every reply and delivery from one workspace.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'OpenWA WhatsApp Automation + ChatGPT & Gemini MCP | IntraFlow',
    description:
      'OpenWA pairing, plain-English WhatsApp workflows, live branch testing, and free launch access.',
  },
}

const organizationSchema = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'IntraFlow',
  legalName: 'Intra Techno Solutions Private Limited',
  url: 'https://intraflow.in',
  email: 'info@intratechnosolutions.com',
  logo: 'https://intraflow.in/icon.svg',
}

const websiteSchema = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'IntraFlow',
  url: 'https://intraflow.in',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}
        />
        {children}
      </body>
    </html>
  )
}
