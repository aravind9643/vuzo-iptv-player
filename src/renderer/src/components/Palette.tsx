import { AnimatePresence, motion } from 'motion/react'
import {
  Activity,
  CalendarDays,
  Clapperboard,
  Clock,
  CornerDownLeft,
  Download,
  EyeOff,
  Heart,
  Home,
  Keyboard,
  LayoutList,
  Library,
  Moon,
  Palette as PaletteIcon,
  Plus,
  Radio,
  Search,
  Settings,
  Sun,
  Tv,
  Zap
} from 'lucide-react'
import clsx from 'clsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PSection } from '../../../shared/types'
import { ACCENTS, setAppearance, shownTheme, toggleTheme, type Accent } from '../lib/appearance'
import { checkChannels, setHideOff, useHealth } from '../lib/health'
import { useDebounced } from '../lib/hooks'
import { spring } from '../lib/motion'
import { openSource, player, searchAll, usePlayer } from '../lib/player'
import type { View } from '../lib/store'
import { openItem } from '../tv/actions'
import { kindLabel } from '../tv/kinds'
import { go as nav } from '../tv/nav'
import { Img } from './ui'

interface Cmd {
  key: string
  group: string
  icon: React.ReactNode
  label: string
  hint?: string
  logo?: string
  run: () => void
}
const SEC: Record<PSection, { label: string; icon: React.ReactNode }> = {
  live: { label: 'Channels', icon: <Radio size={15} /> },
  movies: { label: 'Films', icon: <Clapperboard size={15} /> },
  series: { label: 'Series', icon: <Library size={15} /> }
}
const PAGES: [View, string, React.ReactNode, string?][] = [
  ['dashboard', 'Home', <Home key="h" size={15} />, 'D'],
  ['live', 'Live TV', <Radio key="l" size={15} />, 'L'],
  ['guide', 'TV guide', <CalendarDays key="g" size={15} />, 'G'],
  ['movies', 'Movies', <Clapperboard key="m" size={15} />, 'M'],
  ['series', 'Series', <Library key="s" size={15} />, 'S'],
  ['favorites', 'All favourites', <Heart key="f" size={15} />, 'F'],
  ['recent', 'Watch history', <Clock key="r" size={15} />, 'R'],
  ['playlists', 'Playlists', <LayoutList key="p" size={15} />, 'P'],
  ['downloads', 'Downloads', <Download key="dl" size={15} />],
  ['check', 'Link checker and saved checks', <Zap key="c" size={15} />, 'H'],
  ['settings', 'Settings', <Settings key="se" size={15} />]
]

/** Ctrl+K: find any channel, film or series in the open source, or run an action. */
export function Palette(): React.JSX.Element {
  const open = usePlayer((s) => s.palette)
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
  return <AnimatePresence>{open && <Panel />}</AnimatePresence>
}

function Panel(): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)
  const sources = usePlayer((s) => s.sources)
  const hideOff = useHealth((s) => s.hideOff)
  const source = usePlayer((s) => s.source)
  const [q0, setQ] = useState('')
  const q = useDebounced(q0, 80)
  const [i, setI] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const close = (): void => player.set({ palette: false })

  const cmds = useMemo<Cmd[]>(() => {
    const t = q.trim().toLowerCase()
    const run = (f: () => void) => () => {
      close()
      f()
    }
    const needs: Partial<Record<View, PSection>> = {
      live: 'live',
      guide: 'live',
      movies: 'movies',
      series: 'series'
    }
    const actions: Cmd[] = [
      ...PAGES.filter(([v]) => !needs[v] || lib?.sections[needs[v]!])
        .filter(([v]) => lib || !['favorites', 'recent'].includes(v))
        .map(([v, label, icon, k]) => ({
          key: `v:${v}`,
          group: 'Go to',
          icon,
          label,
          hint: k,
          run: run(() => nav(v))
        })),
      {
        key: 'a:add',
        group: 'Actions',
        icon: <Plus size={15} />,
        label: 'Add a playlist',
        run: run(() => player.set({ adding: {} }))
      },
      ...(lib?.sections.live && lib.kind !== 'stalker'
        ? [
            {
              key: 'a:check',
              group: 'Actions',
              icon: <Activity size={15} />,
              label: 'Check which channels work',
              run: run(() => {
                void checkChannels(lib.sections.live!.items, 'All channels')
                nav('live')
              })
            },
            {
              key: 'a:hide',
              group: 'Actions',
              icon: <EyeOff size={15} />,
              label: hideOff ? 'Show offline channels' : 'Hide offline channels',
              run: run(() => setHideOff(!hideOff))
            }
          ]
        : []),
      {
        key: 'a:theme',
        group: 'Actions',
        icon: shownTheme() === 'dark' ? <Sun size={15} /> : <Moon size={15} />,
        label: shownTheme() === 'dark' ? 'Switch to the light theme' : 'Switch to the dark theme',
        run: run(toggleTheme)
      },
      {
        key: 'a:keys',
        group: 'Actions',
        icon: <Keyboard size={15} />,
        label: 'Keyboard shortcuts',
        hint: '?',
        run: run(() => player.set({ help: true }))
      },
      ...(Object.keys(ACCENTS) as Accent[]).map((a) => ({
        key: `c:${a}`,
        group: 'Actions',
        icon: <PaletteIcon size={15} style={{ color: ACCENTS[a].a }} />,
        label: `Accent colour: ${ACCENTS[a].label}`,
        run: run(() => setAppearance({ accent: a }))
      })),
      ...sources
        .filter((s) => s.source !== source)
        .map((s) => ({
          key: `s:${s.source}`,
          group: 'Playlists',
          icon: <Tv size={15} />,
          label: `Open ${s.title}`,
          hint: kindLabel(s.kind),
          run: run(() => void openSource(s.source))
        }))
    ]
    const acts = actions.filter((a) =>
      t ? a.label.toLowerCase().includes(t) : !a.key.startsWith('c:')
    )
    const items: Cmd[] = searchAll(q, 36).map(({ item, section }) => ({
      key: `${section}:${item.id}`,
      group: SEC[section].label,
      icon: SEC[section].icon,
      label: item.name,
      hint: item.group,
      logo: item.logo,
      run: run(() => openItem(item, section))
    }))
    // group order: what you searched for, then the rest
    const all = t ? [...items, ...acts] : acts
    const order = [...new Set(all.map((c) => c.group))]
    return order.flatMap((g) => all.filter((c) => c.group === g))
  }, [q, lib, sources, source, hideOff])

  const cur = Math.min(i, cmds.length - 1)
  useEffect(() => {
    list.current?.querySelector('[data-cur]')?.scrollIntoView({ block: 'nearest' })
  }, [cur])

  return (
    <motion.div
      className="fixed inset-0 z-[85] flex justify-center bg-black/50 pt-[12vh]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      onMouseDown={close}
    >
      <motion.div
        initial={{ y: -12, scale: 0.97, opacity: 0 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        exit={{ y: -8, scale: 0.98, opacity: 0 }}
        transition={spring}
        onMouseDown={(e) => e.stopPropagation()}
        className="pop flex h-fit max-h-[70vh] w-[min(680px,92vw)] flex-col overflow-hidden rounded-[20px]"
      >
        <div className="flex flex-none items-center gap-3 border-b border-line px-5">
          <Search size={18} className="text-accent" />
          <input
            autoFocus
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
            placeholder={lib ? `Search ${lib.title}, or type a command…` : 'Type a command…'}
            spellCheck={false}
            className="h-[60px] w-full bg-transparent text-[16px] outline-none placeholder:text-faint"
          />
        </div>
        <div ref={list} className="thin-scroll min-h-0 flex-1 overflow-y-auto p-2">
          {cmds.map((c, n) => (
            <div key={c.key}>
              {(n === 0 || cmds[n - 1].group !== c.group) && (
                <div className="eyebrow px-3 pb-1.5 pt-3 text-faint first:pt-1">{c.group}</div>
              )}
              <button
                data-cur={n === cur || undefined}
                onMouseMove={() => n !== cur && setI(n)}
                onClick={c.run}
                className={clsx(
                  'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13.5px]',
                  n === cur ? 'bg-[var(--accent-soft)] text-[var(--text)]' : 'text-muted'
                )}
              >
                <span
                  className={clsx(
                    'grid h-8 w-8 flex-none place-items-center overflow-hidden rounded-lg bg-[var(--surface-2)]',
                    n === cur && 'text-accent'
                  )}
                >
                  {c.logo ? (
                    <Img
                      src={c.logo}
                      className="h-full w-full object-contain p-0.5"
                      fallback={c.icon}
                    />
                  ) : (
                    c.icon
                  )}
                </span>
                <span className="min-w-0 flex-1 truncate">{c.label}</span>
                {c.hint && (
                  <span className="max-w-[40%] truncate text-[11.5px] text-faint">{c.hint}</span>
                )}
                {n === cur && <CornerDownLeft size={14} className="flex-none text-faint" />}
              </button>
            </div>
          ))}
          {!cmds.length && (
            <div className="px-4 py-10 text-center text-[13px] text-muted">
              Nothing matches “{q}”.
            </div>
          )}
        </div>
        <div className="flex flex-none items-center gap-4 border-t border-line px-4 py-2.5 text-[11.5px] text-faint">
          <span>↑↓ to move</span>
          <span>Enter to open</span>
          <span>Esc to close</span>
          <span className="ml-auto">
            {lib
              ? `${Object.values(lib.sections)
                  .reduce((n, s) => n + (s?.items.length ?? 0), 0)
                  .toLocaleString()} items searchable`
              : ''}
          </span>
        </div>
      </motion.div>
    </motion.div>
  )
}
