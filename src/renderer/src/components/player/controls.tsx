import { AnimatePresence, motion } from 'motion/react'
import clsx from 'clsx'
import type { Track } from './engines'

/** The player's round control buttons and its pop-up menus. */
export function Ctl({
  children,
  title,
  onClick,
  big
}: {
  children: React.ReactNode
  title: string
  onClick: () => void
  big?: boolean
}): React.JSX.Element {
  return (
    <motion.button
      whileTap={{ scale: 0.88 }}
      title={title}
      onClick={onClick}
      className={clsx(
        'grid place-items-center rounded-xl text-white/90 transition-colors hover:bg-white/15 hover:text-white',
        big ? 'h-11 w-11' : 'h-9 w-9'
      )}
    >
      {children}
    </motion.button>
  )
}

export function Menu({
  open,
  onOpen,
  icon,
  title,
  items,
  pick
}: {
  open: boolean
  onOpen: () => void
  icon: React.ReactNode
  title: string
  items: Track[]
  pick: (i: number) => void
}): React.JSX.Element {
  return (
    <div className="relative">
      <Ctl title={title} onClick={onOpen}>
        {icon}
      </Ctl>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="absolute bottom-11 right-0 min-w-[190px] rounded-xl bg-[#111]/95 p-1 text-[12.5px] shadow-2xl ring-1 ring-white/10"
          >
            <div className="px-3 py-1.5 text-[11.5px] font-semibold text-white/45">{title}</div>
            {items.map((t) => (
              <button
                key={t.id}
                onClick={() => pick(t.id)}
                className="block w-full rounded-lg px-3 py-1.5 text-left hover:bg-white/15"
              >
                {t.name}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
