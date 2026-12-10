import { AnimatePresence, motion } from 'motion/react'
import {
  CalendarDays,
  Film,
  History,
  Library,
  Moon,
  Radio,
  Search,
  Sun,
  Tv,
  Zap
} from 'lucide-react'
import clsx from 'clsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PSection } from '../../../shared/types'
import { openSource, play, player, searchAll, usePlayer } from '../lib/player'
import { getState, setState, setTheme } from '../lib/store'
import { spring, useDebounced } from './ui'

interface Cmd {
  key: string
  icon: React.ReactNode
  label: string
  hint?: string
  run: () => void
}
const SEC_ICON: Record<PSection, React.ReactNode> = {
  live: <Radio size={15} />,
  movies: <Film size={15} />,
  series: <Library size={15} />
}

/** Ctrl+K: find any channel, film or series in the open source, or run an action. */
export function Palette(): React.JSX.Element {
  const open = usePlayer((s) => s.palette)
  const lib = usePlayer((s) => s.lib)
  const sources = usePlayer((s) => s.sources)
  const [q0, setQ] = useState('')
  const q = useDebounced(q0, 90)
  const [i, setI] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const close = (): void => player.set({ palette: false })

  useEffect(() => {
    const k = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        player.set({ palette: !player.get().palette })
      }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])
  useEffect(() => {
    if (open) {
      setQ('')
      setI(0)
      setTimeout(() => input.current?.focus(), 30)
    }
  }, [open])

  const cmds = useMemo<Cmd[]>(() => {
    const t = q.trim().toLowerCase()
    const go = (f: () => void) => () => {
      f()
      close()
    }
    const actions: Cmd[] = [
      {
        key: 'a:watch',
        icon: <Tv size={15} />,
        label: 'Go to Watch',
        run: go(() => setState({ view: 'player' }))
      },
      ...(lib?.sections.live
        ? [
            {
              key: 'a:guide',
              icon: <CalendarDays size={15} />,
              label: 'Open the TV guide',
              run: go(() => {
                setState({ view: 'player' })
                player.set({ mode: 'guide', section: 'live', series: null })
              })
            }
          ]
        : []),
      {
        key: 'a:check',
        icon: <Zap size={15} />,
        label: 'Check links',
        run: go(() => setState({ view: 'check' }))
      },
      {
        key: 'a:history',
        icon: <History size={15} />,
        label: 'Saved checks',
        run: go(() => setState({ view: 'history' }))
      },
      getState().theme === 'dark'
        ? {
            key: 'a:theme',
            icon: <Sun size={15} />,
            label: 'Light theme',
            run: go(() => setTheme('light'))
          }
        : {
            key: 'a:theme',
            icon: <Moon size={15} />,
            label: 'Dark theme',
            run: go(() => setTheme('dark'))
          },
      ...sources.map((s) => ({
        key: `s:${s.source}`,
        icon: <Tv size={15} />,
        label: `Open ${s.title}`,
        hint: s.kind.toUpperCase(),
        run: go(() => void openSource(s.source))
      }))
    ]
    const acts = actions.filter((a) => !t || a.label.toLowerCase().includes(t))
    const items: Cmd[] = searchAll(q).map(({ item, section }) => ({
      key: `${section}:${item.id}`,
      icon: SEC_ICON[section],
      label: item.name,
      hint: item.group,
      run: go(() => {
        setState({ view: 'player' })
        player.set({ mode: 'browse', section })
        void play(item, section)
      })
    }))
    return t ? [...items, ...acts] : acts
  }, [q, lib, sources]) // eslint-disable-line react-hooks/exhaustive-deps

  const cur = Math.min(i, cmds.length - 1)
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[70] flex justify-center bg-black/45 pt-[12vh] backdrop-blur-[2px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={close}
        >
          <motion.div
            initial={{ y: -14, scale: 0.97, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: -8, opacity: 0 }}
            transition={spring}
            onClick={(e) => e.stopPropagation()}
            className="solid h-fit w-[min(640px,92vw)] overflow-hidden rounded-2xl shadow-[0_30px_80px_-20px_rgba(0,0,0,.75)]"
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search size={17} className="text-faint" />
              <input
                ref={input}
                value={q0}
                onChange={(e) => {
                  setQ(e.target.value)
                  setI(0)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') setI((n) => Math.min(n + 1, cmds.length - 1))
                  else if (e.key === 'ArrowUp') setI((n) => Math.max(n - 1, 0))
                  else if (e.key === 'Enter') cmds[cur]?.run()
                  else if (e.key === 'Escape') close()
                  else return
                  e.preventDefault()
                }}
                placeholder={lib ? `Search ${lib.title} or type a command…` : 'Type a command…'}
                className="h-14 w-full bg-transparent text-[15px] outline-none"
              />
              <kbd className="rounded-md border border-line px-1.5 py-0.5 text-[11px] text-faint">
                Esc
              </kbd>
            </div>
            <div className="max-h-[52vh] overflow-auto p-1.5">
              {cmds.map((c, n) => (
                <button
                  key={c.key}
                  onMouseMove={() => setI(n)}
                  onClick={c.run}
                  className={clsx(
                    'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13.5px]',
                    n === cur ? 'bg-[var(--accent-soft)] text-[var(--text)]' : 'text-muted'
                  )}
                >
                  <span className={clsx(n === cur && 'text-[var(--accent)]')}>{c.icon}</span>
                  <span className="min-w-0 flex-1 truncate">{c.label}</span>
                  {c.hint && (
                    <span className="max-w-[40%] truncate text-[11.5px] text-faint">{c.hint}</span>
                  )}
                </button>
              ))}
              {!cmds.length && (
                <div className="px-4 py-8 text-center text-[13px] text-muted">
                  Nothing matches “{q}”.
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
