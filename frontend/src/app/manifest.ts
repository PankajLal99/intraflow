import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'IntraFlow — OpenWA WhatsApp Automation',
    short_name: 'IntraFlow',
    description:
      'OpenWA WhatsApp automation with ChatGPT & Gemini OAuth MCP workflows, branch testing, and execution traces.',
    start_url: '/',
    display: 'standalone',
    background_color: '#09090b',
    theme_color: '#059669',
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
      {
        src: '/favicon.ico',
        sizes: '32x32',
        type: 'image/x-icon',
      },
    ],
  }
}
