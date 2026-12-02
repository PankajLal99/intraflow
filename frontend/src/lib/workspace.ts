export const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

export type TenantSession = {
  id?: string
  name?: string
  plan?: string
  plan_label?: string
  use_case?: string | null
  use_case_name?: string | null
  status?: string
  impersonated_by?: string | null
}

export function nextWorkspacePath(tenant?: TenantSession | null) {
  if (!tenant?.plan || tenant.plan === 'free') return '/choose-plan'
  if (!tenant.use_case) return '/onboarding'
  return '/dashboard'
}

export function planLabel(tenant?: { plan?: string; plan_label?: string } | null) {
  if (tenant?.plan_label) return tenant.plan_label
  if (tenant?.plan === 'business') return 'Professional'
  if (tenant?.plan === 'starter') return 'Starter'
  if (tenant?.plan === 'enterprise') return 'Enterprise'
  return 'Free'
}

export function limitLabel(value: number | null | undefined) {
  if (value === null || value === undefined) return 'Unlimited'
  return String(value)
}

export function storeCustomerSession(
  data: { access_token: string; user: unknown; tenant: TenantSession },
  impersonating = false,
) {
  localStorage.setItem('token', data.access_token)
  localStorage.setItem('user', JSON.stringify(data.user))
  localStorage.setItem('tenant', JSON.stringify(data.tenant))
  if (impersonating || data.tenant?.impersonated_by) {
    localStorage.setItem('impersonating', '1')
  } else {
    localStorage.removeItem('impersonating')
    localStorage.removeItem('platform_token')
    localStorage.removeItem('platform_admin')
  }
}
