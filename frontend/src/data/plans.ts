export interface IntraFlowPlan {
  id: 'starter' | 'professional'
  name: string
  price: string
  originalPrice: string
  period: string
  badge: string
  description: string
  includedMessages: string
  workflowLimit: string
  features: string[]
  ctaLabel: string
  ctaHref: string
  highlighted: boolean
}

export const INTRAFLOW_PLANS: IntraFlowPlan[] = [
  {
    id: 'starter',
    name: 'Starter',
    price: '₹0',
    originalPrice: '₹999',
    period: '/ month',
    badge: 'Free during launch',
    description: 'For one team validating its first OpenWA WhatsApp workflow.',
    includedMessages: '50 live messages + 100 extra / month',
    workflowLimit: '2 active or draft workflows',
    features: [
      '2 active or draft workflows',
      '50 live messages + 100 additional messages',
      'Business-context onboarding & Custom AI Builder',
      'Sample workflows, OpenWA QR & live simulator',
    ],
    ctaLabel: 'Start with Starter',
    ctaHref: '/signup?plan=starter',
    highlighted: false,
  },
  {
    id: 'professional',
    name: 'Professional',
    price: '₹0',
    originalPrice: '₹3,999',
    period: '/ month',
    badge: 'Most popular · Free during launch',
    description: 'For teams operating multiple customer journeys and MCP tools.',
    includedMessages: '50 live messages + 100 extra / month',
    workflowLimit: 'Unlimited workflows',
    features: [
      'Unlimited workflows',
      '50 live messages + 100 additional messages',
      'ChatGPT & Gemini OAuth MCP, AI agents & groups',
      'Visual builder, blocked keywords & execution traces',
    ],
    ctaLabel: 'Get Started',
    ctaHref: '/signup?plan=professional',
    highlighted: true,
  },
]

export const MCP_SERVER_URL = 'https://mcp.intraflow.in/mcp'
export const MCP_SAMPLE_PROMPT =
  'Check my IntraFlow progress with get_workspace_progress, update my business context and blocked keywords, check my OpenWA session, and build & test my first WhatsApp workflow.'
