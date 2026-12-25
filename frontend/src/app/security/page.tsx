import type { Metadata } from 'next'
import LegalShell from '@/components/LegalShell'

export const metadata: Metadata = {
  title: 'Security',
  description: 'Security architecture, Parent Agent guardrails, and transport encryption on IntraFlow.',
  alternates: { canonical: '/security' },
  openGraph: {
    title: 'Security | IntraFlow',
    description: 'Security architecture, Parent Agent guardrails, and transport encryption on IntraFlow.',
    url: 'https://intraflow.in/security',
  },
  robots: { index: true, follow: true },
}

export default function SecurityPage() {
  return (
    <LegalShell
      title="Security & Guardrails"
      subtitle="How IntraFlow protects tenant workspaces, customer conversations, and connected MCP tools."
    >
      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">1. Transport & Edge Protection</h2>
        <p>
          All traffic to <strong>intraflow.in</strong>, <strong>api.intraflow.in</strong>, and MCP endpoints is encrypted in transit using TLS 1.3 via Cloudflare Zero Trust Tunnels.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">2. Parent Agent 5-Stage Guardrails</h2>
        <p>
          Every inbound and outbound message passes through IntraFlow&apos;s Parent Agent supervision layer—enforcing safety checks, content filtering, workspace scope boundaries, and per-user rate limiting before workflows or tools execute.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">3. Confirmation-Bound Writes</h2>
        <p>
          Sensitive write actions on connected Client MCP servers (such as creating draft credit carts) require explicit user confirmation and SHA-256 argument-bound signed JWTs.
        </p>
      </section>
    </LegalShell>
  )
}
