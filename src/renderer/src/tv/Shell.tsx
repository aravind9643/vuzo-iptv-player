import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronDown,
  Clapperboard,
  Download,
  Film,
  Heart,
  History,
  LayoutDashboard,
  Minus,
  Moon,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Square,
  Sun,
  Trash2,
  Tv,
  X,
  Zap,
  Clock,
  FileText,
  Link2,
  Server
} from 'lucide-react'
import clsx from 'clsx'
import { useEffect, useRef, useState } from 'react'
import { useActiveDownloads } from '../components/DownloadsView'
import { spring } from '../components/ui'
import { forgetSource, openSource, player, usePlayer, type Saved } from '../lib/player'
import { setTheme, useStore, type View } from '../lib/store'
import { canGoBack, go, goBack, SECTION_OF } from './nav'

const KIND_ICON = { m3u: FileText, xtream: Server, stalker: Link2 } as const
export const kindLabel = (k: Saved['kind']): string => ({ m3u: 'M3U', xtream: 'Xtream Code', stalker: 'Stalker portal' })[k]
const unit = (s: Saved): string => (s.kind === 'm3u' ? 'channels' : 'items')

/* ---------------- top bar ---------------- */
export function TopBar(): React.JSX.Element {
  const theme = useStore((s) => s.theme)
  const view = useStore((s) => s.view)
  const lib = usePlayer((s) => s.lib)
  const loading = usePlayer((s) => s.loading)
  const source = usePlayer((s) => s.source)
  const sources = usePlayer((s) => s.sources)
  const q = usePlayer((s) => s.q)
  const group = usePlayer((s) => s.group)
  const details = usePlayer((s) => s.details)
  const active = useActiveDownloads()
  const [max, setMax] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => window.api.win.onState((s) => setMax(s.maximized)), [])
  const cur = sources.find((s) => s.source === source)
  const sec = SECTION_OF[view]
  const crumb = sec ? `${{ live: 'Live TV', movies: 'Movies', series: 'Series' }[sec]}${view === 'guide' ? ' / Guide' : ` / ${group && !group.startsWith('\u0001') ? group : 'All items'}`}` : view === 'favorites' ? 'Favourites' : view === 'recent' ? 'Recently viewed' : 'Everything'
  const searchable = !!lib && ['live', 'guide', 'movies', 'series', 'favorites', 'recent', 'search'].includes(view) && !details
  void canGoBack

  return (
    <div className="drag relative z-30 flex h-14 flex-none items-center gap-2 pl-3 pr-0">
      <div className="no-drag flex items-center gap-2">
        <button title="Back" onClick={goBack} className="grid h-9 w-9 place-items-center rounded-xl text-muted transition-colors hover:bg-panel2 hover:text-[var(--text)]">
          <ArrowLeft size={18} />
        </button>
        {/* playlist switcher */}
        <div className="relative">
          <button
            onClick={() => setOpen(!open)}
            className="flex h-10 w-[260px] items-center gap-3 rounded-xl bg-panel2 px-3 text-left ring-1 ring-line transition-colors hover:ring-[var(--line-2)]"
          >
            <span className="grid h-7 w-7 flex-none place-items-center rounded-lg bg-[var(--line)] text-muted">
              {cur ? (() => { const I = KIND_ICON[cur.kind]; return <I size={14} /> })() : <Tv size={14} />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold leading-tight">{cur?.title ?? (loading ? 'Opening…' : 'No playlist')}</span>
              <span className="block truncate text-[11px] leading-tight text-faint">
                {cur ? `${kindLabel(cur.kind)}${cur.count ? ` · ${cur.count.toLocaleString()} ${unit(cur)}` : ''}` : 'Add one to start watching'}
              </span>
            </span>
            <motion.span animate={{ rotate: open ? 180 : 0 }}><ChevronDown size={15} className="text-faint" /></motion.span>
          </button>
          <AnimatePresence>{open && <Switcher close={() => setOpen(false)} />}</AnimatePresence>
        </div>
      </div>

      {/* search */}
      <div className={clsx('no-drag flex h-10 min-w-0 max-w-[640px] flex-1 items-center gap-2.5 rounded-xl bg-panel2 px-3 ring-1 ring-line transition-colors focus-within:ring-[var(--accent)]/60', !searchable && 'opacity-70')}>
        <Search size={16} className="flex-none text-faint" />
        {searchable && <span className="flex-none whitespace-nowrap rounded-lg bg-[var(--line)] px-2 py-0.5 text-[12px] font-medium">{crumb}</span>}
        <input
          id="gq"
          value={searchable ? q : ''}
          onChange={(e) => (searchable ? player.set({ q: e.target.value }) : undefined)}
          onFocus={() => !searchable && player.set({ palette: true })}
          placeholder={searchable ? 'Search in this section…' : 'Search everything…'}
          className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-faint"
        />
        {searchable && q && (
          <button onClick={() => player.set({ q: '' })} className="text-faint hover:text-muted"><X size={14} /></button>
        )}
        <kbd onClick={() => player.set({ palette: true })} className="flex-none cursor-pointer rounded-md border border-line px-1.5 py-0.5 text-[10.5px] text-faint hover:text-muted">Ctrl K</kbd>
      </div>

      <div className="no-drag flex items-center gap-0.5">
        <TopBtn title="Add playlist" onClick={() => player.set({ adding: {} })}><Plus size={19} /></TopBtn>
        {lib && <TopBtn title="Reload playlist" onClick={() => void openSource(source)}><RefreshCw size={17} className={loading ? 'animate-spin' : ''} /></TopBtn>}
        <TopBtn title="Downloads" onClick={() => go('downloads')}>
          <Download size={18} />
          {active > 0 && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--accent)] px-1 text-[9.5px] font-bold text-[#0f1115]">{active}</span>}
        </TopBtn>
        <TopBtn title="Theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={theme} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }}>
              {theme === 'dark' ? <Moon size={16} /> : <Sun size={16} />}
            </motion.span>
          </AnimatePresence>
        </TopBtn>
      </div>
      <div className="flex-1" />
      <div className="no-drag flex h-full items-start">
        <button onClick={() => window.api.win.minimize()} className="grid h-9 w-11 place-items-center text-muted hover:bg-panel2 hover:text-[var(--text)]"><Minus size={15} /></button>
        <button onClick={() => window.api.win.maximize()} className="grid h-9 w-11 place-items-center text-muted hover:bg-panel2 hover:text-[var(--text)]">
          {max ? <span className="relative h-3 w-3"><Square size={10} className="absolute right-0 top-0" /><Square size={10} className="absolute bottom-0 left-0 bg-[var(--bg)]" /></span> : <Square size={12} />}
        </button>
        <button onClick={() => window.api.win.close()} className="grid h-9 w-11 place-items-center text-muted hover:bg-[#e81123] hover:text-white"><X size={16} /></button>
      </div>
    </div>
  )
}

function TopBtn({ title, onClick, children }: { title: string; onClick: () => void; children: React.ReactNode }): React.JSX.Element {
  return (
    <motion.button whileTap={{ scale: 0.9 }} title={title} onClick={onClick} className="relative grid h-10 w-10 place-items-center rounded-xl text-muted transition-colors hover:bg-panel2 hover:text-[var(--text)]">
      {children}
    </motion.button>
  )
}

/** Dropdown of saved playlists. */
function Switcher({ close }: { close: () => void }): React.JSX.Element {
  const sources = usePlayer((s) => s.sources)
  const source = usePlayer((s) => s.source)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const f = (e: MouseEvent): void => {
      if (!ref.current?.contains(e.target as Node)) close()
    }
    setTimeout(() => window.addEventListener('mousedown', f))
    return () => window.removeEventListener('mousedown', f)
  }, [close])
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: -6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -6, scale: 0.98 }}
      transition={spring}
      className="solid absolute left-0 top-12 z-50 w-[360px] overflow-hidden rounded-2xl shadow-[0_24px_60px_-16px_rgba(0,0,0,.7)]"
    >
      <div className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-faint">Playlists</div>
      <div className="max-h-[50vh] overflow-auto p-1.5">
        {!sources.length && <div className="px-3 py-6 text-center text-[13px] text-muted">No playlists yet.</div>}
        {sources.map((s) => {
          const I = KIND_ICON[s.kind]
          const on = s.source === source
          return (
            <div key={s.source} className={clsx('group flex items-center gap-3 rounded-xl px-2.5 py-2', on ? 'bg-[var(--accent-soft)]' : 'hover:bg-panel2')}>
              <button onClick={() => { close(); if (!on) void openSource(s.source) }} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <span className={clsx('grid h-9 w-9 flex-none place-items-center rounded-lg', on ? 'bg-[var(--accent)] text-[#0f1115]' : 'bg-[var(--line)] text-muted')}><I size={15} /></span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium">{s.title}</span>
                  <span className="block truncate text-[11px] text-faint">{kindLabel(s.kind)}{s.count ? ` · ${s.count.toLocaleString()} ${unit(s)}` : ''}</span>
                </span>
              </button>
              {on && <Check size={15} className="text-[var(--accent)]" />}
              <button title="Edit" onClick={() => { close(); player.set({ adding: { edit: s } }) }} className="rounded-lg p-1.5 text-faint opacity-0 hover:bg-panel2 hover:text-[var(--text)] group-hover:opacity-100"><Pencil size={13} /></button>
              <button title="Remove" onClick={() => confirm(`Remove “${s.title}”?`) && forgetSource(s.source)} className="rounded-lg p-1.5 text-faint opacity-0 hover:bg-bad/10 hover:text-bad group-hover:opacity-100"><Trash2 size={13} /></button>
            </div>
          )
        })}
      </div>
      <button onClick={() => { close(); player.set({ adding: {} }) }} className="flex w-full items-center gap-2 border-t border-line px-4 py-3 text-[13px] font-medium text-[var(--accent)] hover:bg-panel2">
        <Plus size={15} /> Add playlist
      </button>
    </motion.div>
  )
}

/* ---------------- icon rail ---------------- */
type Item = { v: View; icon: typeof Tv; label: string; key?: string; needs?: 'live' | 'movies' | 'series' }
const MAIN: Item[] = [
  { v: 'dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { v: 'search', icon: Search, label: 'Search' },
  { v: 'favorites', icon: Heart, label: 'Favourites' },
  { v: 'recent', icon: Clock, label: 'Recently viewed' }
]
const MEDIA: Item[] = [
  { v: 'live', icon: Tv, label: 'Live TV', needs: 'live' },
  { v: 'guide', icon: CalendarDays, label: 'TV guide', needs: 'live' },
  { v: 'movies', icon: Clapperboard, label: 'Movies', needs: 'movies' },
  { v: 'series', icon: Film, label: 'Series', needs: 'series' }
]
const TOOLS: Item[] = [
  { v: 'check', icon: Zap, label: 'Check links' },
  { v: 'history', icon: History, label: 'Saved checks' }
]

export function Rail(): React.JSX.Element {
  const view = useStore((s) => s.view)
  const lib = usePlayer((s) => s.lib)
  const btn = (it: Item): React.JSX.Element | null => {
    if (it.needs && !lib?.sections[it.needs]) return null
    const on = view === it.v
    const I = it.icon
    return (
      <button key={it.v} title={it.label} onClick={() => go(it.v)} className={clsx('group relative grid h-11 w-11 place-items-center rounded-xl transition-colors', on ? 'text-[var(--accent)]' : 'text-muted hover:bg-panel2 hover:text-[var(--text)]')}>
        {on && <motion.span initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring} className="absolute inset-0 rounded-xl bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]/40" />}
        
        <I size={19} className="relative transition-transform group-hover:scale-110" />
        <span className="pointer-events-none absolute left-14 z-50 whitespace-nowrap rounded-lg bg-[var(--panel-solid)] px-2.5 py-1 text-[12px] font-medium text-[var(--text)] opacity-0 shadow-lg ring-1 ring-line transition-opacity group-hover:opacity-100">
          {it.label}
        </span>
      </button>
    )
  }
  const media = MEDIA.map(btn).filter(Boolean)
  return (
    <nav className="drag absolute bottom-0 left-0 top-0 z-40 flex w-[72px] flex-col items-center gap-1 py-3">
      <div className="mb-3 grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-brand-1 to-brand-2 shadow-[0_6px_20px_-6px_var(--glow)]">
        <Tv size={18} className="text-[#0f1115]" />
      </div>
      <div className="no-drag flex flex-col items-center gap-1">{MAIN.map(btn)}</div>
      {media.length > 0 && (
        <div className="no-drag mt-2 flex flex-col items-center gap-1 rounded-2xl bg-panel2 p-1 ring-1 ring-line">{media}</div>
      )}
      <div className="no-drag mt-2 flex flex-col items-center gap-1 border-t border-line pt-2">{TOOLS.map(btn)}</div>
      <div className="flex-1" />
      <div className="no-drag">{btn({ v: 'settings', icon: Settings, label: 'Settings' })}</div>
    </nav>
  )
}
