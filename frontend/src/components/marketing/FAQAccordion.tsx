'use client'

import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/cn'

export interface FAQItemData {
  question: string
  answer: string
}

interface FAQAccordionProps {
  items: FAQItemData[]
  defaultOpenIndex?: number
}

/** Accessible FAQ accordion using native <button> + aria-expanded/aria-controls. */
export function FAQAccordion({ items, defaultOpenIndex = 0 }: FAQAccordionProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(defaultOpenIndex)
  const baseId = useId()

  return (
    <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
      {items.map((item, idx) => {
        const isOpen = openIndex === idx
        const panelId = `${baseId}-panel-${idx}`
        return (
          <div key={item.question} className="px-5 py-4 sm:px-6">
            <h3>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                className="flex min-h-[44px] w-full items-center justify-between gap-4 text-left text-base font-semibold text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                <span>{item.question}</span>
                <ChevronDown
                  className={cn(
                    'h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200',
                    isOpen && 'rotate-180'
                  )}
                  aria-hidden="true"
                />
              </button>
            </h3>
            <div
              id={panelId}
              hidden={!isOpen}
              className="mt-2 pr-6 text-sm leading-relaxed text-slate-600"
            >
              {item.answer}
            </div>
          </div>
        )
      })}
    </div>
  )
}
