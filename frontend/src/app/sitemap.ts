import type { MetadataRoute } from 'next'

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date()
  return [
    { url: 'https://intraflow.in/', lastModified: now, changeFrequency: 'weekly', priority: 1 },
    { url: 'https://intraflow.in/login', lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: 'https://intraflow.in/signup', lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
  ]
}
