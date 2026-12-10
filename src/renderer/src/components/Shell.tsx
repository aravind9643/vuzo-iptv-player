import { AnimatePresence, motion } from 'motion/react'
import { useActiveDownloads } from './DownloadsView'
import {
  CheckCircle2,
  Download,
  Settings,
  History,
  Tv,
  Info,
  Minus,
  Moon,
  Square,
  Sun,
  X,
  XCircle,
  Zap
} from 'lucide-react'
import clsx from 'clsx'
import { useEffect, useState } from 'react'
import { setState, setTheme, useStore } from '../lib/store'
import { spring } from './ui'

export function TitleBar(): React.JSX.Element {
  const theme = useStore((s) => s.theme)
  const [max, setMax] = useState(false)
  useEffect(() => window.api.win.onState((s) => setMax(s.maximized)), [])
  return (
    <div className="drag relative z-20 flex h-11 flex-none items-center gap-3 border-b border-line pl-4">
      <div className="flex items-center gap-2.5">
        <div className="grid h-6 w-6 place-items-center rounded-lg bg-gradient-to-br from-brand-1 to-brand-2 shadow-[0_4px_14px_-4px_var(--glow)]">
          <Tv size={13} className="text-white" />
        </div>
        <span className="text-[13px] font-semibold tracking-tight">IPTV Player</span>
        <span className="rounded-md bg-panel2 px-1.5 py-0.5 text-[10.5px] font-medium text-muted">
          desktop
        </span>
      </div>
      <div className="flex-1" />
      <div className="no-drag flex items-center">
        <span className="mr-2 hidden items-center gap-2 rounded-full border border-line px-3 py-1 text-[11.5px] text-muted md:flex">
          <span className="h-1.5 w-1.5 rounded-full bg-ok shadow-[0_0_0_3px_rgba(34,197,94,.2)]" />
          Runs on this PC
        </span>
        <button
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="grid h-11 w-11 place-items-center text-muted transition-colors hover:text-[var(--text)]"
          title="Switch theme (T)"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={theme}
              initial={{ rotate: -90, opacity: 0, scale: 0.6 }}
              animate={{ rotate: 0, opacity: 1, scale: 1 }}
              exit={{ rotate: 90, opacity: 0, scale: 0.6 }}
              transition={spring}
            >
              {theme === 'dark' ? <Moon size={15} /> : <Sun size={15} />}
            </motion.span>
          </AnimatePresence>
        </button>
        <button
          onClick={() => window.api.win.minimize()}
          className="grid h-11 w-12 place-items-center text-muted hover:bg-panel2 hover:text-[var(--text)]"
        >
          <Minus size={15} />
        </button>
        <button
          onClick={() => window.api.win.maximize()}
          className="grid h-11 w-12 place-items-center text-muted hover:bg-panel2 hover:text-[var(--text)]"
        >
          {max ? (
            <span className="relative h-3 w-3">
              <Square size={10} className="absolute right-0 top-0" />
              <Square size={10} className="absolute bottom-0 left-0 bg-[var(--bg)]" />
            </span>
          ) : (
            <Square size={12} />
          )}
        </button>
        <button
          onClick={() => window.api.win.close()}
          className="grid h-11 w-12 place-items-center text-muted hover:bg-[#e81123] hover:text-white"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  )
}

const NAV = [
  { v: 'player' as const, icon: Tv, label: 'Watch' },
  { v: 'check' as const, icon: Zap, label: 'Check' },
  { v: 'history' as const, icon: History, label: 'History' },
  { v: 'downloads' as const, icon: Download, label: 'Downloads' },
  { v: 'settings' as const, icon: Settings, label: 'Settings' }
]

export function Sidebar(): React.JSX.Element {
  const view = useStore((s) => s.view)
  const active = useActiveDownloads()
  return (
    <nav className="relative z-10 flex w-[76px] flex-none flex-col items-center gap-1.5 border-r border-line py-4">
      {NAV.map(({ v, icon: Icon, label }) => (
        <button
          key={v}
          onClick={() => setState({ view: v })}
          title={`${label} (${v[0].toUpperCase()})`}
          className={clsx(
            'group relative flex h-[58px] w-[60px] flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-medium transition-colors',
            view === v ? 'text-[var(--text)]' : 'text-faint hover:text-muted'
          )}
        >
          {view === v && (
            <motion.span
              layoutId="nav"
              transition={spring}
              className="absolute inset-0 rounded-2xl bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]/30"
            />
          )}
          <Icon
            size={19}
            className={clsx(
              'relative transition-transform group-hover:scale-110',
              view === v && 'text-[var(--accent)]'
            )}
          />
          <span className="relative">{label}</span>
          {v === 'downloads' && active > 0 && (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              className="absolute right-2 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-bold text-white"
            >
              {active}
            </motion.span>
          )}
        </button>
      ))}
    </nav>
  )
}

export function Toasts(): React.JSX.Element {
  const toasts = useStore((s) => s.toasts)
  return (
    <div className="pointer-events-none fixed bottom-6 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            transition={spring}
            className="solid flex items-center gap-2.5 rounded-xl px-4 py-2.5 text-[13px] font-medium shadow-[0_16px_40px_-12px_rgba(0,0,0,.6)]"
          >
            {t.tone === 'ok' ? (
              <CheckCircle2 size={16} className="text-ok" />
            ) : t.tone === 'bad' ? (
              <XCircle size={16} className="text-bad" />
            ) : (
              <Info size={16} className="text-[var(--accent)]" />
            )}
            {t.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
