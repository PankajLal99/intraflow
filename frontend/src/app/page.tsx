'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { 
  MessageSquare, Zap, Shield, BarChart3, Bot, 
  Workflow, CheckCircle2, ArrowRight,
  Users, TrendingUp, Menu, X, Sparkles, Lock, PlugZap, Copy, Check
} from 'lucide-react'
import { MotionReveal } from '@/components/MotionReveal'
import { ChatGPTLogo, GeminiLogo } from '@/components/AiBrandLogos'

export default function LandingPage() {
  const productSchema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'IntraFlow',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    description: 'OpenWA WhatsApp automation with ChatGPT & Gemini MCP OAuth auto-connect, visual AI workflows, branch testing, and delivery traces.',
    url: 'https://intraflow.in',
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'INR',
      priceSpecification: { '@type': 'UnitPriceSpecification', unitText: 'month' },
    },
  }
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: 'How do I connect ChatGPT or Gemini to IntraFlow MCP?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Register an IntraFlow workspace first, then add https://mcp.intraflow.in/mcp in ChatGPT Connectors or Gemini MCP. Complete OAuth 2.1 PKCE consent using a matching email or your IntraFlow login ID and password.',
        },
      },
      {
        '@type': 'Question',
        name: 'Can ChatGPT or Gemini configure my OpenWA workflows and business guardrails?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Yes. Once authorized, ChatGPT and Gemini can check workspace progress, update business context and blocked keywords, pair OpenWA sessions, create multi-turn workflows, and run safe tests.',
        },
      },
      {
        '@type': 'Question',
        name: 'Is OpenWA WhatsApp automation free during launch?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Yes. Starter and Professional plans are ₹0 during launch with 50 included live messages plus 100 extra messages per month. Test and simulator runs do not count.',
        },
      },
    ],
  }
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [copiedMcp, setCopiedMcp] = useState(false)

  const copyMcpUrl = () => {
    navigator.clipboard?.writeText('https://mcp.intraflow.in/mcp')
    setCopiedMcp(true)
    setTimeout(() => setCopiedMcp(false), 1800)
  }

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 50)
    }
    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  const features = [
    {
      icon: Bot,
      title: 'AI-assisted routing',
      description: 'Describe Yes and No conditions in plain English, preview the branch, then test the exact trace.',
      color: 'from-blue-500 to-cyan-500'
    },
    {
      icon: Workflow,
      title: 'OpenWA workflow builder',
      description: 'Build trigger, condition, message, action, and API steps without changing WhatsApp code.',
      color: 'from-purple-500 to-pink-500'
    },
    {
      icon: Shield,
      title: 'Business guardrails',
      description: 'Keep replies inside the selected business context before a workflow sends anything.',
      color: 'from-green-500 to-emerald-500'
    },
    {
      icon: BarChart3,
      title: 'Visible execution traces',
      description: 'See every reached step, selected branch, reply, and delivery record.',
      color: 'from-orange-500 to-red-500'
    },
    {
      icon: Users,
      title: 'Separate workspaces',
      description: 'Each customer gets isolated workflows, sessions, chats, groups, and usage.',
      color: 'from-indigo-500 to-blue-500'
    },
    {
      icon: Zap,
      title: 'QR to live messaging',
      description: 'Pair the business WhatsApp through OpenWA, test safely, and activate one workflow.',
      color: 'from-yellow-500 to-orange-500'
    },
    {
      icon: PlugZap,
      title: 'ChatGPT & Gemini MCP OAuth',
      description: 'Connect ChatGPT or Gemini after registration with OAuth 2.1 PKCE to build and test OpenWA workflows automatically.',
      color: 'from-emerald-500 to-teal-500'
    }
  ]

  const stats = [
    { label: 'Visual Builder', value: 'No code', icon: Workflow },
    { label: 'Conversation Guardrails', value: 'Built in', icon: Shield },
    { label: 'Workspace Isolation', value: 'Multi-tenant', icon: Users },
    { label: 'Live Flow Traces', value: 'Step by step', icon: BarChart3 }
  ]

  const pricing = [
    {
      name: 'Starter',
      slug: 'starter',
      price: '₹0',
      originalPrice: '₹999',
      period: '/ month',
      description: 'For one team validating a first WhatsApp workflow',
      features: [
        '2 active or draft workflows',
        '50 live messages + 100 additional messages',
        'Business-context onboarding & Custom AI Builder',
        'Sample workflows, OpenWA QR & live simulator'
      ],
      cta: 'Start with Starter',
      popular: false
    },
    {
      name: 'Professional',
      slug: 'professional',
      price: '₹0',
      originalPrice: '₹3,999',
      period: '/ month',
      description: 'For teams operating multiple customer journeys',
      features: [
        'Unlimited workflows',
        '50 live messages + 100 additional messages',
        'ChatGPT & Gemini OAuth MCP, AI agents & groups',
        'Visual builder, blocked keywords & execution traces'
      ],
      cta: 'Get Started',
      popular: true
    },
  ]

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-blue-50 overflow-x-hidden">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />
      {/* Navigation */}
      <nav className={`fixed top-0 w-full z-50 transition-all duration-300 ${
        scrolled ? 'bg-white/95 backdrop-blur-md shadow-lg' : 'bg-transparent'
      }`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            {/* Logo */}
            <div className="flex items-center space-x-2">
              <div className="bg-gradient-to-r from-blue-600 to-purple-600 p-2 rounded-lg">
                <MessageSquare className="h-6 w-6 text-white" />
              </div>
              <span className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                IntraFlow
              </span>
            </div>

            {/* Desktop Menu */}
            <div className="hidden md:flex items-center space-x-8">
              <a href="#features" className="text-gray-700 hover:text-blue-600 transition">Features</a>
              <a href="#screenshots" className="text-gray-700 hover:text-blue-600 transition">Screenshots</a>
              <a href="#pricing" className="text-gray-700 hover:text-blue-600 transition">Pricing</a>
              <Link href="/tutorial" className="text-gray-700 hover:text-blue-600 transition">Tutorial</Link>
              <Link href="/openwa-whatsapp-automation" className="text-gray-700 hover:text-blue-600 transition">OpenWA</Link>
              <Link href="/login" className="text-gray-700 hover:text-blue-600 transition">
                Login
              </Link>
              <Link 
                href="/#pricing" 
                className="bg-gradient-to-r from-blue-600 to-purple-600 text-white px-6 py-2 rounded-lg hover:shadow-lg transition-all transform hover:scale-105"
              >
                View plans
              </Link>
            </div>

            {/* Mobile Menu Button */}
            <button 
              className="md:hidden"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            >
              {mobileMenuOpen ? <X /> : <Menu />}
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-white border-t">
            <div className="px-4 py-4 space-y-3">
              <a href="#features" className="block text-gray-700 hover:text-blue-600">Features</a>
              <a href="#pricing" className="block text-gray-700 hover:text-blue-600">Pricing</a>
              <Link href="/tutorial" className="block text-gray-700 hover:text-blue-600">Tutorial</Link>
              <Link href="/login" className="block text-gray-700 hover:text-blue-600">Login</Link>
              <Link href="/#pricing" className="block bg-blue-600 text-white px-4 py-2 rounded-lg text-center">
                View plans
              </Link>
            </div>
          </div>
        )}
      </nav>

      {/* Hero Section */}
      <section className="relative pt-32 pb-20 px-4 overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-96 w-[44rem] rounded-full bg-gradient-to-r from-emerald-200/40 via-blue-200/40 to-purple-200/40 blur-3xl" />
        <div className="relative max-w-7xl mx-auto text-center">
          <MotionReveal delayMs={0}>
            <div className="inline-flex items-center gap-2 mb-5 bg-blue-100/90 text-blue-700 px-4 py-2 rounded-full text-sm font-semibold border border-blue-200/80 shadow-sm">
              <span className="relative flex h-2 w-2">
                <span className="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-emerald-500" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600" />
              </span>
              OpenWA WhatsApp Automation ·
              <ChatGPTLogo className="h-4 w-4 text-slate-900" />
              ChatGPT &amp;
              <GeminiLogo className="h-4 w-4" />
              Gemini MCP Ready
            </div>
          </MotionReveal>
          
          <MotionReveal delayMs={80}>
            <h1 className="text-5xl md:text-7xl font-bold text-gray-900 mb-6 leading-tight tracking-tight">
              Pair WhatsApp.
              <span className="animate-gradient-text bg-gradient-to-r from-emerald-500 via-blue-600 to-purple-600 bg-clip-text text-transparent"> Build with ChatGPT &amp; Gemini. </span>
              Go live safely.
            </h1>
          </MotionReveal>
          
          <MotionReveal delayMs={160}>
            <p className="text-xl md:text-2xl text-gray-600 mb-8 max-w-3xl mx-auto">
              Connect your business WhatsApp with OpenWA, link ChatGPT or Gemini via secure OAuth MCP after registration, build automated AI workflows, and test every branch before going live.
            </p>
          </MotionReveal>

          <MotionReveal delayMs={220}>
            <div className="flex flex-col sm:flex-row gap-4 justify-center mb-12">
              <Link 
                href="/signup?plan=starter"
                className="group bg-gradient-to-r from-blue-600 to-purple-600 text-white px-8 py-4 rounded-xl shadow-lg hover:shadow-2xl transition-all duration-300 transform hover:-translate-y-0.5 flex items-center justify-center space-x-2"
              >
                <span className="font-semibold">Create OpenWA workspace</span>
                <ArrowRight className="h-5 w-5 group-hover:translate-x-1 transition-transform" />
              </Link>
              <Link
                href="/demo"
                className="border-2 border-gray-300 bg-white/80 backdrop-blur text-gray-700 px-8 py-4 rounded-xl hover:border-blue-600 hover:text-blue-600 hover:shadow-md transition-all duration-300"
              >
                View 3-minute demo
              </Link>
            </div>
          </MotionReveal>

          {/* Floating Live AI + OpenWA Pipeline Strip */}
          <MotionReveal delayMs={280}>
            <div className="animate-float-slow mx-auto mb-12 max-w-4xl rounded-2xl border border-slate-200/90 bg-white/90 backdrop-blur-md p-4 shadow-xl">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left text-xs">
                <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                  <p className="font-semibold text-emerald-700 flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5" /> 1. ChatGPT / Gemini OAuth
                  </p>
                  <p className="mt-1 text-slate-600">Connects to <span className="font-mono text-slate-800">mcp.intraflow.in/mcp</span> after signup</p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                  <p className="font-semibold text-blue-700 flex items-center gap-1.5">
                    <Workflow className="h-3.5 w-3.5" /> 2. AI Context &amp; Flows
                  </p>
                  <p className="mt-1 text-slate-600">Sets guardrails, blocked keywords &amp; Yes/No branches</p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                  <p className="font-semibold text-purple-700 flex items-center gap-1.5">
                    <MessageSquare className="h-3.5 w-3.5" /> 3. Live OpenWA Replies
                  </p>
                  <p className="mt-1 text-slate-600">Tested step-by-step before activating on WhatsApp</p>
                </div>
              </div>
            </div>
          </MotionReveal>

          {/* Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 sm:gap-8 max-w-4xl mx-auto items-stretch">
            {stats.map((stat, index) => (
              <MotionReveal key={index} delayMs={index * 50} className="h-full">
                <div className="h-full flex flex-col justify-center bg-white p-6 rounded-xl shadow-lg hover:shadow-xl hover:-translate-y-1 transition-all duration-300">
                  <stat.icon className="h-8 w-8 text-blue-600 mx-auto mb-2" />
                  <p className="text-2xl sm:text-3xl font-bold text-gray-900">{stat.value}</p>
                  <p className="text-sm text-gray-600 mt-1">{stat.label}</p>
                </div>
              </MotionReveal>
            ))}
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4">
          <MotionReveal>
            <div className="text-center mb-16">
              <h2 className="text-4xl md:text-5xl font-bold text-gray-900 mb-4">
                Everything runs through your OpenWA session
              </h2>
              <p className="text-xl text-gray-600 max-w-2xl mx-auto">
                One primary path: pair your phone, test the workflow, review the trace, then go live.
              </p>
            </div>
          </MotionReveal>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {features.map((feature, index) => (
              <MotionReveal key={index} delayMs={index * 60}>
                <div 
                  className="h-full group bg-gradient-to-br from-white to-gray-50 p-8 rounded-2xl border border-gray-200 hover:border-transparent hover:shadow-2xl transition-all duration-300 transform hover:-translate-y-2"
                >
                  <div className={`bg-gradient-to-r ${feature.color} p-3 rounded-xl w-fit mb-4 group-hover:scale-110 transition-transform duration-300`}>
                    <feature.icon className="h-6 w-6 text-white" />
                  </div>
                  <h3 className="text-xl font-bold text-gray-900 mb-3">{feature.title}</h3>
                  <p className="text-gray-600">{feature.description}</p>
                </div>
              </MotionReveal>
            ))}
          </div>
        </div>
      </section>

      {/* ChatGPT & Gemini MCP OAuth Section */}
      <section id="mcp-connect" className="py-20 bg-slate-950 text-white">
        <div className="max-w-7xl mx-auto px-4">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3.5 py-1 text-xs font-semibold text-emerald-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  ChatGPT &amp; Gemini MCP Integration
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-white">
                  <ChatGPTLogo className="h-3.5 w-3.5 text-emerald-300" /> ChatGPT
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-white">
                  <GeminiLogo className="h-3.5 w-3.5" /> Gemini
                </span>
              </div>
              <h2 className="mt-4 text-3xl md:text-5xl font-bold leading-tight">
                Connect ChatGPT or Gemini to build OpenWA workflows automatically.
              </h2>
              <p className="mt-4 text-lg text-slate-300">
                After registering your IntraFlow workspace, connect ChatGPT or Gemini in one click using our OAuth 2.1 PKCE-protected MCP server.
              </p>
              <div className="mt-6 space-y-3 text-sm text-slate-200">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Registration required:</strong> Only registered IntraFlow users can authorize AI connectors.</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <Lock className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Safe OAuth 2.1 PKCE verification:</strong> Your ChatGPT / Gemini email should match your IntraFlow email, or sign in with your IntraFlow login ID &amp; password during consent.</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <Workflow className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong>Full OpenWA &amp; AI Docs:</strong> ChatGPT and Gemini read live AI docs, create multi-turn menus, test branches, and inspect OpenWA sessions.</span>
                </div>
              </div>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href="/signup?plan=starter"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition"
                >
                  Register to Connect MCP
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/demo"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-6 py-3.5 text-sm font-semibold text-white hover:bg-white/10 transition"
                >
                  Try Interactive AI Builder Demo
                </Link>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  OAuth MCP Server Link
                </span>
                <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                  PKCE S256 Protected
                </span>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-900 p-2.5 pl-3.5">
                <span className="flex-1 font-mono text-sm text-emerald-300 break-all">
                  https://mcp.intraflow.in/mcp
                </span>
                <button
                  type="button"
                  onClick={copyMcpUrl}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 transition"
                >
                  {copiedMcp ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedMcp ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="text-xs text-slate-400">
                Add this URL in ChatGPT Connectors or Gemini MCP. You will be redirected to <code className="text-slate-200">intraflow.in/oauth/authorize</code> where your registered email or IntraFlow login credentials complete authorization safely.
              </p>
              <div className="rounded-xl border border-white/10 bg-slate-900/70 p-4 space-y-2 text-xs font-mono text-slate-300">
                <p className="text-slate-400"># Example prompt in ChatGPT or Gemini:</p>
                <p className="text-white">&ldquo;Use IntraFlow MCP to check my OpenWA session, build an order-tracking &amp; support workflow, and test it.&rdquo;</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-20 bg-gradient-to-br from-blue-50 to-purple-50">
        <div className="max-w-7xl mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="text-4xl md:text-5xl font-bold text-gray-900 mb-4">
              OpenWA onboarding in three steps
            </h2>
            <p className="text-xl text-gray-600">
              No parallel messaging provider or Meta approval flow to configure.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                step: '01',
                title: 'Pair the business WhatsApp',
                description: 'Scan an OpenWA QR code from Linked Devices and confirm the session is connected.',
                icon: MessageSquare
              },
              {
                step: '02',
                title: 'Build and test the workflow',
                description: 'Write Yes and No conditions in plain English and preview every route.',
                icon: Workflow
              },
              {
                step: '03',
                title: 'Activate and monitor',
                description: 'Set the tested workflow live and watch chats, deliveries, and execution traces.',
                icon: TrendingUp
              }
            ].map((step, index) => (
              <div key={index} className="relative">
                <div className="bg-white p-8 rounded-2xl shadow-lg hover:shadow-xl transition-shadow">
                  <div className="absolute -top-4 -left-4 bg-gradient-to-r from-blue-600 to-purple-600 text-white w-12 h-12 rounded-full flex items-center justify-center font-bold text-lg">
                    {step.step}
                  </div>
                  <step.icon className="h-12 w-12 text-blue-600 mb-4" />
                  <h3 className="text-2xl font-bold text-gray-900 mb-3">{step.title}</h3>
                  <p className="text-gray-600">{step.description}</p>
                </div>
                {index < 2 && (
                  <div className="hidden md:block absolute top-1/2 -right-4 transform -translate-y-1/2">
                    <ArrowRight className="h-8 w-8 text-blue-300" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Product Screenshots Showcase */}
      <section id="screenshots" className="py-20 bg-white border-y border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700 mb-3">
              LIVE PRODUCT PREVIEWS
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 mb-3">
              See IntraFlow in Action
            </h2>
            <p className="text-lg text-gray-600 max-w-2xl mx-auto">
              Product-style previews of the OpenWA inbox, visual workflow builder, and execution trace.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Screenshot 1: WhatsApp Web Inbox */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 shadow-lg overflow-hidden flex flex-col">
              <div className="bg-slate-900 px-4 py-2.5 flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                <span className="ml-2 text-[11px] font-mono text-slate-300">intraflow.in/dashboard/conversations</span>
              </div>
              <div className="p-3 bg-[#efeae2] flex-1 space-y-2.5 text-xs">
                <div className="rounded-lg bg-[#f0f2f5] px-3 py-2 flex items-center justify-between border border-[#d1d7db]">
                  <div className="flex items-center gap-2">
                    <span className="h-6 w-6 rounded-full bg-[#00a884] text-white font-bold text-[10px] flex items-center justify-center">MT</span>
                    <span className="font-semibold text-slate-800">Manish Traders</span>
                  </div>
                  <span className="text-[10px] text-emerald-700 font-medium">● Live 3s</span>
                </div>
                <div className="bg-white rounded-lg rounded-tl-none px-3 py-2 max-w-[85%] shadow-sm text-slate-800">
                  Hi! Do you have biscuits &amp; disposable cups?
                </div>
                <div className="ml-auto bg-[#d9fdd3] rounded-lg rounded-tr-none px-3 py-2 max-w-[88%] shadow-sm text-slate-900 space-y-1">
                  <p className="font-medium">Hi! Welcome to Manish Traders. How can I help?</p>
                  <p className="text-[11px] text-slate-700">1. Product &amp; Stock · 2. Shop Address · 3. Build Cart</p>
                  <p className="text-[10px] text-right text-[#53bdeb] font-semibold">17:42 ✓✓</p>
                </div>
                <div className="ml-auto bg-[#d9fdd3] rounded-lg px-2.5 py-2 max-w-[80%] shadow-sm flex items-center gap-2">
                  <span className="px-1.5 py-1 rounded bg-rose-600 text-white text-[9px] font-bold">PDF</span>
                  <span className="text-[11px] font-medium text-slate-800 truncate">Catalog_Quote.pdf</span>
                </div>
              </div>
              <div className="p-4 bg-white border-t border-slate-200">
                <h3 className="font-bold text-slate-900">WhatsApp Web Inbox</h3>
                <p className="text-xs text-slate-600 mt-1">Unread filters, desktop alerts, inline PDF/image cards, and OpenWA messages.</p>
              </div>
            </div>

            {/* Screenshot 2: Visual Workflow & Client MCP Builder */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 shadow-lg overflow-hidden flex flex-col">
              <div className="bg-slate-900 px-4 py-2.5 flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                <span className="ml-2 text-[11px] font-mono text-slate-300">intraflow.in/dashboard/workflows</span>
              </div>
              <div className="p-4 bg-slate-50 flex-1 flex flex-col justify-center space-y-2 text-xs">
                <div className="rounded-lg border border-emerald-200 bg-white p-2.5 shadow-sm flex items-center justify-between">
                  <span className="font-semibold text-slate-800">1. Incoming WhatsApp</span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">TRIGGER</span>
                </div>
                <div className="text-center text-slate-400 text-[10px]">↓</div>
                <div className="rounded-lg border border-amber-200 bg-white p-2.5 shadow-sm flex items-center justify-between">
                  <span className="font-semibold text-slate-800">2. AI / Regex Condition</span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-amber-50 text-amber-700 font-semibold">ROUTER</span>
                </div>
                <div className="text-center text-slate-400 text-[10px]">↓ yes</div>
                <div className="rounded-lg border border-cyan-200 bg-white p-2.5 shadow-sm flex items-center justify-between">
                  <span className="font-semibold text-slate-800">3. Client MCP: search_products</span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-cyan-50 text-cyan-700 font-semibold">MCP TOOL</span>
                </div>
                <div className="text-center text-slate-400 text-[10px]">↓</div>
                <div className="rounded-lg border border-indigo-200 bg-white p-2.5 shadow-sm flex items-center justify-between">
                  <span className="font-semibold text-slate-800">4. AI Agent + Master Alert</span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold">AGENT</span>
                </div>
              </div>
              <div className="p-4 bg-white border-t border-slate-200">
                <h3 className="font-bold text-slate-900">Visual &amp; MCP Workflow Builder</h3>
                <p className="text-xs text-slate-600 mt-1">Wait-for-reply pausing, AI/regex branching, and plug-and-play Client MCP tools.</p>
              </div>
            </div>

            {/* Screenshot 3: Glass-Box Analytics */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 shadow-lg overflow-hidden flex flex-col">
              <div className="bg-slate-900 px-4 py-2.5 flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                <span className="ml-2 text-[11px] font-mono text-slate-300">intraflow.in/dashboard/analytics</span>
              </div>
              <div className="p-4 bg-white flex-1 space-y-2.5 text-xs">
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-lg border border-slate-200 p-2">
                    <p className="text-[10px] text-slate-500">Messaging</p>
                    <p className="text-base font-bold text-slate-900">24</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-2">
                    <p className="text-[10px] text-slate-500">Agents</p>
                    <p className="text-base font-bold text-emerald-600">5 / 5</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-2">
                    <p className="text-[10px] text-slate-500">Latency</p>
                    <p className="text-base font-bold text-indigo-600">320ms</p>
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
                  <p className="text-[10px] font-bold uppercase text-indigo-700">Agent Glass-Box Inspector</p>
                  <p className="text-[11px] text-slate-700"><strong>In:</strong> &ldquo;Where is ORD-1002?&rdquo;</p>
                  <p className="text-[11px] text-slate-700"><strong>Thought:</strong> Matched regex <code>\bORD-\d+\b</code> → YES</p>
                  <p className="text-[11px] text-emerald-700"><strong>Out:</strong> Order ORD-1002 was delivered yesterday.</p>
                </div>
              </div>
              <div className="p-4 bg-white border-t border-slate-200">
                <h3 className="font-bold text-slate-900">Live execution telemetry</h3>
                <p className="text-xs text-slate-600 mt-1">Inspect every incoming message, AI decision, MCP call, and agent thought in real time.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="text-4xl md:text-5xl font-bold text-gray-900 mb-4">
              Choose the right workspace
            </h2>
            <p className="text-xl text-gray-600">
              Start with the limits you need and grow without rebuilding your workflows.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8 max-w-4xl mx-auto">
            {pricing.map((plan, index) => (
              <div 
                key={index}
                className={`relative bg-white rounded-2xl p-8 transition-all transform hover:scale-105 ${
                  plan.popular 
                    ? 'border-2 border-blue-600 shadow-2xl' 
                    : 'border border-gray-200 hover:border-blue-300'
                }`}
              >
                {plan.popular && (
                  <div className="absolute -top-4 left-1/2 transform -translate-x-1/2 bg-gradient-to-r from-blue-600 to-purple-600 text-white px-4 py-1 rounded-full text-sm font-semibold">
                    Most Popular
                  </div>
                )}
                
                <div className="text-center mb-6">
                  <h3 className="text-2xl font-bold text-gray-900 mb-2">{plan.name}</h3>
                  <p className="text-gray-600 mb-4">{plan.description}</p>
                  <div className="flex items-baseline justify-center gap-2">
                    <span className="text-5xl font-bold text-gray-900">{plan.price}</span>
                    {plan.originalPrice && (
                      <span className="text-lg font-medium text-gray-400 line-through">{plan.originalPrice}</span>
                    )}
                    <span className="text-gray-600">{plan.period}</span>
                  </div>
                  <span className="mt-2 inline-block rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                    Free during launch
                  </span>
                </div>

                <ul className="space-y-4 mb-8">
                  {plan.features.map((feature, fIndex) => (
                    <li key={fIndex} className="flex items-center">
                      <CheckCircle2 className="h-5 w-5 text-green-500 mr-3 flex-shrink-0" />
                      <span className="text-gray-700">{feature}</span>
                    </li>
                  ))}
                </ul>

                <Link
                  href={`/signup?plan=${plan.slug}`}
                  className={`block text-center py-3 rounded-xl font-semibold transition-all ${
                    plan.popular
                      ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white hover:shadow-lg transform hover:scale-105'
                      : 'bg-gray-100 text-gray-900 hover:bg-gray-200'
                  }`}
                >
                  {plan.cta}
                </Link>
              </div>
            ))}
          </div>
          <p className="text-center text-xs text-gray-500 mt-8">
            Free launch period: Starter and Professional plans include the shown allowances with no platform fee or usage charge for now.
          </p>
        </div>
      </section>

      {/* FAQ Section for Users & Search Engines */}
      <section id="faq" className="py-20 bg-slate-50 border-t border-slate-200/70">
        <div className="max-w-4xl mx-auto px-4">
          <MotionReveal>
            <div className="text-center mb-12">
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900">Frequently Asked Questions</h2>
              <p className="mt-2 text-gray-600">Everything about OpenWA pairing, ChatGPT &amp; Gemini OAuth MCP, and launch pricing.</p>
            </div>
          </MotionReveal>
          <div className="space-y-4">
            {faqSchema.mainEntity.map((item, idx) => (
              <MotionReveal key={item.name} delayMs={idx * 70}>
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h3 className="text-base font-bold text-slate-900">{item.name}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{item.acceptedAnswer.text}</p>
                </div>
              </MotionReveal>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600">
        <div className="max-w-4xl mx-auto text-center px-4">
          <h2 className="text-4xl md:text-5xl font-bold text-white mb-6">
            Pair one OpenWA session and test your first route today.
          </h2>
          <p className="text-xl text-blue-100 mb-8">
            Start free during launch, see the included allowance, and change plans inside onboarding.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/signup?plan=starter"
              className="bg-white text-blue-600 px-8 py-4 rounded-xl font-semibold hover:shadow-2xl transition-all transform hover:scale-105"
            >
              Start free
            </Link>
            <Link
              href="/tutorial"
              className="border-2 border-white text-white px-8 py-4 rounded-xl hover:bg-white hover:text-blue-600 transition-all"
            >
              Read the tutorial
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-gray-900 text-white py-12">
        <div className="max-w-7xl mx-auto px-4">
          <div className="grid md:grid-cols-4 gap-8 mb-8">
            <div>
              <div className="flex items-center space-x-2 mb-4">
                <MessageSquare className="h-6 w-6" />
                <span className="text-xl font-bold">IntraFlow</span>
              </div>
              <p className="text-gray-400">
                AI-powered WhatsApp automation for modern businesses
              </p>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Product</h4>
              <ul className="space-y-2 text-gray-400">
                <li><a href="#features" className="hover:text-white transition">Features</a></li>
                <li><a href="#pricing" className="hover:text-white transition">Pricing</a></li>
                <li><Link href="/tutorial" className="hover:text-white transition">Tutorial</Link></li>
                <li><Link href="/demo" className="hover:text-white transition">Guided demo</Link></li>
                <li><Link href="/openwa-whatsapp-automation" className="hover:text-white transition">OpenWA automation</Link></li>
                <li><Link href="/whatsapp-automation-pricing-india" className="hover:text-white transition">India pricing</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Company</h4>
              <ul className="space-y-2 text-gray-400">
                <li><Link href="/#screenshots" className="hover:text-white transition">Product preview</Link></li>
                <li><Link href="/login" className="hover:text-white transition">Sign in</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Legal</h4>
              <ul className="space-y-2 text-gray-400">
                <li><Link href="/privacy-policy" className="hover:text-white transition">Privacy Policy</Link></li>
                <li><Link href="/data-policy" className="hover:text-white transition">Data Policy</Link></li>
                <li><Link href="/terms" className="hover:text-white transition">Terms &amp; Conditions</Link></li>
                <li><Link href="/security" className="hover:text-white transition">Security</Link></li>
              </ul>
            </div>
          </div>
          <div className="border-t border-gray-800 pt-8 text-center text-gray-400">
            <p>&copy; 2026 IntraFlow. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
