import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeft, Check, ChevronDown, Clock, Download, FileText, Heart, History, Link2, Minus, Moon, MoreHorizontal,
  Pencil, Plus, RefreshCw, Search, Server, Settings, Square, Sun, Trash2, Tv, X, Zap
} from 'lucide-react'
import clsx from 'clsx'
import { useEffect, useRef, useState } from 'react'
import { useActiveDownloads } from '../components/DownloadsView'
import { spring } from '../components/ui'
import { forgetSource, openSource, player, usePlayer, type Saved } from '../lib/player'
import { setTheme, useStore, type View } from '../lib/store'
import { go, goBack, SECTION_OF } from './nav'

const KIND_ICON = { m3u: FileText, xtream: Server, stalker: Link2 } as const
export const kindLabel = (k: Saved['kind']): string => ({ m3u: 'M3U', xtream: 'Xtream Code', stalker: 'Stalker portal' })[k]
const unit = (s: Saved): string => (s.kind === 'm3u' ? 'channels' : 'items')

/** Close a popover on an outside click. */
function useOutside(ref: React.RefObject<HTMLElement | null>, close: () => void): void {
  useEffect(() => {
    const f = (e: MouseEvent): void => { if (!ref.current?.contains(e.target as Node)) close() }
    const t = setTimeout(() => window.addEventListener('mousedown', f))
    return () => { clearTimeout(t); window.removeEventListener('mousedown', f) }
  }, [ref, close])
}

const TABS: { v: View; label: string; needs?: 'live' | 'movies' | 'series' }[] = [
  { v: 'dashboard', label: 'Home' },
  { v: 'live', label: 'Live TV', needs: 'live' },
  { v: 'guide', label: 'Guide', needs: 'live' },
  { v: 'movies', label: 'Movies', needs: 'movies' },
  { v: 'series', label: 'Series', needs: 'series' }
]

/** The one bar at the top: playlist, sections, search and tools. */
export function TopBar(): React.JSX.Element {
  const theme = useStore((s) => s.theme)
  const view = useStore((s) => s.view)
  const lib = usePlayer((s) => s.lib)
  const loading = usePlayer((s) => s.loading)
  const source = usePlayer((s) => s.source)
  const sources = usePlayer((s) => s.sources)
  const q = usePlayer((s) => s.q)
  const details = usePlayer((s) => s.details)
  const active = useActiveDownloads()
  const [max, setMax] = useState(false)
  const [open, setOpen] = useState<'' | 'lists' | 'tools'>('')
  useEffect(() => window.api.win.onState((s) => setMax(s.maximized)), [])
  const cur = sources.find((s) => s.source === source)
  const sec = SECTION_OF[view]
  const searchable = !!lib && ['live', 'guide', 'movies', 'series', 'favorites', 'recent', 'search'].includes(view) && !details
  const hint = sec ? `Search ${view === 'guide' ? 'channels' : { live: 'channels', movies: 'movies', series: 'series' }[sec]}` : view === 'favorites' ? 'Search favourites' : view === 'recent' ? 'Search history' : 'Search channels, movies, series'
  const tabs = TABS.filter((t) => !t.needs || lib?.sections[t.needs])
  const tabOn = view === 'player' ? 'dashboard' : view
  const sub = !['dashboard', 'live', 'guide', 'movies', 'series', 'player'].includes(view) || !!details
  const close = (): void => setOpen('')

  return (
    <header className="drag relative z-30 flex h-[60px] flex-none items-center gap-3 border-b border-line bg-[var(--bg)]/70 pl-4 backdrop-blur-xl">
      {/* brand + playlist */}
      <div className="no-drag flex items-center gap-2">
        <AnimatePresence initial={false}>
          {sub && (
            <motion.button initial={{ width: 0, opacity: 0 }} animate={{ width: 36, opacity: 1 }} exit={{ width: 0, opacity: 0 }} title="Back" onClick={goBack} className="grid h-9 place-items-center overflow-hidden rounded-full text-muted hover:bg-panel2 hover:text-[var(--text)]">
              <ArrowLeft size={18} />
            </motion.button>
          )}
        </AnimatePresence>
        <button onClick={() => go('dashboard')} className="grid h-9 w-9 place-items-center rounded-[11px] bg-gradient-to-br from-brand-1 to-brand-2 shadow-[0_6px_18px_-6px_var(--glow)]" title="Home">
          <Tv size={17} className="text-[#1b0d06]" strokeWidth={2.4} />
        </button>
        <div className="relative">
          <button onClick={() => setOpen(open === 'lists' ? '' : 'lists')} className="flex h-9 max-w-[240px] items-center gap-2 rounded-full pl-3 pr-2.5 text-left transition-colors hover:bg-panel2">
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-semibold leading-tight">{cur?.title ?? (loading ? 'Opening…' : 'No playlist')}</span>
              <span className="block truncate text-[10.5px] leading-tight text-faint">{cur ? `${kindLabel(cur.kind)}${cur.count ? ` · ${cur.count.toLocaleString()} ${unit(cur)}` : ''}` : 'Add one to start'}</span>
            </span>
            <motion.span animate={{ rotate: open === 'lists' ? 180 : 0 }} className="flex-none"><ChevronDown size={14} className="text-faint" /></motion.span>
          </button>
          <AnimatePresence>{open === 'lists' && <Switcher close={close} />}</AnimatePresence>
        </div>
      </div>

      {/* sections */}
      {lib && (
        <nav className="no-drag absolute left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-full bg-panel2 p-1 ring-1 ring-line">
          {tabs.map((t) => (
            <button key={t.v} onClick={() => go(t.v)} className={clsx('relative rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors', tabOn === t.v ? 'text-[#1b0d06]' : 'text-muted hover:text-[var(--text)]')}>
              {tabOn === t.v && <motion.span layoutId="tab" transition={spring} className="absolute inset-0 rounded-full bg-gradient-to-r from-brand-1 to-brand-2 shadow-[0_4px_16px_-6px_var(--glow)]" />}
              <span className="relative">{t.label}</span>
            </button>
          ))}
        </nav>
      )}

      <div className="flex-1" />
      <div className="no-drag flex items-center gap-1">
        {/* search */}
        <div className={clsx('flex h-9 items-center gap-2 rounded-full bg-panel2 px-3 ring-1 ring-line transition-all focus-within:w-[300px] focus-within:ring-[var(--accent)]/60', q ? 'w-[300px]' : 'w-[210px]')}>
          <Search size={15} className="flex-none text-faint" />
          <input
            id="gq"
            value={searchable ? q : ''}
            onChange={(e) => {
              if (searchable) return player.set({ q: e.target.value })
              player.set({ q: e.target.value }); go('search')
            }}
            placeholder={lib ? hint : 'Search'}
            disabled={!lib}
            className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-faint"
          />
          {q ? <button onClick={() => player.set({ q: '' })} className="text-faint hover:text-muted"><X size={13} /></button>
            : <kbd onClick={() => player.set({ palette: true })} className="flex-none cursor-pointer rounded-md px-1 text-[10px] text-faint ring-1 ring-line hover:text-muted">Ctrl K</kbd>}
        </div>
        {lib && <Icon title="Favourites" on={view === 'favorites'} onClick={() => go('favorites')}><Heart size={17} /></Icon>}
        <Icon title="Downloads" on={view === 'downloads'} onClick={() => go('downloads')}>
          <Download size={17} />
          {active > 0 && <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--accent)] px-1 text-[9.5px] font-bold text-[#1b0d06]">{active}</span>}
        </Icon>
        <div className="relative">
          <Icon title="More" on={open === 'tools' || ['check', 'history', 'settings', 'recent'].includes(view)} onClick={() => setOpen(open === 'tools' ? '' : 'tools')}><MoreHorizontal size={18} /></Icon>
          <AnimatePresence>
            {open === 'tools' && (
              <Menu close={close}>
                <MenuItem icon={<Plus size={15} />} label="Add playlist" onClick={() => player.set({ adding: {} })} />
                {lib && <MenuItem icon={<RefreshCw size={15} className={loading ? 'animate-spin' : ''} />} label="Reload playlist" onClick={() => void openSource(source)} />}
                {lib && <MenuItem icon={<Clock size={15} />} label="Recently watched" onClick={() => go('recent')} />}
                <div className="my-1 border-t border-line" />
                <MenuItem icon={<Zap size={15} />} label="Check links" onClick={() => go('check')} />
                <MenuItem icon={<History size={15} />} label="Saved checks" onClick={() => go('history')} />
                <div className="my-1 border-t border-line" />
                <MenuItem icon={theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />} label={theme === 'dark' ? 'Light theme' : 'Dark theme'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />
                <MenuItem icon={<Settings size={15} />} label="Settings" onClick={() => go('settings')} />
              </Menu>
            )}
          </AnimatePresence>
        </div>
      </div>
      <div className="no-drag ml-1 flex h-full items-start">
        <button onClick={() => window.api.win.minimize()} className="grid h-9 w-11 place-items-center text-muted hover:bg-panel2 hover:text-[var(--text)]"><Minus size={15} /></button>
        <button onClick={() => window.api.win.maximize()} className="grid h-9 w-11 place-items-center text-muted hover:bg-panel2 hover:text-[var(--text)]">
          {max ? <span className="relative h-3 w-3"><Square size={10} className="absolute right-0 top-0" /><Square size={10} className="absolute bottom-0 left-0 bg-[var(--bg)]" /></span> : <Square size={12} />}
        </button>
        <button onClick={() => window.api.win.close()} className="grid h-9 w-11 place-items-center text-muted hover:bg-[#e81123] hover:text-white"><X size={16} /></button>
      </div>
    </header>
  )
}

function Icon({ title, on, onClick, children }: { title: string; on?: boolean; onClick: () => void; children: React.ReactNode }): React.JSX.Element {
  return (
    <motion.button whileTap={{ scale: 0.9 }} title={title} onClick={onClick} className={clsx('relative grid h-9 w-9 place-items-center rounded-full transition-colors', on ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-muted hover:bg-panel2 hover:text-[var(--text)]')}>
      {children}
    </motion.button>
  )
}

function Menu({ close, children }: { close: () => void; children: React.ReactNode }): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  useOutside(ref, close)
  return (
    <motion.div ref={ref} onClick={close} initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.97 }} transition={spring}
      className="solid absolute right-0 top-11 z-50 w-[220px] origin-top-right rounded-2xl p-1.5 shadow-[0_24px_60px_-16px_rgba(0,0,0,.7)]">
      {children}
    </motion.div>
  )
}
function MenuItem({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }): React.JSX.Element {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13px] text-muted hover:bg-panel2 hover:text-[var(--text)]">
      <span className="flex-none">{icon}</span>{label}
    </button>
  )
}

/** Dropdown of saved playlists. */
function Switcher({ close }: { close: () => void }): React.JSX.Element {
  const sources = usePlayer((s) => s.sources)
  const source = usePlayer((s) => s.source)
  const ref = useRef<HTMLDivElement>(null)
  useOutside(ref, close)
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
                <span className={clsx('grid h-9 w-9 flex-none place-items-center rounded-lg', on ? 'bg-[var(--accent)] text-[#1b0d06]' : 'bg-[var(--line)] text-muted')}><I size={15} /></span>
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

