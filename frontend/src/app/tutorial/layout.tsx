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

const howToSchema = {
  '@context': 'https://schema.org',
  '@type': 'HowTo',
  name: 'How to launch OpenWA WhatsApp automation with ChatGPT & Gemini MCP',
  description:
    'Three-step onboarding guide to create an IntraFlow workspace, connect ChatGPT or Gemini via OAuth 2.1 PKCE MCP, and pair OpenWA.',
  step: [
    {
      '@type': 'HowToStep',
      position: 1,
      name: 'Create and shape the workspace',
      text: 'Create an IntraFlow account, choose Starter or Professional, and select a use case or Custom AI Builder.',
    },
    {
      '@type': 'HowToStep',
      position: 2,
      name: 'Connect ChatGPT or Gemini via OAuth MCP & test',
      text: 'Add https://mcp.intraflow.in/mcp, complete OAuth 2.1 PKCE consent, and run test_workflow and simulate_whatsapp safely.',
    },
    {
      '@type': 'HowToStep',
      position: 3,
      name: 'Pair OpenWA & go live',
      text: 'Scan the OpenWA WhatsApp QR code in Settings, activate your approved workflow, and monitor deliveries.',
    },
  ],
}

export default function TutorialLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(howToSchema) }}
      />
      {children}
    </>
  )
}
