import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeft,
  Clock,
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
  play,
  player,
  setFmt,
  step,
  toggleFav,
  usePlayer,
  visible,
  zap
} from '../lib/player'
import { Button, Seg, Spinner, spring, useDebounced } from './ui'
import { VideoPlayer } from './VideoPlayer'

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
      <h1 className="grad-text text-[30px] font-semibold tracking-tight">What would you like to watch?</h1>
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
  const source = usePlayer((s) => s.source)
  const q = useDebounced(q0)
  const sec = lib.sections[section]
  const items = useMemo(
    () => visible(lib, section, group, q, favs, recent),
    [lib, section, group, q, favs, recent]
  )
  const [gq, setGq] = useState('')
  const groups = useMemo(() => {
    const t = gq.trim().toLowerCase()
    const counts = new Map<string, number>()
    for (const i of sec?.items ?? []) counts.set(i.group, (counts.get(i.group) ?? 0) + 1)
    return (sec?.groups ?? [])
      .filter((g) => !t || g.toLowerCase().includes(t))
      .map((g) => [g, counts.get(g) ?? 0] as const)
  }, [sec, gq])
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
        {lib.note && (
          <div className="border-t border-line px-3 py-2 text-[11px] text-faint">{lib.note}</div>
        )}
      </aside>

      {/* items */}
      <div className="flex w-[330px] flex-none flex-col border-r border-line">
        <div className="border-b border-line p-2">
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
            {items.length.toLocaleString()} {items.length === 1 ? 'item' : 'items'}
          </div>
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

      {/* screen */}
      <div className="relative min-w-0 flex-1 bg-black">
        {playing?.url ? (
          <VideoPlayer
            key={playing.url}
            url={playing.url}
            title={playing.episode?.title || playing.item.name}
            sub={sub}
            live={isLive}
            logo={playing.item.logo}
            onPrev={
              isLive || (!playing.episode && playing.section !== 'series')
                ? () => step(-1)
                : undefined
            }
            onNext={
              isLive || (!playing.episode && playing.section !== 'series')
                ? () => step(1)
                : undefined
            }
          >
            {isLive && playing.item.ref && lib.kind !== 'm3u' && (
              <NowNext source={source} kind={lib.kind} item={playing.item} />
            )}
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
              <div className="mt-1 text-[12.5px] text-white/45">or type a channel number</div>
            </div>
          </div>
        )}
        <AnimatePresence>
          {typed && (
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="tnum absolute right-6 top-6 rounded-2xl bg-black/75 px-5 py-2 text-[34px] font-bold text-white backdrop-blur"
            >
              {typed}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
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
    const el = ref.current!
    const ro = new ResizeObserver(() => setH(el.clientHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    ref.current?.scrollTo({ top: 0 })
  }, [items])
  const from = Math.max(0, Math.floor(top / ROW) - 8)
  const to = Math.min(items.length, Math.ceil((top + h) / ROW) + 8)
  if (!items.length)
    return <div className="p-8 text-center text-[13px] text-muted">Nothing here.</div>
  return (
    <div
      ref={ref}
      onScroll={(e) => setTop(e.currentTarget.scrollTop)}
      className="h-full overflow-auto"
    >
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
                  <button
                    key={e.id}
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
                )
              })}
          </div>
        </>
      )}
    </div>
  )
}

function NowNext({
  source,
  kind,
  item
}: {
  source: string
  kind: 'xtream' | 'stalker'
  item: PItem
}): React.JSX.Element | null {
  const [list, setList] = useState<PEpg[]>([])
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    let alive = true
    const load = (): void =>
      void window.api.player.epg(source, kind, item.ref!).then((l) => alive && setList(l))
    load()
    const t = setInterval(load, 5 * 60_000)
    const c = setInterval(() => setNow(Date.now()), 30_000)
    return () => {
      alive = false
      clearInterval(t)
      clearInterval(c)
    }
  }, [source, kind, item.ref])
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
