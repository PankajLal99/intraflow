import type { Metadata } from 'next'
import LegalShell from '@/components/LegalShell'

export const metadata: Metadata = {
  title: 'Data Policy & Deletion',
  description: 'IntraFlow data isolation, retention, OpenWA WhatsApp data handling, and deletion instructions.',
  alternates: { canonical: '/data-policy' },
  openGraph: {
    title: 'Data Policy & Deletion | IntraFlow',
    description: 'IntraFlow multi-tenant data isolation, retention, and deletion instructions.',
    url: 'https://intraflow.in/data-policy',
  },
  robots: { index: true, follow: true },
}

export default function DataPolicyPage() {
  return (
    <LegalShell
      title="Data Policy & Data Deletion"
      subtitle="Multi-tenant data isolation, retention controls, and how to request data deletion."
    >
      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">1. Multi-Tenant Data Isolation</h2>
        <p>
          Each organization on IntraFlow operates in an isolated tenant workspace identified by a unique tenant UUID. Workflows, WhatsApp sessions, customer contacts, message histories, and Client MCP credentials are scoped strictly to their owning tenant.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">2. Client MCP & External Data Access</h2>
        <p>
          When a workspace connects an external MCP server (such as Inventory Manager MCP), IntraFlow issues short-lived, scope-limited HS256 context tokens (expiring within 300 seconds) bound to verified sender identity and workspace permissions. Upstream API tokens are never exposed to end-users.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">3. WhatsApp Media & Attachments</h2>
        <p>
          Files and images uploaded in the IntraFlow Conversations inbox are stored privately per tenant and transmitted through the configured OpenWA session when sent to an active recipient.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">4. Requesting Data Deletion</h2>
        <p>
          Customers or workspace administrators can request deletion of conversation logs, WhatsApp phone records, or entire workspace data at any time by emailing{' '}
          <a href="mailto:info@intratechnosolutions.com" className="text-emerald-700 underline">
            info@intratechnosolutions.com
          </a>{' '}
          with the subject <em>&ldquo;IntraFlow Data Deletion Request&rdquo;</em> and the registered phone number or workspace email. Verified requests are processed within 7 business days.
        </p>
      </section>
    </LegalShell>
  )
}
