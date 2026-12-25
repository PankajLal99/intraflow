import { Play } from 'lucide-react'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { PageContainer } from '@/components/layout/PageContainer'
import { MotionPreference } from '@/components/motion/MotionPreference'
import { InteractiveDemoSimulator } from '@/components/product/InteractiveDemoSimulator'

export default function DemoPage() {
  return (
    <MotionPreference>
      <div className="flex min-h-screen flex-col bg-zinc-950 text-white">
        <SiteHeader variant="dark" />

        <main className="flex-1 py-12 sm:py-16">
          <PageContainer>
            <div className="max-w-3xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Interactive OpenWA &amp; AI MCP Demo
              </span>
              <h1 className="mt-5 text-4xl font-semibold tracking-tight sm:text-5xl">
                Test OpenWA workflows &amp; ChatGPT / Gemini MCP live.
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
                Try sample WhatsApp messages below, watch the execution trace step-by-step, or preview how ChatGPT &amp; Gemini build OpenWA workflows once you register.
              </p>
            </div>

            <div className="mt-10">
              <InteractiveDemoSimulator />
            </div>
          </PageContainer>
        </main>

        <SiteFooter />
      </div>
    </MotionPreference>
  )
}
