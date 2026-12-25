import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'OpenWA & ChatGPT / Gemini MCP Tutorial',
  description:
    'Step-by-step guide: register your IntraFlow workspace, pair WhatsApp via OpenWA QR, connect ChatGPT or Gemini via OAuth MCP, and test workflows safely.',
  alternates: { canonical: '/tutorial' },
  openGraph: {
    title: 'OpenWA & ChatGPT / Gemini MCP Tutorial | IntraFlow',
    description:
      'Go from blank workspace to a tested OpenWA WhatsApp workflow powered by ChatGPT or Gemini MCP.',
    url: 'https://intraflow.in/tutorial',
  },
  robots: { index: true, follow: true },
}

export default function TutorialLayout({ children }: { children: React.ReactNode }) {
  return children
}
