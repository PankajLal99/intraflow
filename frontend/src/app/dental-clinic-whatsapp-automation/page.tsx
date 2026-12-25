import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, AlertTriangle, CheckCircle2 } from 'lucide-react'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { SectionShell } from '@/components/layout/SectionShell'
import { MotionPreference } from '@/components/motion/MotionPreference'
import { DentalJourneyStory } from '@/components/product/DentalJourneyStory'

export const metadata: Metadata = {
  title: 'Dental Clinic WhatsApp Workflow Example',
  description:
    'Illustrative real-life example of how a dental clinic organises patient booking requests, reminders, staff hand-offs, and clinic-approved follow-ups on WhatsApp with IntraFlow.',
  alternates: { canonical: '/dental-clinic-whatsapp-automation' },
  openGraph: {
    title: 'Dental Clinic WhatsApp Workflow Example | IntraFlow',
    description:
      'Watch an illustrative dental clinic WhatsApp journey: booking inquiry, slot confirmation, visit reminder, staff hand-off, and clinic-approved care follow-up.',
    url: 'https://intraflow.in/dental-clinic-whatsapp-automation',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Dental Clinic WhatsApp Workflow Example | IntraFlow',
    description:
      'See how a dental clinic organises WhatsApp bookings, reminders, and staff hand-offs with IntraFlow.',
  },
  robots: { index: true, follow: true },
}

const TIMELINE_ROWS = [
  {
    when: 'Day 1 · 9:05 AM',
    patientSees: '“Hi, can I book a cleaning?”',
    intraflowDoes: 'Receives the message and identifies an appointment request.',
    benefit: 'No need to manually sort every incoming message.',
  },
  {
    when: '9:06 AM',
    patientSees: '“Certainly. Would morning or afternoon suit you?”',
    intraflowDoes: 'Checks configured booking options and asks for the missing preference.',
    benefit: 'Collects booking details consistently.',
  },
  {
    when: '9:08 AM',
    patientSees: '“Tomorrow afternoon.”',
    intraflowDoes: 'Offers only slots supplied by the clinic’s booking system or staff.',
    benefit: 'Avoids inventing availability.',
  },
  {
    when: '9:10 AM',
    patientSees: '“3:30 PM works.”',
    intraflowDoes: 'Requests confirmation and sends the booking request to the approved clinic process.',
    benefit: 'Reception can see the request and confirm the appointment.',
  },
  {
    when: '9:11 AM',
    patientSees: '“Your appointment is confirmed for tomorrow at 3:30 PM.”',
    intraflowDoes: 'Sends confirmation only after the booking is successfully confirmed.',
    benefit: 'Fewer manual confirmation messages.',
  },
  {
    when: 'Day 2 · Before visit',
    patientSees: 'Appointment reminder.',
    intraflowDoes: 'Sends a configured reminder; patient can ask to reschedule or speak to reception.',
    benefit: 'Helps reduce forgotten appointments.',
  },
  {
    when: 'Day 2 · At clinic',
    patientSees: 'Patient checks in with reception.',
    intraflowDoes: 'Staff updates the appointment status in the clinic’s system.',
    benefit: 'The workflow has a clear hand-off to people.',
  },
  {
    when: 'After visit',
    patientSees: 'Clinic-approved care instructions and contact details.',
    intraflowDoes: 'Sends only content approved by the clinic; clinical questions go to staff.',
    benefit: 'Consistent follow-up without pretending to provide a diagnosis.',
  },
  {
    when: 'Next day',
    patientSees: '“How was your visit?”',
    intraflowDoes: 'Requests optional feedback and routes negative or sensitive replies to staff.',
    benefit: 'The clinic can respond to issues promptly.',
  },
  {
    when: '6 months later',
    patientSees: '“Would you like to schedule your routine check-up?”',
    intraflowDoes: 'Sends a reminder only if the clinic’s policy and patient consent allow it.',
    benefit: 'Supports ongoing patient relationships.',
  },
]

export default function DentalClinicJourneyPage() {
  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://intraflow.in/' },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Dental Clinic WhatsApp Workflow Example',
        item: 'https://intraflow.in/dental-clinic-whatsapp-automation',
      },
    ],
  }

  return (
    <MotionPreference>
      <div className="flex min-h-screen flex-col bg-[#fafaf9] text-slate-950">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
        />
        <SiteHeader variant="light" />

        <main className="flex-1">
          {/* Hero & Before/After framing */}
          <SectionShell surface="canvas" className="pt-12 pb-12 sm:pt-16">
            <div className="max-w-3xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                Illustrative real-life workflow · Fictional clinic
              </span>
              <h1 className="mt-4 text-4xl font-semibold tracking-tight text-slate-950 sm:text-5xl">
                IntraFlow in Real Life: A Dental Clinic’s WhatsApp Journey
              </h1>
              <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
                An illustrative example showing how a fictional dental clinic organises patient appointment requests, reminders, staff hand-offs, and clinic-approved follow-ups through WhatsApp—without acting as an AI doctor.
              </p>
            </div>

            <div className="mt-8 grid gap-5 md:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                  Before IntraFlow
                </p>
                <p className="mt-2 text-sm leading-relaxed text-slate-700">
                  Reception staff answer every WhatsApp message manually, search the appointment diary, remember to send reminders, and try to follow up after treatment.
                </p>
              </div>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-6">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-800">
                  With IntraFlow
                </p>
                <p className="mt-2 text-sm leading-relaxed text-slate-800">
                  Incoming messages enter a visible workflow. The clinic automates routine scheduling steps, lets staff handle clinical or sensitive questions, and inspects every step.
                </p>
              </div>
            </div>
          </SectionShell>

          {/* Interactive Scroll-Led Patient Journey */}
          <SectionShell surface="elevated">
            <div className="mb-8 max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
                Step-by-step patient journey
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
                Watch one appointment move from message to follow-up
              </h2>
            </div>
            <DentalJourneyStory />
          </SectionShell>

          {/* Full Timeline */}
          <SectionShell surface="canvas">
            <div className="mb-6 max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
                Full timeline
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
                One patient, one connected experience
              </h2>
            </div>

            {/* Mobile timeline cards */}
            <div className="space-y-3 md:hidden">
              {TIMELINE_ROWS.map((row) => (
                <article
                  key={row.when}
                  className="rounded-xl border border-slate-200 bg-white p-4 text-sm space-y-2"
                >
                  <p className="font-mono text-xs font-semibold text-emerald-700">{row.when}</p>
                  <p className="font-medium text-slate-950">{row.patientSees}</p>
                  <p className="text-xs text-slate-600">
                    <strong>IntraFlow:</strong> {row.intraflowDoes}
                  </p>
                  <p className="text-xs text-slate-600">
                    <strong>Clinic benefit:</strong> {row.benefit}
                  </p>
                </article>
              ))}
            </div>

            {/* Desktop timeline table */}
            <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white md:block">
              <table className="w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
                  <tr>
                    <th className="px-4 py-3.5">When</th>
                    <th className="px-4 py-3.5">What the patient sees</th>
                    <th className="px-4 py-3.5">What IntraFlow does</th>
                    <th className="px-4 py-3.5">Benefit to the clinic</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {TIMELINE_ROWS.map((row) => (
                    <tr key={row.when} className="align-top">
                      <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-semibold text-emerald-700">
                        {row.when}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-slate-950">{row.patientSees}</td>
                      <td className="px-4 py-3.5 text-slate-600">{row.intraflowDoes}</td>
                      <td className="px-4 py-3.5 text-slate-600">{row.benefit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionShell>

          {/* Product & Safety Boundaries */}
          <SectionShell surface="elevated" narrow>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-6 sm:p-8">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-950">
                <AlertTriangle className="h-4 w-4 text-amber-700" aria-hidden="true" />
                Important product &amp; safety boundaries
              </div>
              <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-amber-950">
                {[
                  'This is an appointment and communication workflow, not an AI doctor.',
                  'Never diagnose, prescribe, interpret symptoms, or promise a clinical outcome.',
                  'Urgent symptoms, clinical questions, complaints, and uncertain cases must route to the clinic’s human team or approved emergency guidance.',
                  'Use only real availability from the clinic’s configured calendar or staff—never fabricate appointment slots.',
                  'Send reminders and follow-ups according to clinic consent, privacy policy, and applicable rules.',
                ].map((rule) => (
                  <li key={rule} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </div>
          </SectionShell>

          {/* Closing Message & CTAs */}
          <SectionShell surface="dark" className="py-16 sm:py-20">
            <div className="flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-300">
                  Real-life workflow clarity
                </p>
                <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
                  Your clinic stays focused on patients. IntraFlow helps keep the conversations, appointments and follow-ups organised.
                </h2>
              </div>
              <div className="flex w-full shrink-0 flex-col gap-3 sm:w-auto sm:flex-row">
                <Link
                  href="/demo"
                  className="inline-flex min-h-[48px] shrink-0 whitespace-nowrap items-center justify-center rounded-xl border border-white/20 px-6 text-sm font-semibold text-white hover:bg-white/10"
                >
                  Watch the interactive demo
                </Link>
                <Link
                  href="/signup?plan=starter"
                  className="inline-flex min-h-[48px] shrink-0 whitespace-nowrap items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 text-sm font-semibold text-zinc-950 hover:bg-emerald-400"
                >
                  Create your workspace
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </SectionShell>
        </main>

        <SiteFooter />
      </div>
    </MotionPreference>
  )
}
