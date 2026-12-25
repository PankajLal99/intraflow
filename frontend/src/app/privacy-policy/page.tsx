import type { Metadata } from 'next'
import LegalShell from '@/components/LegalShell'

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'How IntraFlow collects, processes, and protects WhatsApp Business and workspace data.',
  alternates: { canonical: '/privacy-policy' },
  openGraph: {
    title: 'Privacy Policy | IntraFlow',
    description: 'How IntraFlow collects, processes, and protects WhatsApp Business and workspace data.',
    url: 'https://intraflow.in/privacy-policy',
  },
  robots: { index: true, follow: true },
}

export default function PrivacyPolicyPage() {
  return (
    <LegalShell
      title="Privacy Policy"
      subtitle="How IntraFlow and Intra Techno Solutions Private Limited collect, use, and safeguard information."
    >
      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">1. Information We Collect</h2>
        <p>
          When you use IntraFlow (<strong>https://intraflow.in</strong>) or connect a WhatsApp account through OpenWA, we process:
        </p>
        <ul className="list-disc pl-5 space-y-1">
          <li><strong>Account & Workspace Information</strong>: Business name, email address, phone number IDs, and configured workflow definitions.</li>
          <li><strong>WhatsApp Messaging Data</strong>: Inbound and outbound message contents, sender phone numbers, WhatsApp profile names, timestamps, and media attachments (images, PDFs) routed through your workspace.</li>
          <li><strong>Operational Telemetry</strong>: Workflow execution traces, condition evaluation logs, and error diagnostics used to render the Live Operations & Analytics dashboard.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">2. How We Use Information</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>Deliver automated OpenWA WhatsApp replies, messages, interactive workflows, and media attachments on your behalf.</li>
          <li>Enforce Parent Agent safety, scope, and customer verification guardrails.</li>
          <li>Invoke authorized external APIs or Client MCP servers configured by your workspace administrator.</li>
          <li>Provide live inbox syncing, notifications, and glass-box analytics to authorized workspace members.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">3. Data Sharing & Third-Party Processors</h2>
        <p>
          We do not sell your personal or customer data. Data is shared only with infrastructure and messaging providers required to operate your workflows—specifically the OpenWA gateway, your configured LLM provider, and any external APIs explicitly connected by your workspace admin.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">4. Retention & Contact</h2>
        <p>
          We retain workspace and conversation records only for as long as your workspace remains active or as required by law. For privacy inquiries or deletion requests, contact{' '}
          <a href="mailto:info@intratechnosolutions.com" className="text-emerald-700 underline">
            info@intratechnosolutions.com
          </a>.
        </p>
      </section>
      <section id="honest-pricing" className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">5. Honest Pricing &amp; Usage Allocation</h2>
        <p className="text-sm text-slate-600">
          IntraFlow is currently free during launch. Plan allowances limit monthly use and may support future paid pricing:
        </p>
        <ul className="list-disc pl-5 space-y-1 text-sm text-slate-600">
          <li><strong>~35% WhatsApp Gateway &amp; Message Delivery</strong>: Dedicated WhatsApp session routing, media/PDF delivery, and queue reliability.</li>
          <li><strong>~35% Cloud Server, Rendering &amp; Infrastructure</strong>: Always-on servers, automated bill/ledger rendering, databases, and backups.</li>
          <li><strong>~30% Platform Engineering &amp; Support</strong>: Security updates, AI workflow orchestration, monitoring, and support.</li>
        </ul>
      </section>
    </LegalShell>
  )
}
