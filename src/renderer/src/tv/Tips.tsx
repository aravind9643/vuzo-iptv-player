import { motion } from 'motion/react'
import { Lightbulb, X } from 'lucide-react'
import { useState } from 'react'
import { Kbd } from '../components/ui'

const SEEN = 'tips.seen'

const TIPS: [React.ReactNode, string][] = [
  [
    <>
      <Kbd>Ctrl</Kbd>
      <Kbd>K</Kbd>
    </>,
    'Find any channel, film or series, or run a command'
  ],
  [<Kbd key="q">?</Kbd>, 'Every keyboard shortcut on one sheet'],
  [<Kbd key="n">0–9</Kbd>, 'In Live TV, type a channel number to jump to it'],
  [<Kbd key="d">Drop</Kbd>, 'Drop an .m3u file anywhere on the window to add it']
]

/** A few things worth knowing, shown on Home until closed once. */
export function Tips(): React.JSX.Element | null {
  const [open, setOpen] = useState(() => !localStorage.getItem(SEEN))
  if (!open) return null
  const close = (): void => {
    localStorage.setItem(SEEN, '1')
    setOpen(false)
  }
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="card mx-8 mt-6 p-5"
      aria-label="Tips"
    >
      <div className="flex items-center gap-2.5">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--accent-soft)] text-accent">
          <Lightbulb size={16} />
        </span>
        <h2 className="flex-1 text-[14px] font-semibold">A few things worth knowing</h2>
        <button
          onClick={close}
          aria-label="Close the tips"
          title="Close the tips"
          className="press grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
        >
          <X size={15} />
        </button>
      </div>
      <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-x-6 gap-y-3">
        {TIPS.map(([keys, text], i) => (
          <li key={i} className="flex items-center gap-3 text-[12.5px] text-muted">
            <span className="flex min-w-[64px] flex-none gap-1">{keys}</span>
            {text}
          </li>
        ))}
      </ul>
    </motion.section>
  )
}
