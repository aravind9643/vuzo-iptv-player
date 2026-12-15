import { AnimatePresence, motion } from 'motion/react'
import { CheckCircle2, Info, XCircle } from 'lucide-react'
import { spring } from '../lib/motion'
import { useStore } from '../lib/store'

/** Short messages, bottom centre. */
export function Toasts(): React.JSX.Element {
  const toasts = useStore((s) => s.toasts)
  return (
    <div className="pointer-events-none fixed bottom-6 left-1/2 z-[90] flex -translate-x-1/2 flex-col items-center gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 16, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={spring}
            className="pop flex max-w-[560px] items-center gap-2.5 rounded-full py-2.5 pl-3.5 pr-5 text-[13px] font-medium"
          >
            {t.tone === 'ok' ? (
              <CheckCircle2 size={17} className="flex-none text-ok" />
            ) : t.tone === 'bad' ? (
              <XCircle size={17} className="flex-none text-bad" />
            ) : (
              <Info size={17} className="text-accent flex-none" />
            )}
            <span className="min-w-0 truncate">{t.text}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
