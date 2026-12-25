import type { MetadataRoute } from 'next'

const PRIVATE_PATHS = [
  '/dashboard/',
  '/admin/',
  '/oauth/',
  '/login',
  '/signup',
  '/choose-plan',
  '/onboarding',
]

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: PRIVATE_PATHS,
      },
      {
        userAgent: ['GPTBot', 'ChatGPT-User', 'OAI-SearchBot', 'Google-Extended', 'Googlebot'],
        allow: ['/', '/llms.txt', '/llms-full.txt', '/demo', '/tutorial', '/openwa-whatsapp-automation', '/dental-clinic-whatsapp-automation', '/whatsapp-automation-pricing-india'],
        disallow: PRIVATE_PATHS,
      },
    ],
    sitemap: 'https://intraflow.in/sitemap.xml',
  }
}
