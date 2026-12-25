import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Interactive OpenWA & ChatGPT / Gemini MCP Demo',
  description:
    'Test OpenWA WhatsApp workflows live and preview how ChatGPT and Gemini build, test, and configure IntraFlow workspaces via OAuth 2.1 MCP.',
  alternates: { canonical: '/demo' },
  openGraph: {
    title: 'Interactive OpenWA & ChatGPT / Gemini MCP Demo | IntraFlow',
    description:
      'Run sample OpenWA WhatsApp turns and see ChatGPT & Gemini build automated workflows via OAuth MCP.',
    url: 'https://intraflow.in/demo',
  },
  robots: { index: true, follow: true },
}

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return children
}
