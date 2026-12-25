import { ImageResponse } from 'next/og'

export const runtime = 'edge'
export const alt = 'IntraFlow — OpenWA WhatsApp Automation & AI MCP Workflows'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#09090b',
          color: '#ffffff',
          padding: '64px',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '10px',
              backgroundColor: '#059669',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '22px',
              fontWeight: 700,
            }}
          >
            IF
          </div>
          <span style={{ fontSize: '28px', fontWeight: 700 }}>IntraFlow</span>
          <span
            style={{
              marginLeft: '16px',
              padding: '6px 14px',
              borderRadius: '999px',
              backgroundColor: 'rgba(16, 185, 129, 0.15)',
              color: '#6ee7b7',
              fontSize: '18px',
              fontWeight: 600,
            }}
          >
            OpenWA + ChatGPT & Gemini MCP
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', maxWidth: '960px' }}>
          <div style={{ fontSize: '58px', fontWeight: 700, lineHeight: 1.1 }}>
            Turn WhatsApp conversations into workflows you can see, test, and control.
          </div>
          <div style={{ fontSize: '24px', color: '#cbd5e1', lineHeight: 1.4 }}>
            Pair WhatsApp with OpenWA, test every Yes/No branch in draft mode, and inspect every execution trace before going live.
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderTop: '1px solid rgba(255,255,255,0.14)',
            paddingTop: '24px',
            fontSize: '20px',
            color: '#94a3b8',
          }}
        >
          <span>intraflow.in</span>
          <span style={{ color: '#6ee7b7', fontWeight: 600 }}>Free during launch · 50 + 100 live messages/mo</span>
        </div>
      </div>
    ),
    size
  )
}
