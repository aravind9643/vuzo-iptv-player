import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeft,
  CalendarDays,
  Download as DownloadIcon,
  Lock,
  LockOpen,
  Clock,
  LayoutGrid,
  List,
  Film,
  Heart,
  Library,
  Play,
  Radio,
  Search,
  Trash2,
  Tv,
  X
} from 'lucide-react'
import clsx from 'clsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PEpg, PItem, PSection } from '../../../shared/types'
import {
  FAV,
  RECENT,
  forgetSource,
  openSource,
  download,
  play,
  player,
  resume,
  saveProgress,
  setLayout,
  setFmt,
  step,
  toggleFav,
  usePlayer,
  visible,
  zap
} from '../lib/player'
import { Button, Seg, Spinner, spring, useDebounced } from './ui'
import { VideoPlayer } from './VideoPlayer'
import { Guide } from './Guide'
import { programmes, useGuideVersion, want } from '../lib/guide'
import { toast } from '../lib/store'
import { locked, relock, unlock, useSettings } from '../lib/settings'

const SECTION: Record<PSection, { label: string; icon: typeof Tv }> = {
  live: { label: 'Live TV', icon: Radio },
  movies: { label: 'Movies', icon: Film },
  series: { label: 'Series', icon: Library }
}

export function PlayerView(): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)
  const loading = usePlayer((s) => s.loading)
  const error = usePlayer((s) => s.error)
  if (!lib) return <SourcePicker loading={loading} error={error} />
  return <Browser />
}

/* ---------------- choose what to watch ---------------- */
function SourcePicker({ loading, error }: { loading: boolean; error: string }): React.JSX.Element {
  const sources = usePlayer((s) => s.sources)
  const fmt = usePlayer((s) => s.fmt)
  const [text, setText] = useState('')
  return (
    <div className="mx-auto max-w-[860px] px-8 py-10">
      <h1 className="grad-text text-[30px] font-semibold tracking-tight">
        What would you like to watch?
      </h1>
      <p className="mb-6 text-[13.5px] text-muted">
        Paste an M3U playlist, an Xtream account or a Stalker portal with its MAC. Your last source
        opens automatically next time.
      </p>
      <div className="glow-border glass rounded-2xl p-4">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || !e.shiftKey) && text.trim()) {
              e.preventDefault()
              void openSource(text)
            }
          }}
          rows={3}
          placeholder={
            'http://server:port/get.php?username=…&password=…\nhttp://portal.tv/c/ 00:1A:79:XX:XX:XX\nhttps://example.com/playlist.m3u'
          }
          className="mono w-full resize-none bg-transparent text-[13px] outline-none placeholder:text-faint"
        />
        <div className="mt-2 flex items-center gap-2">
          <span className="text-[12px] text-faint">Xtream live format</span>
          <Seg
            size="sm"
            value={fmt}
            onChange={setFmt}
            options={[
              { v: 'ts', label: 'MPEG-TS' },
              { v: 'm3u8', label: 'HLS' }
            ]}
          />
          <div className="flex-1" />
          <Button
            variant="primary"
            disabled={!text.trim() || loading}
            icon={loading ? <Spinner /> : <Play size={15} fill="currentColor" />}
            onClick={() => openSource(text)}
          >
            {loading ? 'Loading…' : 'Open'}
          </Button>
        </div>
      </div>
      {loading && (
        <div className="mt-4 text-[13px] text-muted">
          Loading channels, movies and series… big servers can take up to a minute.
        </div>
      )}
      {error && (
        <div className="mt-4 rounded-xl bg-bad/10 px-4 py-3 text-[13px] text-bad">{error}</div>
      )}

      {sources.length > 0 && (
        <div className="mt-8">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-faint">
            Recent sources
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {sources.map((s, n) => (
              <motion.div
                key={s.source}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ ...spring, delay: n * 0.03 }}
                onClick={() => !loading && openSource(s.source)}
                className="glass group flex cursor-pointer items-center gap-3 rounded-2xl px-4 py-3 hover:border-[var(--line-2)]"
              >
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                  <Tv size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13.5px] font-medium">{s.title}</div>
                  <div className="text-[11.5px] uppercase tracking-wider text-faint">{s.kind}</div>
                </div>
                <button
                  title="Forget"
                  onClick={(e) => {
                    e.stopPropagation()
                    forgetSource(s.source)
                  }}
                  className="rounded-lg p-1.5 text-faint opacity-0 hover:bg-panel2 hover:text-bad group-hover:opacity-100"
                >
                  <Trash2 size={14} />
                </button>
              </motion.div>
            ))}
          </div>
        </div>
      )}
      <div className="mt-8 text-[12px] text-faint">
        Keys while watching: Space play/pause · F full screen · M mute · ↑↓ volume · ←→ seek · [ ]
        or PgUp/PgDn channel · digits jump to a channel · A aspect · I info · R reload
      </div>
    </div>
  )
}

/* ---------------- library + player ---------------- */
function Browser(): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)!
  const section = usePlayer((s) => s.section)
  const group = usePlayer((s) => s.group)
  const q0 = usePlayer((s) => s.q)
  const favs = usePlayer((s) => s.favs)
  const recent = usePlayer((s) => s.recent)
  const playing = usePlayer((s) => s.playing)
  const series = usePlayer((s) => s.series)
  const q = useDebounced(q0)
  const sec = lib.sections[section]
  const lockKey = useSettings((s) => `${s.pinHash}|${s.unlocked}|${s.lockWords}`)
  const items = useMemo(
    () => visible(lib, section, group, q, favs, recent),
    [lib, section, group, q, favs, recent, lockKey] // eslint-disable-line react-hooks/exhaustive-deps
  )
  const [gq, setGq] = useState('')
  const groups = useMemo(() => {
    const t = gq.trim().toLowerCase()
    const counts = new Map<string, number>()
    for (const i of sec?.items ?? []) counts.set(i.group, (counts.get(i.group) ?? 0) + 1)
    return (sec?.groups ?? [])
      .filter((g) => !locked(g) && (!t || g.toLowerCase().includes(t)))
      .map((g) => [g, counts.get(g) ?? 0] as const)
  }, [sec, gq, lockKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const hidden = useMemo(() => (sec?.groups ?? []).filter((g) => locked(g)).length, [sec, lockKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const pinSet = useSettings((s) => !!s.pinHash)
  const unlocked = useSettings((s) => s.unlocked)
  const favN = useMemo(
    () => (sec?.items ?? []).filter((i) => favs.includes(i.id)).length,
    [sec, favs]
  )
  const recN = useMemo(
    () => (sec?.items ?? []).filter((i) => recent.includes(i.id)).length,
    [sec, recent]
  )

  // type a channel number to jump to it
  const digits = useRef('')
  const digitT = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [typed, setTyped] = useState('')
  useEffect(() => {
    const k = (e: KeyboardEvent): void => {
      if (/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName) || e.ctrlKey || e.metaKey)
        return
      if (!/^\d$/.test(e.key)) return
      digits.current += e.key
      setTyped(digits.current)
      clearTimeout(digitT.current)
      digitT.current = setTimeout(() => {
        zap(Number(digits.current))
        digits.current = ''
        setTyped('')
      }, 1100)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])

  const isLive = playing?.section === 'live'
  const sub = playing
    ? playing.episode
      ? `${playing.item.name} · S${playing.episode.season} E${playing.episode.num}`
      : playing.item.group
    : ''

  const mode = usePlayer((s) => s.mode)
  const layout = usePlayer((s) => s.layout)
  const externals = usePlayer((s) => s.externals)
  const guide = section === 'live' && mode === 'guide'
  const posters = section !== 'live' && layout === 'grid'
  const zapping = isLive && !playing?.catchup
  const screen = (
    <div className="relative h-full bg-black">
      {playing?.url ? (
        <VideoPlayer
          key={playing.url}
          url={playing.url}
          title={playing.catchup?.title || playing.episode?.title || playing.item.name}
          sub={playing.catchup ? `${playing.item.name} · from the archive` : sub}
          live={zapping}
          logo={playing.item.logo}
          onPrev={
            zapping || (!playing.episode && playing.section !== 'series')
              ? () => step(-1)
              : undefined
          }
          onNext={
            zapping || (!playing.episode && playing.section !== 'series')
              ? () => step(1)
              : undefined
          }
          onProgress={saveProgress}
          extra={[
            ...(!zapping && !playing.catchup
              ? [
                  <button
                    key="dl"
                    title="Download"
                    onClick={() => void download(playing.item, playing.episode)}
                    className="grid h-9 w-9 place-items-center rounded-xl text-white/90 hover:bg-white/15"
                  >
                    <DownloadIcon size={17} />
                  </button>
                ]
              : []),
            ...externals.map((app) => (
              <button
                key={app}
                title={`Open in ${app.toUpperCase()}`}
                onClick={async () => {
                  const r = await window.api.player.external(app, playing.url, playing.item.name)
                  if (r.error) toast(r.error, 'bad')
                  else toast(`Opened in ${app.toUpperCase()}`, 'ok')
                }}
                className="grid h-9 place-items-center rounded-xl px-2 text-[11px] font-bold text-white/90 hover:bg-white/15"
              >
                {app.toUpperCase()}
              </button>
            ))
          ]}
        >
          {zapping && (lib.kind !== 'm3u' || lib.epgUrl) ? <NowNext item={playing.item} /> : null}
        </VideoPlayer>
      ) : playing ? (
        <div className="grid h-full place-items-center text-white/60">
          <Spinner className="h-8 w-8" />
        </div>
      ) : (
        <div className="grid h-full place-items-center">
          <div className="text-center">
            <motion.div
              animate={{ y: [0, -6, 0] }}
              transition={{ repeat: Infinity, duration: 3, ease: 'easeInOut' }}
              className="mx-auto mb-4 grid h-20 w-20 place-items-center rounded-3xl bg-gradient-to-br from-brand-1/30 to-brand-2/30"
            >
              <Tv size={36} className="text-white/80" />
            </motion.div>
            <div className="text-[15px] font-medium text-white/85">Pick something to watch</div>
            <div className="mt-1 text-[12.5px] text-white/45">
              type a channel number, or press Ctrl+K to search everything
            </div>
          </div>
        </div>
      )}
    </div>
  )

  return (
    <div className="flex h-[calc(100vh-44px)] min-h-0">
      {/* categories */}
      <aside className="flex w-[230px] flex-none flex-col border-r border-line">
        <div className="flex items-center gap-2 border-b border-line px-3 py-3">
          <button
            title="Choose another source"
            onClick={() => player.set({ lib: null, playing: null, series: null })}
            className="rounded-lg p-1.5 text-muted hover:bg-panel2 hover:text-[var(--text)]"
          >
            <ArrowLeft size={16} />
          </button>
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold">{lib.title}</div>
            <div className="text-[10.5px] uppercase tracking-wider text-faint">{lib.kind}</div>
          </div>
        </div>
        <div className="flex gap-1 px-2 pt-2">
          {(Object.keys(SECTION) as PSection[])
            .filter((k) => lib.sections[k])
            .map((k) => {
              const I = SECTION[k].icon
              return (
                <button
                  key={k}
                  onClick={() => player.set({ section: k, group: '', q: '', series: null })}
                  className={clsx(
                    'relative flex flex-1 flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-medium transition-colors',
                    section === k ? 'text-[var(--text)]' : 'text-faint hover:text-muted'
                  )}
                >
                  {section === k && (
                    <motion.span
                      layoutId="psec"
                      transition={spring}
                      className="absolute inset-0 rounded-xl bg-[var(--accent-soft)]"
                    />
                  )}
                  <I
                    size={16}
                    className={clsx('relative', section === k && 'text-[var(--accent)]')}
                  />
                  <span className="relative">{SECTION[k].label}</span>
                </button>
              )
            })}
        </div>
        <div className="px-2 pt-2">
          {section === 'live' ? (
            <Seg
              full
              size="sm"
              value={mode}
              onChange={(m) => player.set({ mode: m })}
              options={[
                {
                  v: 'browse',
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <List size={13} /> Channels
                    </span>
                  )
                },
                {
                  v: 'guide',
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays size={13} /> TV guide
                    </span>
                  )
                }
              ]}
            />
          ) : (
            <Seg
              full
              size="sm"
              value={layout}
              onChange={setLayout}
              options={[
                {
                  v: 'grid',
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <LayoutGrid size={13} /> Posters
                    </span>
                  )
                },
                {
                  v: 'list',
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <List size={13} /> List
                    </span>
                  )
                }
              ]}
            />
          )}
        </div>
        <div className="px-2 py-2">
          <input
            value={gq}
            onChange={(e) => setGq(e.target.value)}
            placeholder="Find a category"
            className="field h-8 w-full px-2.5 text-[12.5px]"
          />
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-2 pb-3">
          <Group
            active={group === ''}
            onClick={() => player.set({ group: '' })}
            label="All"
            n={sec?.items.length ?? 0}
          />
          <Group
            active={group === FAV}
            onClick={() => player.set({ group: FAV })}
            label="Favourites"
            n={favN}
            icon={<Heart size={13} />}
          />
          <Group
            active={group === RECENT}
            onClick={() => player.set({ group: RECENT })}
            label="Recently watched"
            n={recN}
            icon={<Clock size={13} />}
          />
          <div className="my-2 border-t border-line" />
          {groups.map(([g, n]) => (
            <Group
              key={g}
              active={group === g}
              onClick={() => player.set({ group: g })}
              label={g}
              n={n}
            />
          ))}
        </div>
        {pinSet && (hidden > 0 || unlocked) && (
          <div className="border-t border-line px-3 py-2">
            {unlocked ? (
              <button
                onClick={relock}
                className="inline-flex items-center gap-1.5 text-[12px] text-muted hover:text-[var(--text)]"
              >
                <LockOpen size={13} /> Unlocked · lock again
              </button>
            ) : (
              <PinPrompt hidden={hidden} />
            )}
          </div>
        )}
        {lib.note && (
          <div className="border-t border-line px-3 py-2 text-[11px] text-faint">{lib.note}</div>
        )}
      </aside>

      {guide ? (
        <div className="flex min-w-0 flex-1 flex-col">
          {playing && <div className="h-[42%] flex-none border-b border-line">{screen}</div>}
          <div className="min-h-0 flex-1">
            <Guide items={items} />
          </div>
        </div>
      ) : posters ? (
        <div className="relative min-w-0 flex-1">
          {playing && playing.section === section ? (
            <>
              {screen}
              <button
                onClick={() => player.set({ playing: null })}
                className="absolute left-4 top-16 z-10 inline-flex items-center gap-1.5 rounded-xl bg-black/55 px-3 py-1.5 text-[12.5px] font-medium text-white backdrop-blur hover:bg-black/75"
              >
                <ArrowLeft size={14} /> Back to {SECTION[section].label.toLowerCase()}
              </button>
            </>
          ) : series ? (
            <div className="mx-auto h-full max-w-[900px]">
              <Episodes />
            </div>
          ) : (
            <PosterGrid
              items={items}
              section={section}
              favs={favs}
              head={<SearchBox q0={q0} section={section} n={items.length} />}
            />
          )}
        </div>
      ) : (
        <>
          <div className="flex w-[330px] flex-none flex-col border-r border-line">
            <div className="border-b border-line p-2">
              <SearchBox q0={q0} section={section} n={items.length} />
            </div>
            <AnimatePresence mode="wait" initial={false}>
              {series ? (
                <motion.div
                  key="eps"
                  initial={{ x: 30, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  exit={{ x: 30, opacity: 0 }}
                  className="min-h-0 flex-1"
                >
                  <Episodes />
                </motion.div>
              ) : (
                <motion.div
                  key="list"
                  initial={{ x: -30, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  exit={{ x: -30, opacity: 0 }}
                  className="min-h-0 flex-1"
                >
                  <VirtualList
                    items={items}
                    section={section}
                    playingId={playing?.item.id}
                    favs={favs}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div className="relative min-w-0 flex-1">{screen}</div>
        </>
      )}
      <AnimatePresence>
        {typed && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="tnum fixed right-8 top-16 z-30 rounded-2xl bg-black/75 px-5 py-2 text-[34px] font-bold text-white backdrop-blur"
          >
            {typed}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function Group({
  active,
  onClick,
  label,
  n,
  icon
}: {
  active: boolean
  onClick: () => void
  label: string
  n: number
  icon?: React.ReactNode
}): React.JSX.Element {
  return (
    <button
      onClick={onClick}
      className={clsx(
        'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] transition-colors',
        active
          ? 'bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
          : 'text-muted hover:bg-panel2 hover:text-[var(--text)]'
      )}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="tnum text-[11px] text-faint">{n.toLocaleString()}</span>
    </button>
  )
}

const ROW = 54
/** Only the rows on screen are drawn, so lists of tens of thousands stay smooth. */
function VirtualList({
  items,
  section,
  playingId,
  favs
}: {
  items: PItem[]
  section: PSection
  playingId?: string
  favs: string[]
}): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const [top, setTop] = useState(0)
  const [h, setH] = useState(600)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setH(el.clientHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    ref.current?.scrollTo({ top: 0 })
  }, [items])
  const from = Math.max(0, Math.floor(top / ROW) - 8)
  const to = Math.min(items.length, Math.ceil((top + h) / ROW) + 8)
  return (
    <div
      ref={ref}
      onScroll={(e) => setTop(e.currentTarget.scrollTop)}
      className="h-full overflow-auto"
    >
      {!items.length && <div className="p-8 text-center text-[13px] text-muted">Nothing here.</div>}
      <div style={{ height: items.length * ROW, position: 'relative' }}>
        {items.slice(from, to).map((it, k) => {
          const on = it.id === playingId
          const fav = favs.includes(it.id)
          return (
            <div
              key={it.id}
              style={{ top: (from + k) * ROW, height: ROW }}
              onClick={() => play(it, section)}
              className={clsx(
                'group absolute inset-x-1 flex cursor-pointer items-center gap-3 rounded-xl px-2.5 transition-colors',
                on ? 'bg-[var(--accent-soft)]' : 'hover:bg-panel2'
              )}
            >
              <div className="relative grid h-9 w-9 flex-none place-items-center overflow-hidden rounded-lg bg-panel2">
                {it.logo ? (
                  <img
                    src={it.logo}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-contain"
                    onError={(e) => (e.currentTarget.style.display = 'none')}
                  />
                ) : (
                  <Tv size={15} className="text-faint" />
                )}
                {on && (
                  <span className="absolute inset-0 grid place-items-center bg-black/50">
                    <span className="flex h-3 items-end gap-[2px]">
                      {[0, 1, 2].map((b) => (
                        <motion.span
                          key={b}
                          className="w-[3px] rounded-full bg-white"
                          animate={{ height: ['30%', '100%', '45%'] }}
                          transition={{
                            repeat: Infinity,
                            duration: 0.9,
                            delay: b * 0.15,
                            repeatType: 'mirror'
                          }}
                        />
                      ))}
                    </span>
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div
                  className={clsx(
                    'truncate text-[13px]',
                    on ? 'font-semibold text-[var(--accent)]' : 'font-medium'
                  )}
                >
                  {it.num !== undefined && section === 'live' && (
                    <span className="tnum mr-1.5 text-faint">{it.num}</span>
                  )}
                  {it.name}
                </div>
                <div className="truncate text-[11px] text-faint">
                  {[it.group, it.year, it.rating && `★ ${it.rating}`].filter(Boolean).join(' · ')}
                </div>
              </div>
              <button
                title={fav ? 'Remove from favourites' : 'Add to favourites'}
                onClick={(e) => {
                  e.stopPropagation()
                  toggleFav(it)
                }}
                className={clsx(
                  'rounded-lg p-1.5 transition-opacity',
                  fav
                    ? 'text-pink-500'
                    : 'text-faint opacity-0 hover:text-pink-400 group-hover:opacity-100'
                )}
              >
                <motion.span animate={{ scale: fav ? [1, 1.35, 1] : 1 }} className="block">
                  <Heart size={14} fill={fav ? 'currentColor' : 'none'} />
                </motion.span>
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Episodes(): React.JSX.Element {
  const series = usePlayer((s) => s.series)!
  const playing = usePlayer((s) => s.playing)
  const [season, setSeason] = useState('')
  const d = series.data
  const cur = season || d?.seasons[0] || ''
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start gap-3 border-b border-line p-3">
        <button
          onClick={() => player.set({ series: null })}
          className="mt-0.5 rounded-lg p-1 text-muted hover:bg-panel2"
        >
          <ArrowLeft size={15} />
        </button>
        {(d?.cover || series.item.logo) && (
          <img
            src={d?.cover || series.item.logo}
            alt=""
            className="h-20 w-14 flex-none rounded-lg object-cover"
          />
        )}
        <div className="min-w-0">
          <div className="text-[13.5px] font-semibold">{series.item.name}</div>
          <button
            onClick={() => player.set({ details: { item: series.item, section: 'series' } })}
            className="mt-0.5 text-[11.5px] text-[var(--accent)] hover:underline"
          >
            More info
          </button>
          {d?.plot && <div className="mt-1 line-clamp-3 text-[11.5px] text-muted">{d.plot}</div>}
        </div>
      </div>
      {!d ? (
        <div className="grid flex-1 place-items-center">
          <Spinner />
        </div>
      ) : d.error || !d.episodes.length ? (
        <div className="p-6 text-center text-[13px] text-muted">
          {d.error ?? 'No episodes found.'}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-1 border-b border-line p-2">
            {d.seasons.map((s) => (
              <button
                key={s}
                onClick={() => setSeason(s)}
                className={clsx(
                  'rounded-lg px-2.5 py-1 text-[12px] font-medium',
                  s === cur
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-muted hover:bg-panel2'
                )}
              >
                Season {s}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 space-y-1 overflow-auto p-2">
            {d.episodes
              .filter((e) => e.season === cur)
              .sort((a, b) => a.num - b.num)
              .map((e) => {
                const on = playing?.episode?.id === e.id
                return (
                  <div key={e.id} className="group/ep relative">
                    <button
                      onClick={() => play(series.item, 'series', e)}
                      className={clsx(
                        'flex w-full items-start gap-3 rounded-xl p-2 text-left transition-colors',
                        on ? 'bg-[var(--accent-soft)]' : 'hover:bg-panel2'
                      )}
                    >
                      <span className="tnum grid h-8 w-8 flex-none place-items-center rounded-lg bg-panel2 text-[12px] font-semibold">
                        {e.num}
                      </span>
                      <span className="min-w-0">
                        <span
                          className={clsx(
                            'block truncate text-[12.5px] font-medium',
                            on && 'text-[var(--accent)]'
                          )}
                        >
                          {e.title}
                        </span>
                        {(e.duration || e.plot) && (
                          <span className="line-clamp-2 text-[11px] text-faint">
                            {[e.duration, e.plot].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </span>
                    </button>
                    <button
                      title="Download this episode"
                      onClick={() => void download(series.item, e)}
                      className="absolute right-2 top-2 rounded-lg bg-[var(--panel-solid)] p-1.5 text-faint opacity-0 hover:text-[var(--text)] group-hover/ep:opacity-100"
                    >
                      <DownloadIcon size={14} />
                    </button>
                  </div>
                )
              })}
          </div>
        </>
      )}
    </div>
  )
}
function SearchBox({
  q0,
  section,
  n
}: {
  q0: string
  section: PSection
  n: number
}): React.JSX.Element {
  return (
    <div>
      <div className="field flex h-9 items-center gap-2 px-2.5">
        <Search size={14} className="text-faint" />
        <input
          value={q0}
          onChange={(e) => player.set({ q: e.target.value })}
          placeholder={`Search ${SECTION[section].label.toLowerCase()}`}
          className="w-full bg-transparent text-[12.5px] outline-none"
        />
        {q0 && (
          <button onClick={() => player.set({ q: '' })} className="text-faint hover:text-muted">
            <X size={13} />
          </button>
        )}
      </div>
      <div className="mt-1.5 px-1 text-[11px] text-faint">
        {n.toLocaleString()} {n === 1 ? 'item' : 'items'}
      </div>
    </div>
  )
}

const CARD_W = 168
const CARD_H = 300
/** Films and series as posters; only the rows on screen are drawn. */
function PosterGrid({
  items,
  section,
  favs,
  head
}: {
  items: PItem[]
  section: PSection
  favs: string[]
  head: React.ReactNode
}): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ w: 900, h: 700, top: 0 })
  const progress = usePlayer((s) => s.progress)
  const lib = usePlayer((s) => s.lib)!
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() =>
      setBox((b) => ({ ...b, w: el.clientWidth, h: el.clientHeight }))
    )
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const cont = progress.filter((p) => p.section === section)
  const byId = useMemo(
    () => new Map((lib.sections[section]?.items ?? []).map((i) => [i.id, i])),
    [lib, section]
  )
  const headH = cont.length ? 300 : 70
  const cols = Math.max(1, Math.floor((box.w - 40) / CARD_W))
  const rows = Math.ceil(items.length / cols)
  const r0 = Math.max(0, Math.floor((box.top - headH) / CARD_H) - 2)
  const r1 = Math.min(rows, Math.ceil((box.top - headH + box.h) / CARD_H) + 2)
  return (
    <div
      ref={ref}
      onScroll={(e) => setBox((b) => ({ ...b, top: e.currentTarget.scrollTop }))}
      className="h-full overflow-auto px-5"
    >
      <div
        className="sticky top-0 z-10 -mx-5 bg-[var(--bg)]/85 px-5 pb-2 pt-3 backdrop-blur"
        style={{ maxWidth: 'none' }}
      >
        <div className="max-w-[420px]">{head}</div>
      </div>
      {cont.length > 0 && (
        <div className="pb-2 pt-2" style={{ height: headH - 70 }}>
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-faint">
            Continue watching
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {cont.map((p) => {
              const it = byId.get(p.id.split(':')[0])
              if (!it) return null
              return (
                <motion.button
                  key={p.id}
                  whileHover={{ y: -3 }}
                  onClick={() => resume(p)}
                  className="glass w-[260px] flex-none overflow-hidden rounded-2xl text-left"
                >
                  <div className="relative h-[120px] bg-panel2">
                    {(p.episode?.image || it.logo) && (
                      <img
                        src={p.episode?.image || it.logo}
                        alt=""
                        className="h-full w-full object-cover"
                        onError={(e) => (e.currentTarget.style.display = 'none')}
                      />
                    )}
                    <div className="absolute inset-0 grid place-items-center bg-black/30 opacity-0 transition-opacity hover:opacity-100">
                      <Play size={30} fill="white" className="text-white" />
                    </div>
                    <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                      <div
                        className="h-full bg-gradient-to-r from-brand-1 to-brand-2"
                        style={{ width: `${(100 * p.pos) / p.dur}%` }}
                      />
                    </div>
                  </div>
                  <div className="px-3 py-2">
                    <div className="truncate text-[13px] font-medium">{it.name}</div>
                    <div className="truncate text-[11.5px] text-faint">
                      {p.episode ? `S${p.episode.season} E${p.episode.num} · ` : ''}
                      {Math.max(1, Math.round((p.dur - p.pos) / 60))} min left
                    </div>
                  </div>
                </motion.button>
              )
            })}
          </div>
        </div>
      )}
      {!items.length ? (
        <div className="py-16 text-center text-[13px] text-muted">Nothing here.</div>
      ) : (
        <div className="relative" style={{ height: rows * CARD_H }}>
          {items.slice(r0 * cols, r1 * cols).map((it, k) => {
            const n = r0 * cols + k
            const fav = favs.includes(it.id)
            return (
              <motion.div
                key={it.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: (k % cols) * 0.02 }}
                className="group absolute p-1.5"
                style={{
                  top: Math.floor(n / cols) * CARD_H,
                  left: (n % cols) * CARD_W,
                  width: CARD_W,
                  height: CARD_H
                }}
              >
                <button
                  onClick={() => player.set({ details: { item: it, section } })}
                  className="block w-full text-left"
                >
                  <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-panel2 shadow-[0_10px_30px_-15px_rgba(0,0,0,.6)] ring-1 ring-line transition-transform duration-300 group-hover:-translate-y-1 group-hover:ring-[var(--accent)]/50">
                    {it.logo ? (
                      <img
                        src={it.logo}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        onError={(e) => (e.currentTarget.style.display = 'none')}
                      />
                    ) : (
                      <div className="grid h-full place-items-center p-3 text-center text-[13px] font-semibold text-muted">
                        {it.name}
                      </div>
                    )}
                    <div className="absolute inset-0 grid place-items-center bg-gradient-to-t from-black/70 via-transparent opacity-0 transition-opacity group-hover:opacity-100">
                      <span className="grid h-12 w-12 place-items-center rounded-full bg-white/20 backdrop-blur">
                        {section === 'series' && !it.url ? (
                          <Library size={20} className="text-white" />
                        ) : (
                          <Play size={20} fill="white" className="text-white" />
                        )}
                      </span>
                    </div>
                    {it.rating && Number(it.rating) > 0 && (
                      <span className="absolute left-2 top-2 rounded-md bg-black/65 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber-300 backdrop-blur">
                        ★ {Number(it.rating).toFixed(1)}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 truncate text-[12.5px] font-medium">{it.name}</div>
                  <div className="truncate text-[11px] text-faint">
                    {[it.year, it.group].filter(Boolean).join(' · ')}
                  </div>
                </button>
                <button
                  title={fav ? 'Remove from favourites' : 'Add to favourites'}
                  onClick={() => toggleFav(it)}
                  className={clsx(
                    'absolute right-3 top-3 rounded-full bg-black/55 p-1.5 backdrop-blur transition-opacity',
                    fav ? 'text-pink-500' : 'text-white opacity-0 group-hover:opacity-100'
                  )}
                >
                  <Heart size={13} fill={fav ? 'currentColor' : 'none'} />
                </button>
              </motion.div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** Now / next for the channel on screen, from the guide (or the portal). */
function NowNext({ item }: { item: PItem }): React.JSX.Element | null {
  const lib = usePlayer((s) => s.lib)!
  const source = usePlayer((s) => s.source)
  useGuideVersion()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    void want(lib, source, [item], Date.now() - 3600_000, Date.now() + 6 * 3600_000)
    const c = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(c)
  }, [lib, source, item])
  const list: PEpg[] = programmes(item.id) ?? []
  const cur = list.find((e) => e.start <= now && e.end > now)
  const next = list.find((e) => e.start >= (cur?.end ?? now))
  if (!cur && !next) return null
  const hm = (t: number): string =>
    new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return (
    <motion.div
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl bg-black/45 px-3.5 py-2.5 backdrop-blur"
    >
      {cur && (
        <>
          <div className="flex items-baseline gap-2 text-[13px]">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-brand-2">
              Now
            </span>
            <span className="truncate font-semibold">{cur.title}</span>
            <span className="ml-auto whitespace-nowrap text-[11px] text-white/55">
              {hm(cur.start)}–{hm(cur.end)}
            </span>
          </div>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-gradient-to-r from-brand-1 to-brand-2"
              style={{ width: `${(100 * (now - cur.start)) / (cur.end - cur.start)}%` }}
            />
          </div>
          {cur.desc && (
            <div className="mt-1.5 line-clamp-2 text-[11.5px] text-white/60">{cur.desc}</div>
          )}
        </>
      )}
      {next && (
        <div className="mt-1.5 flex items-baseline gap-2 text-[12px] text-white/70">
          <span className="text-[10.5px] font-bold uppercase tracking-wider text-white/45">
            Next
          </span>
          <span className="truncate">{next.title}</span>
          <span className="ml-auto whitespace-nowrap text-[11px] text-white/45">
            {hm(next.start)}
          </span>
        </div>
      )}
    </motion.div>
  )
}

function PinPrompt({ hidden }: { hidden: number }): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [pin, setPin] = useState('')
  const [bad, setBad] = useState(false)
  if (!open)
    return (
      <button
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 text-[12px] text-muted hover:text-[var(--text)]"
      >
        <Lock size={13} /> {hidden} hidden · unlock
      </button>
    )
  return (
    <motion.form
      initial={{ opacity: 0, y: 4 }}
      animate={bad ? { x: [0, -8, 8, -5, 5, 0] } : { opacity: 1, y: 0 }}
      onSubmit={async (e) => {
        e.preventDefault()
        if (await unlock(pin)) setOpen(false)
        else {
          setBad(true)
          setPin('')
          setTimeout(() => setBad(false), 400)
        }
      }}
      className="flex gap-1.5"
    >
      <input
        autoFocus
        type="password"
        inputMode="numeric"
        value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
        placeholder="PIN"
        className="field h-8 w-full px-2.5 text-[12.5px]"
      />
      <Button size="sm" variant="primary" type="submit">
        Unlock
      </Button>
    </motion.form>
  )
}
