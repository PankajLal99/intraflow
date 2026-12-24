import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/dashboard/', '/admin/', '/login', '/signup', '/choose-plan', '/onboarding'],
    },
    sitemap: 'https://intraflow.in/sitemap.xml',
  }
}
