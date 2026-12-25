'use client'

import { useEffect, useRef } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { cn } from '@/lib/cn'

export interface ChatBubbleItem {
  id: string
  sender: 'customer' | 'bot'
  text: string
  time: string
  delivered?: boolean
}

interface WhatsAppConversationProps {
  contactName: string
  contactInitials: string
  statusText?: string
  messages: ChatBubbleItem[]
  showTyping?: boolean
  scrollAreaClassName?: string
  className?: string
}

const EASE_OUT = [0.22, 1, 0.36, 1] as const

/** Authentic WhatsApp-style conversation window with typing indicator and delivery ticks. */
export function WhatsAppConversation({
  contactName,
  contactInitials,
  statusText = 'OpenWA linked',
  messages,
  showTyping = false,
  scrollAreaClassName,
  className,
}: WhatsAppConversationProps) {
  const listRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const el = listRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [messages.length, showTyping])

  return (
    <div className={cn('flex flex-col bg-[#efeae2]', className)}>
      <div className="flex items-center justify-between border-b border-[#d1d7db] bg-[#f0f2f5] px-3.5 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#00a884] text-[11px] font-bold text-white">
            {contactInitials}
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-slate-900">{contactName}</p>
            <p className="text-[11px] text-emerald-700">{statusText}</p>
          </div>
        </div>
        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 border border-slate-200">
          Sample chat
        </span>
      </div>

      <div ref={listRef} className={cn('min-h-[190px] space-y-2.5 p-3.5 text-sm', scrollAreaClassName)}>
        <AnimatePresence initial={false}>
          {messages.map((msg) => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.28, ease: EASE_OUT }}
              className={cn(
                'max-w-[86%] rounded-xl px-3 py-2 shadow-sm',
                msg.sender === 'customer'
                  ? 'mr-auto rounded-tl-none bg-white text-slate-900'
                  : 'ml-auto rounded-tr-none bg-[#d9fdd3] text-slate-900'
              )}
            >
              <p className="leading-snug">{msg.text}</p>
              <p className="mt-1 flex items-center justify-end gap-1 text-[10px] text-slate-500">
                <span>{msg.time}</span>
                {msg.sender === 'bot' && msg.delivered && (
                  <span className="font-semibold text-[#0284c7]" aria-label="Delivered">
                    ✓✓
                  </span>
                )}
              </p>
            </motion.div>
          ))}
        </AnimatePresence>

        {showTyping && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="ml-auto inline-flex items-center gap-1 rounded-xl rounded-tr-none bg-[#d9fdd3] px-3 py-2 shadow-sm"
            aria-label="Composing reply"
          >
            <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate-600" />
            <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate-600" />
            <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate-600" />
          </motion.div>
        )}
      </div>
    </div>
  )
}
