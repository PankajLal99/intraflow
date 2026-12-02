import type { MetadataRoute } from 'next'

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date()
  return [
    { url: 'https://intraflow.in/', lastModified: now, changeFrequency: 'weekly', priority: 1 },
    { url: 'https://intraflow.in/login', lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: 'https://intraflow.in/signup', lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
    { url: 'https://intraflow.in/privacy-policy', lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: 'https://intraflow.in/data-policy', lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: 'https://intraflow.in/terms', lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: 'https://intraflow.in/security', lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
  ]
}
