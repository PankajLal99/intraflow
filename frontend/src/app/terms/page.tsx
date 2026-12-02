import type { Metadata } from 'next'
import LegalShell from '@/components/LegalShell'

export const metadata: Metadata = {
  title: 'Terms & Conditions',
  description: 'Terms of service governing the use of the IntraFlow WhatsApp automation platform.',
}

export default function TermsPage() {
  return (
    <LegalShell
      title="Terms & Conditions"
      subtitle="Terms governing access to and use of the IntraFlow platform."
    >
      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">1. Acceptance of Terms</h2>
        <p>
          By accessing or using IntraFlow (<strong>https://intraflow.in</strong>), operated by Intra Techno Solutions Private Limited, you agree to be bound by these Terms & Conditions and all applicable Meta WhatsApp Business Platform policies.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">2. Acceptable Use & Messaging Compliance</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>You must obtain valid customer opt-in before initiating WhatsApp template or promotional messages.</li>
          <li>You may not use IntraFlow for unsolicited spam, unlawful content, or deceptive automation.</li>
          <li>You are responsible for keeping your Meta WhatsApp tokens, API keys, and Client MCP secrets secure.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">3. Service Availability & Liability</h2>
        <p>
          IntraFlow integrates with third-party services including Meta Cloud API and external AI/MCP endpoints. While we strive for high availability, we are not liable for upstream outages, Meta template rejections, or rate limits imposed by third-party providers.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">4. Contact</h2>
        <p>
          Questions regarding these Terms may be directed to{' '}
          <a href="mailto:info@intratechnosolutions.com" className="text-emerald-700 underline">
            info@intratechnosolutions.com
          </a>.
        </p>
      </section>
    </LegalShell>
  )
}
