import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Clapperboard,
  Clock,
  Download,
  Heart,
  Home,
  Keyboard,
  LayoutList,
  Library,
  Minus,
  Plus,
  Radio,
  RotateCw,
  Search,
  WifiOff,
  Settings,
  Square,
  X,
  Zap
} from 'lucide-react'
import clsx from 'clsx'
import { useCallback, useEffect, useRef, useState } from 'react'
import { SHORT_NAME } from '../../../shared/brand'
import { initials } from '../../../shared/playlistName'
import { useActiveDownloads } from '../lib/downloads'
import { Kbd } from '../components/ui'
import { setAppearance, useAppearance } from '../lib/appearance'
import { useDismiss, useWider } from '../lib/hooks'
import { spring } from '../lib/motion'
import { openSource, player, usePlayer } from '../lib/player'
import { setState, useStore, type View } from '../lib/store'
import { restartToUpdate, useUpdate } from '../lib/update'
import { useOnline } from '../lib/online'
import { kindLabel, kindOrSource, unit } from './kinds'
import { go, goBack, SECTION_OF, TITLES } from './nav'

type NavDef = {
  v: View
  label: string
  icon: typeof Home
  key?: string
  needs?: 'live' | 'movies' | 'series'
}
const WATCH: NavDef[] = [
  { v: 'dashboard', label: 'Home', icon: Home, key: 'D' },
  { v: 'live', label: 'Live TV', icon: Radio, key: 'L', needs: 'live' },
  { v: 'guide', label: 'TV Guide', icon: CalendarDays, key: 'G', needs: 'live' },
  { v: 'movies', label: 'Movies', icon: Clapperboard, key: 'M', needs: 'movies' },
  { v: 'series', label: 'Series', icon: Library, key: 'S', needs: 'series' }
]
// across Live TV, Movies and Series; each of those has its own Favourites in its categories
const LIBRARY: NavDef[] = [
  { v: 'favorites', label: TITLES.favorites, icon: Heart, key: 'F' },
  { v: 'recent', label: TITLES.recent, icon: Clock, key: 'R' }
]
const MORE: NavDef[] = [
  { v: 'downloads', label: 'Downloads', icon: Download },
  { v: 'check', label: 'Link checker', icon: Zap, key: 'H' }
]

/** Views that want room: the sidebar folds to icons on narrow windows. */
const ROOMY: View[] = ['live', 'guide']
/** Resting the pointer this long on the folded menu shows its names. */
const PEEK_MS = 450

const BAR = 'absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-[var(--accent)]'

/* ================================================================ sidebar */
export function Sidebar(): React.JSX.Element {
  const view = useStore((s) => s.view)
  const lib = usePlayer((s) => s.lib)
  const playingLive = usePlayer((s) => s.playing?.section === 'live')
  const details = usePlayer((s) => !!s.details)
  const active = useActiveDownloads()
  const pinned = useAppearance((a) => a.rail)
  const wide = useWider(1560)
  // names asked for on a page that folds the menu by itself
  const [force, setForce] = useState(false)
  const auto = !wide && ROOMY.includes(view)
  const rail = pinned || (auto && !force)
  const [peek, setPeek] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const slim = rail && !peek
  const toggle = (): void => {
    if (rail) {
      if (pinned) setAppearance({ rail: false })
      if (auto) setForce(true)
    } else {
      setAppearance({ rail: true })
      setForce(false)
    }
    setPeek(false)
  }

  const item = (n: NavDef): React.JSX.Element | null => {
    if (n.needs && !lib?.sections[n.needs]) return null
    const on = view === n.v || (n.v === 'dashboard' && view === 'playlists' && !lib)
    const playingHere = n.v === 'live' && playingLive && view !== 'live'
    const dl = n.v === 'downloads' && active > 0
    return (
      <button
        key={n.v}
        data-on={on || undefined}
        onClick={() => go(n.v)}
        data-tip={
          slim ? (dl ? `${n.label} · ${active} running` : n.label) : n.key ? 'Shortcut' : undefined
        }
        data-key={n.key}
        aria-label={slim ? (dl ? `${n.label}, ${active} running` : n.label) : undefined}
        aria-current={on ? 'page' : undefined}
        className={clsx('nav-item no-drag w-full', slim && 'justify-center px-0')}
      >
        {on && !details && <motion.span layoutId="nav-bar" transition={spring} className={BAR} />}
        <span className="relative flex-none">
          <n.icon size={18} strokeWidth={on ? 2.3 : 1.9} />
          {slim && playingHere && (
            <span className="live-dot absolute -right-1 -top-1 h-2 w-2 rounded-full bg-live ring-2 ring-[var(--sidebar)]" />
          )}
          {slim && dl && (
            <span className="tnum absolute -right-2 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--accent)] px-1 text-[9.5px] font-bold text-[var(--on-accent)] ring-2 ring-[var(--sidebar)]">
              {active}
            </span>
          )}
        </span>
        {!slim && <span className="min-w-0 flex-1 truncate text-left">{n.label}</span>}
        {!slim && playingHere && (
          <span className="eq text-[var(--accent-text)]" title="Playing">
            <i />
            <i />
            <i />
          </span>
        )}
        {!slim && dl && (
          <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[var(--accent)] px-1.5 text-[10.5px] font-bold text-[var(--on-accent)]">
            {active}
          </span>
        )}
      </button>
    )
  }

  return (
    <div
      className={clsx(
        'relative z-40 h-full flex-none transition-[width] duration-300 ease-out',
        rail ? 'w-[68px]' : 'w-[240px]'
      )}
      onMouseEnter={() => {
        if (rail) timer.current = setTimeout(() => setPeek(true), PEEK_MS)
      }}
      onMouseLeave={() => {
        clearTimeout(timer.current)
        setPeek(false)
      }}
    >
      <aside
        data-tip-side="right"
        data-tip-instant={slim || undefined}
        className={clsx(
          'group/side absolute inset-y-0 left-0 flex flex-col border-r border-line bg-[var(--sidebar)] transition-[width,box-shadow] duration-200 ease-out',
          slim ? 'w-[68px]' : 'w-[240px]',
          // floating over the page while it peeks: a clear edge in both themes
          peek && 'border-[var(--line-2)] shadow-[24px_0_60px_-24px_rgba(0,0,0,.9)]'
        )}
      >
        {/* brand */}
        <div
          className={clsx(
            'drag flex h-14 flex-none items-center gap-2.5',
            slim ? 'justify-center' : 'px-4'
          )}
        >
          <button
            onClick={() => go('dashboard')}
            title="Home"
            className="no-drag press grad-accent grid h-9 w-9 flex-none place-items-center rounded-[11px]"
          >
            <Logo />
          </button>
          {!slim && (
            <div className="min-w-0 flex-1 truncate leading-tight">
              <div className="display text-[15px] font-semibold">{SHORT_NAME}</div>
              <div className="text-[10.5px] font-medium tracking-wide text-[var(--faint)]">
                IPTV Player
              </div>
            </div>
          )}
        </div>

        <div className={clsx('relative flex-none pb-2', slim ? 'px-2.5' : 'px-3')}>
          <PlaylistButton slim={slim} />
        </div>

        <nav
          className={clsx(
            'thin-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-3',
            slim ? 'px-2.5' : 'px-3'
          )}
        >
          <Group label="Watch" slim={slim}>
            {WATCH.map(item)}
          </Group>
          {lib && (
            <Group label="Library" slim={slim}>
              {LIBRARY.map(item)}
            </Group>
          )}
          <Group label="More" slim={slim}>
            {MORE.map(item)}
          </Group>
        </nav>

        <div className={clsx('flex-none border-t border-line py-2.5', slim ? 'px-2.5' : 'px-3')}>
          <button
            data-on={view === 'settings' || undefined}
            onClick={() => go('settings')}
            data-tip={slim ? 'Settings' : undefined}
            aria-label={slim ? 'Settings' : undefined}
            aria-current={view === 'settings' ? 'page' : undefined}
            className={clsx('nav-item no-drag w-full', slim && 'justify-center px-0')}
          >
            {view === 'settings' && (
              <motion.span layoutId="nav-bar" transition={spring} className={BAR} />
            )}
            <Settings size={18} />
            {!slim && <span>Settings</span>}
          </button>
        </div>

        {/* fold or unfold the menu, on its edge */}
        <button
          onClick={toggle}
          data-tip={rail ? 'Keep the names shown' : 'Icons only'}
          aria-label={rail ? 'Keep the names shown' : 'Icons only'}
          className="no-drag absolute -right-3 top-[88px] z-50 grid h-6 w-6 place-items-center rounded-full border border-line bg-[var(--surface)] text-muted opacity-0 shadow-sm transition-opacity hover:text-[var(--text)] focus-visible:opacity-100 group-hover/side:opacity-100"
        >
          {rail ? <ChevronRight size={13} /> : <ChevronLeft size={13} />}
        </button>
      </aside>
    </div>
  )
}

function Group({
  label,
  slim,
  children
}: {
  label: string
  slim: boolean
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="mt-3 space-y-0.5 first:mt-1">
      {slim ? (
        <div className="mx-auto my-2 h-px w-6 bg-[var(--line-2)]" />
      ) : (
        <div className="eyebrow truncate px-2.5 pb-1.5 pt-1 text-faint">{label}</div>
      )}
      {children}
    </div>
  )
}

/** The app mark: a play button between broadcast waves, as on the app icon. Small sizes keep one wave. */
export function Logo({ size = 18 }: { size?: number }): React.JSX.Element {
  const big = size >= 28
  return (
    <svg
      width={size}
      height={size}
      viewBox={big ? '112 112 800 800' : '200 200 624 624'}
      fill="none"
      aria-hidden
      className="text-[var(--on-accent)]"
    >
      {big ? (
        <>
          <polygon
            points="446,412 446,612 606,512"
            fill="currentColor"
            stroke="currentColor"
            strokeWidth={36}
            strokeLinejoin="round"
          />
          <path
            d="M681.4 359.4A228 228 0 0 1 681.4 664.6M342.6 359.4A228 228 0 0 0 342.6 664.6M781.6 285.7A352 352 0 0 1 781.6 738.3M242.4 285.7A352 352 0 0 0 242.4 738.3"
            stroke="currentColor"
            strokeWidth={62}
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          <polygon
            points="420,372 420,652 640,512"
            fill="currentColor"
            stroke="currentColor"
            strokeWidth={60}
            strokeLinejoin="round"
          />
          <path
            d="M697.8 344.7A250 250 0 0 1 697.8 679.3M326.2 344.7A250 250 0 0 0 326.2 679.3"
            stroke="currentColor"
            strokeWidth={96}
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  )
}

/** A playlist's initials on its own colour, the same in the menu and on the Playlists page. */
export function PlaylistMark({
  title,
  loading,
  className
}: {
  title?: string
  loading?: boolean
  className?: string
}): React.JSX.Element {
  let h = 0
  for (const c of title ?? '') h = (h * 31 + c.charCodeAt(0)) % 360
  return (
    <span className={clsx('relative grid flex-none place-items-center', className)}>
      <span
        className={clsx(
          'grid h-full w-full place-items-center rounded-[inherit] font-semibold',
          title ? 'pmark' : 'bg-[var(--surface-3)] text-muted'
        )}
        style={title ? ({ '--h': h } as React.CSSProperties) : undefined}
      >
        {title ? initials(title) : <Plus size={15} />}
      </span>
      {loading && (
        <span className="absolute -inset-[3px] animate-spin rounded-[inherit] border-2 border-[var(--accent)] border-r-transparent border-t-transparent" />
      )}
    </span>
  )
}

/* ================================================================ playlist switcher */
/** The open playlist; a click lists the others to switch to. Adding and editing live on the Playlists page. */
function PlaylistButton({ slim }: { slim: boolean }): React.JSX.Element {
  const source = usePlayer((s) => s.source)
  const sources = usePlayer((s) => s.sources)
  const loading = usePlayer((s) => s.loading)
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const cur = sources.find((s) => s.source === source)
  const name =
    cur?.title ?? (loading ? 'Opening…' : sources.length ? 'Choose a playlist' : 'Add a playlist')
  return (
    <>
      <button
        onClick={() => (sources.length ? setOpen(!open) : player.set({ adding: {} }))}
        data-tip={slim && !open ? (cur ? `${cur.title} · switch playlist` : name) : undefined}
        aria-label={cur ? `Playlist: ${cur.title}. Switch playlist` : name}
        className={clsx(
          'no-drag press flex w-full items-center gap-2.5 rounded-xl border text-left transition-colors',
          open
            ? 'border-[var(--accent-line)] bg-[var(--surface-2)]'
            : 'border-line bg-[var(--surface)] hover:border-[var(--line-2)]',
          slim ? 'h-11 justify-center' : 'h-[52px] px-2.5'
        )}
      >
        <PlaylistMark
          title={cur?.title}
          loading={loading}
          className="h-8 w-8 rounded-lg text-[11.5px]"
        />
        {!slim && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold leading-tight">{name}</span>
              <span className="block truncate text-[11px] leading-tight text-faint">
                {cur
                  ? `${kindLabel(cur.kind)}${cur.count ? ` · ${cur.count.toLocaleString()}` : ''}`
                  : sources.length
                    ? `${sources.length} saved`
                    : 'M3U, Xtream or Stalker'}
              </span>
            </span>
            {sources.length > 0 && <ChevronsUpDown size={14} className="flex-none text-faint" />}
          </>
        )}
      </button>
      <AnimatePresence>{open && <Switcher slim={slim} close={close} />}</AnimatePresence>
    </>
  )
}

function Switcher({ slim, close }: { slim: boolean; close: () => void }): React.JSX.Element {
  const sources = usePlayer((s) => s.sources)
  const source = usePlayer((s) => s.source)
  const loading = usePlayer((s) => s.loading)
  const ref = useRef<HTMLDivElement>(null)
  useDismiss(ref, close)
  const sorted = [...sources].sort((a, b) => (b.opened ?? 0) - (a.opened ?? 0))
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: -6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -6, scale: 0.98 }}
      transition={spring}
      className={clsx(
        'pop no-drag absolute z-50 w-[320px] overflow-hidden rounded-2xl',
        slim ? 'left-[60px] top-0' : 'left-3 top-[60px]'
      )}
    >
      <div className="eyebrow px-4 pb-1.5 pt-3.5 text-faint">Switch playlist</div>
      <div className="max-h-[50vh] overflow-auto p-1.5">
        {sorted.map((s) => {
          const on = s.source === source
          return (
            <button
              key={s.source}
              onClick={() => {
                close()
                if (!on) void openSource(s.source)
              }}
              className={clsx(
                'relative flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left',
                on ? 'is-sel' : 'hover:bg-[var(--surface-2)]'
              )}
            >
              <PlaylistMark
                title={s.title}
                loading={on && loading}
                className="h-9 w-9 rounded-[10px] text-[12px]"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">{s.title}</span>
                <span className="block truncate text-[11px] text-faint">
                  {kindOrSource(s, sorted)}
                  {s.count ? ` · ${s.count.toLocaleString()} ${unit(s)}` : ''}
                </span>
              </span>
              {on && !loading && <Check size={15} className="text-accent flex-none" />}
            </button>
          )
        })}
      </div>
      <button
        onClick={() => {
          close()
          go('playlists')
        }}
        className="flex w-full items-center gap-2 border-t border-line px-4 py-3 text-[13px] font-medium text-muted hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
      >
        <LayoutList size={15} /> Manage playlists
        <span className="ml-auto text-[11px] font-normal text-faint">Add, edit, remove</span>
      </button>
    </motion.div>
  )
}

/* ================================================================ top bar */
/** Says so while the computer has no network: streams, guides and posters can't load then. */
function OfflinePill(): React.JSX.Element | null {
  const online = useOnline()
  if (online) return null
  return (
    <span
      role="status"
      title="No network connection. Streams and guides load again when it’s back."
      className="mr-2 flex h-[30px] flex-none items-center gap-1.5 rounded-full bg-bad/15 px-3 text-[12.5px] font-semibold text-bad"
    >
      <WifiOff size={13} />
      Offline
    </span>
  )
}

/** Shown once a new version is downloaded (restart to install it) or, where the app can't install it, is out. */
function UpdateButton(): React.JSX.Element | null {
  const u = useUpdate((s) => s)
  const downloads = useActiveDownloads()
  if (u.status !== 'ready' && u.status !== 'available') return null
  const ready = u.status === 'ready'
  return (
    <button
      onClick={() => (ready ? void restartToUpdate(downloads) : void window.api.update.openPage())}
      title={
        ready
          ? `Version ${u.version} is downloaded: restart to install it`
          : `Version ${u.version} is out: open its download page`
      }
      className="mr-2 flex h-[30px] flex-none items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-3 text-[12.5px] font-semibold text-[var(--accent-text)] hover:brightness-110"
    >
      {ready ? <RotateCw size={13} /> : <Download size={13} />}
      {ready ? 'Restart to update' : 'Update available'}
    </button>
  )
}

export function TopBar(): React.JSX.Element {
  const view = useStore((s) => s.view)
  const lib = usePlayer((s) => s.lib)
  const details = usePlayer((s) => s.details)
  const q = usePlayer((s) => s.q)
  const group = usePlayer((s) => s.group)
  const playingVod = usePlayer(
    (s) => !!s.playing && s.playing.section !== 'live' && s.playing.section === SECTION_OF[view]
  )
  const [max, setMax] = useState(false)
  useEffect(() => window.api.win.onState((s) => setMax(s.maximized)), [])
  // on the checker the box searches saved checks, or the results on screen; on Settings, settings
  const checker = view === 'check' || view === 'history' || view === 'settings'
  // each page starts with an empty search
  useEffect(() => setState({ gq: '' }), [view])
  const gq = useStore((s) => s.gq)
  const result = useStore((s) => s.result?.type)
  const checkHint =
    view === 'settings'
      ? 'Search settings'
      : result === 'streams'
        ? 'Search channels in this check'
        : result === 'batch'
          ? 'Search links and categories'
          : result === 'account'
            ? 'Search categories'
            : 'Search saved checks'
  const sec = SECTION_OF[view]
  const searchable =
    !!lib &&
    ['live', 'guide', 'movies', 'series', 'favorites', 'recent', 'search'].includes(view) &&
    !details
  const scope =
    view === 'guide' || view === 'live'
      ? 'channels'
      : sec === 'movies'
        ? 'movies'
        : sec === 'series'
          ? 'series'
          : view === 'favorites'
            ? 'favourites'
            : view === 'recent'
              ? 'history'
              : ''
  const showBack =
    !['dashboard', 'live', 'guide', 'movies', 'series'].includes(view) || !!details || playingVod
  const crumb = details
    ? details.item.name
    : sec && group && !group.startsWith('\u0001')
      ? group
      : ''

  return (
    <header className="drag relative z-30 flex h-14 flex-none items-center gap-3 border-b border-line bg-[var(--bg)] pl-4">
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <AnimatePresence initial={false}>
          {showBack && (
            <motion.button
              key="back"
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 34, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              title="Back (Alt+←)"
              onClick={goBack}
              className="no-drag grid h-[34px] flex-none place-items-center overflow-hidden rounded-[10px] text-muted hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            >
              <ArrowLeft size={17} />
            </motion.button>
          )}
        </AnimatePresence>
        <div className="flex min-w-0 items-baseline gap-2 pl-1">
          <span className="display truncate text-[16px] font-semibold">{TITLES[view]}</span>
          {crumb && (
            <span className="truncate text-[13px] text-faint">
              <span className="mx-1">/</span>
              {crumb}
            </span>
          )}
        </div>
      </div>

      {/* search */}
      <div className="no-drag flex w-[clamp(260px,34vw,460px)] flex-none justify-center">
        <label
          className={clsx(
            'field flex h-[38px] w-full items-center gap-2.5 rounded-full px-3.5',
            !lib && !checker && 'opacity-60'
          )}
        >
          <Search size={15} className="flex-none text-faint" />
          <input
            id="gq"
            value={checker ? gq : searchable ? q : ''}
            onChange={(e) => {
              if (checker) return setState({ gq: e.target.value })
              player.set({ q: e.target.value })
              if (!searchable) go('search')
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                if (checker) setState({ gq: '' })
                else player.set({ q: '' })
                e.currentTarget.blur()
              }
            }}
            placeholder={
              checker
                ? checkHint
                : lib
                  ? searchable && scope
                    ? `Search ${scope}`
                    : `Search ${everything(lib)}`
                  : 'Open a playlist to search'
            }
            disabled={!lib && !checker}
            spellCheck={false}
            aria-label={checker ? 'Search saved checks' : 'Search'}
            className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-faint"
          />
          {checker && gq ? (
            <button
              onClick={() => setState({ gq: '' })}
              title="Clear"
              className="grid h-5 w-5 place-items-center rounded-full bg-[var(--surface-3)] text-muted hover:text-[var(--text)]"
            >
              <X size={11} />
            </button>
          ) : !checker && q && searchable ? (
            <button
              onClick={() => player.set({ q: '' })}
              className="grid h-5 w-5 place-items-center rounded-full bg-[var(--surface-3)] text-muted hover:text-[var(--text)]"
            >
              <X size={11} />
            </button>
          ) : (
            <button
              onClick={() => player.set({ palette: true })}
              title="Command palette"
              className="flex flex-none items-center gap-0.5"
            >
              <Kbd>Ctrl</Kbd>
              <Kbd>K</Kbd>
            </button>
          )}
        </label>
      </div>

      <div className="no-drag flex flex-1 items-center justify-end">
        <OfflinePill />
        <UpdateButton />
        <button
          onClick={() => player.set({ help: true })}
          title="Keyboard shortcuts (?)"
          className="mr-1 grid h-[34px] w-[34px] place-items-center rounded-[10px] text-muted hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
        >
          <Keyboard size={17} />
        </button>
        <div className="flex h-full self-start">
          <WinBtn onClick={() => window.api.win.minimize()} title="Minimise">
            <Minus size={15} />
          </WinBtn>
          <WinBtn onClick={() => window.api.win.maximize()} title={max ? 'Restore' : 'Maximise'}>
            {max ? (
              <span className="relative h-3 w-3">
                <Square size={9} className="absolute right-0 top-0" />
                <Square size={9} className="absolute bottom-0 left-0 bg-[var(--bg)]" />
              </span>
            ) : (
              <Square size={11} />
            )}
          </WinBtn>
          <WinBtn onClick={() => window.api.win.close()} title="Close" danger>
            <X size={16} />
          </WinBtn>
        </div>
      </div>
    </header>
  )
}

/** "channels, films and series", for what the open playlist holds */
function everything(lib: {
  sections: Partial<Record<'live' | 'movies' | 'series', unknown>>
}): string {
  const parts = [
    lib.sections.live && 'channels',
    lib.sections.movies && 'films',
    lib.sections.series && 'series'
  ].filter(Boolean) as string[]
  return parts.length > 1
    ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
    : (parts[0] ?? 'this playlist')
}

function WinBtn({
  onClick,
  title,
  danger,
  children
}: {
  onClick: () => void
  title: string
  danger?: boolean
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <button
      onClick={onClick}
      title={title}
      className={clsx(
        'grid h-10 w-12 place-items-center text-muted transition-colors',
        danger
          ? 'hover:bg-[#e81123] hover:text-white'
          : 'hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
      )}
    >
      {children}
    </button>
  )
}
