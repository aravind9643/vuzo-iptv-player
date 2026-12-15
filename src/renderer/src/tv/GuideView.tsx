import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  History,
  Play,
  Radio,
  Tv
} from 'lucide-react'
import clsx from 'clsx'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import type { PEpg, PItem } from '../../../shared/types'
import { Button, Empty, Spinner } from '../components/ui'
import { lastError, programmes, span, useGuideVersion, want } from '../lib/guide'
import { hm, useDebounced, useNow, useViewport } from '../lib/hooks'
import { play, playCatchup, usePlayer, visible } from '../lib/player'
import { useSettings } from '../lib/settings'
import { useOffKey } from '../lib/health'
import { ChannelLogo } from './Cards'
import { Categories } from './Categories'
import { go } from './nav'
import { Screen } from './Screen'

type Sel = { item: PItem; p: PEpg }
const canReplay = (item: PItem, p: PEpg, now: number, timeshift: boolean): boolean =>
  p.end <= now && !!item.archive && timeshift && now - p.start < item.archive * 864e5

/** TV guide: a preview of what's playing and the chosen programme, over a channels × time grid. */
export function GuideView(): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)!
  const group = usePlayer((s) => s.group)
  const q = useDebounced(usePlayer((s) => s.q))
  const favs = usePlayer((s) => s.favs)
  const recent = usePlayer((s) => s.recent)
  const lockKey = useSettings((s) => `${s.pinHash}|${s.unlocked}|${s.lockWords}`)
  const offKey = useOffKey()
  const items = useMemo(
    () => visible(lib, 'live', group, q, favs, recent),
    // the lock settings and hidden channels change what visible() returns
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lib, group, q, favs, recent, lockKey, offKey]
  )
  const [sel, setSel] = useState<Sel | null>(null)
  const noGuide = lib.kind === 'm3u' && !lib.epgUrl

  return (
    <div className="page-in flex h-full min-h-0">
      <Categories section="live" />
      <div className="flex min-w-0 flex-1 flex-col gap-4 p-4">
        <div className="flex h-[clamp(170px,26vh,240px)] flex-none gap-4">
          <div className="aspect-video h-full flex-none overflow-hidden rounded-2xl bg-[var(--surface)] ring-1 ring-[var(--line)]">
            <Screen idle="Pick a channel in the guide" compact />
          </div>
          <Info sel={sel} />
        </div>
        <div className="card min-h-0 flex-1 overflow-hidden">
          {noGuide ? (
            <Empty
              icon={<CalendarDays size={26} />}
              title="No programme guide"
              text="This playlist has no url-tvg in its header. Add an XMLTV guide address or file for it in Settings."
            >
              <Button variant="primary" onClick={() => go('settings')}>
                Open Settings
              </Button>
            </Empty>
          ) : (
            <Grid items={items} sel={sel} onSelect={setSel} />
          )}
        </div>
      </div>
    </div>
  )
}

/** The chosen programme, or what's on the playing channel. */
function Info({ sel }: { sel: Sel | null }): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)!
  const playing = usePlayer((s) => s.playing)
  useGuideVersion()
  const now = useNow()
  const live = playing?.section === 'live' ? playing.item : null
  const shown: Sel | null =
    sel ??
    (live
      ? ((p) => (p ? { item: live, p } : null))(
          (programmes(live.id) ?? []).find((p) => p.start <= now && p.end > now)
        )
      : null)
  if (!shown)
    return (
      <div className="card flex min-w-0 flex-1 items-center gap-4 p-6 text-muted">
        <span className="text-accent grid h-12 w-12 flex-none place-items-center rounded-xl bg-[var(--accent-soft)]">
          <CalendarDays size={22} />
        </span>
        <div>
          <div className="text-[14px] font-semibold text-[var(--text)]">What&apos;s on</div>
          <div className="text-[12.5px]">
            Click a programme to see it here. Double-click to watch it, live or from the archive.
          </div>
        </div>
      </div>
    )
  const { item, p } = shown
  const isLive = p.start <= now && p.end > now
  const replay = canReplay(item, p, now, !!lib.timeshift)
  const onAir = isLive && live?.id === item.id
  return (
    <div className="card relative flex min-w-0 flex-1 flex-col overflow-hidden p-5">
      <div className="flex items-center gap-2.5">
        <ChannelLogo item={item} className="h-8 w-8" />
        <span className="min-w-0 truncate text-[12.5px] font-medium text-muted">{item.name}</span>
        {isLive && (
          <span className="flex flex-none items-center gap-1 rounded-md bg-live px-1.5 py-0.5 text-[9.5px] font-bold tracking-wider text-white">
            <span className="live-dot" /> LIVE
          </span>
        )}
        <span className="tnum ml-auto flex-none text-[12px] text-faint">
          {new Date(p.start).toLocaleDateString([], {
            weekday: 'short',
            day: 'numeric',
            month: 'short'
          })}{' '}
          · {hm(p.start)}–{hm(p.end)}
        </span>
      </div>
      <div className="display mt-3 line-clamp-1 text-[21px] font-semibold">{p.title}</div>
      {isLive && (
        <div className="mt-2 flex items-center gap-2.5 text-[11.5px] text-faint">
          <span className="h-1 max-w-[260px] flex-1 overflow-hidden rounded-full bg-[var(--surface-3)]">
            <span
              className="block h-full rounded-full bg-[var(--accent)]"
              style={{ width: `${(100 * (now - p.start)) / (p.end - p.start)}%` }}
            />
          </span>
          {Math.max(1, Math.round((p.end - now) / 60000))} min left
        </div>
      )}
      {p.desc && (
        <p className="mt-2 line-clamp-3 text-[12.5px] leading-relaxed text-muted">{p.desc}</p>
      )}
      <div className="mt-auto flex gap-2 pt-3">
        {isLive && !onAir && (
          <Button
            size="sm"
            variant="primary"
            icon={<Play size={13} fill="currentColor" />}
            onClick={() => void play(item, 'live')}
          >
            Watch live
          </Button>
        )}
        {replay && (
          <Button
            size="sm"
            variant="primary"
            icon={<History size={13} />}
            onClick={() => playCatchup(item, p)}
          >
            Watch from the start
          </Button>
        )}
        {p.start > now && (
          <span className="inline-flex items-center gap-1.5 text-[12.5px] text-muted">
            <Clock size={13} /> Starts in {fmtIn(p.start - now)}
          </span>
        )}
        {onAir && (
          <span className="text-accent inline-flex items-center gap-1.5 text-[12.5px] font-medium">
            Playing now
          </span>
        )}
      </div>
    </div>
  )
}
const fmtIn = (ms: number): string => {
  const m = Math.round(ms / 60000)
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ''}`
}

/* ================================================================ grid */
const ROW = 60
const PX = 5 // pixels per minute
const NAME_W = 224
const HEAD = 40

function Grid({
  items,
  sel,
  onSelect
}: {
  items: PItem[]
  sel: Sel | null
  onSelect: (s: Sel) => void
}): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)!
  const source = usePlayer((s) => s.source)
  const playingId = usePlayer((s) => (s.playing?.section === 'live' ? s.playing.item.id : ''))
  useGuideVersion()
  const now = useNow()
  const [day, setDay] = useState(0)
  // today: two hours ago to fourteen ahead; other days: midnight to midnight. Moves on the hour.
  const hour = Math.floor(now / 3600_000)
  const { from, to } = useMemo(() => {
    const at = hour * 3600_000
    if (day === 0) {
      const d = new Date(at - 2 * 3600_000)
      d.setMinutes(0, 0, 0)
      return { from: d.getTime(), to: d.getTime() + 16 * 3600_000 }
    }
    const d = new Date(at)
    d.setHours(0, 0, 0, 0)
    d.setDate(d.getDate() + day)
    return { from: d.getTime(), to: d.getTime() + 24 * 3600_000 }
  }, [day, hour])
  const ref = useRef<HTMLDivElement>(null)
  const vp = useViewport(ref, ROW)
  const [loading, setLoading] = useState(false)

  const nowX = ((now - from) / 60000) * PX
  const toNow = (smooth = true): void =>
    ref.current?.scrollTo({ left: Math.max(0, nowX - 160), behavior: smooth ? 'smooth' : 'auto' })
  useEffect(() => {
    if (day === 0) toNow(false)
    else ref.current?.scrollTo({ left: ((18 * 60) / 1) * PX - 400 }) // evenings first on other days
  }, [from]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    ref.current?.scrollTo({ top: 0 })
  }, [items])

  const first = Math.max(0, Math.floor(vp.top / ROW) - 4)
  const last = Math.min(items.length, Math.ceil((vp.top + vp.h) / ROW) + 4)
  const shown = items.slice(first, last)
  useEffect(() => {
    if (!shown.length) return
    const missing = shown.some((i) => !programmes(i.id))
    const t = setTimeout(() => {
      if (missing) setLoading(true)
      void want(lib, source, shown, ...span()).finally(() => setLoading(false))
    }, 120)
    return () => clearTimeout(t)
  }, [lib, source, first, last, items]) // eslint-disable-line react-hooks/exhaustive-deps

  const width = ((to - from) / 60000) * PX
  const hours = Array.from(
    { length: Math.round((to - from) / 3600_000) },
    (_, i) => from + i * 3600_000
  )
  const days = [-2, -1, 0, 1, 2, 3]

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-12 flex-none items-center gap-2 border-b border-line px-3">
        <div className="no-scrollbar flex gap-1 overflow-x-auto">
          {days.map((d) => {
            const dt = new Date(now)
            dt.setDate(dt.getDate() + d)
            return (
              <button
                key={d}
                onClick={() => setDay(d)}
                className={clsx(
                  'h-8 flex-none rounded-lg px-3 text-[12.5px] font-medium transition-colors',
                  d === day
                    ? 'text-accent bg-[var(--accent-soft)]'
                    : 'text-muted hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
                )}
              >
                {d === 0
                  ? 'Today'
                  : d === -1
                    ? 'Yesterday'
                    : d === 1
                      ? 'Tomorrow'
                      : dt.toLocaleDateString([], { weekday: 'short', day: 'numeric' })}
              </button>
            )
          })}
        </div>
        <div className="flex-1" />
        {loading && <Spinner className="h-3.5 w-3.5" />}
        <span className="tnum text-[11.5px] text-faint">
          {items.length.toLocaleString()} channels
        </span>
        {day === 0 && (
          <Button size="sm" variant="secondary" icon={<Radio size={13} />} onClick={() => toNow()}>
            Now
          </Button>
        )}
        <div className="flex">
          <button
            title="Earlier"
            onClick={() => ref.current?.scrollBy({ left: -60 * PX * 2, behavior: 'smooth' })}
            className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-[var(--surface-2)]"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            title="Later"
            onClick={() => ref.current?.scrollBy({ left: 60 * PX * 2, behavior: 'smooth' })}
            className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-[var(--surface-2)]"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
      {!items.length ? (
        <Empty
          icon={<Tv size={26} />}
          title="No channels here"
          text="Try another category, or clear the search."
        />
      ) : (
        <div ref={ref} className="relative min-h-0 flex-1 overflow-auto">
          <div
            style={{ width: width + NAME_W, height: items.length * ROW + HEAD }}
            className="relative"
          >
            {/* time ruler */}
            <div
              className="sticky top-0 z-20 flex border-b border-line bg-[var(--surface)]"
              style={{ width: width + NAME_W, height: HEAD }}
            >
              <div
                className="sticky left-0 z-10 flex flex-none items-center border-r border-line bg-[var(--surface)] px-4 text-[12px] font-semibold"
                style={{ width: NAME_W }}
              >
                {new Date(from).toLocaleDateString([], {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'short'
                })}
              </div>
              {hours.map((h) => (
                <div
                  key={h}
                  className="tnum relative flex-none border-l border-line px-2 pt-[11px] text-[11.5px] text-muted"
                  style={{ width: 60 * PX }}
                >
                  {hm(h)}
                  <span className="absolute bottom-0 left-1/2 h-1.5 w-px bg-[var(--line-2)]" />
                </div>
              ))}
              {now > from && now < to && (
                <span
                  className="pointer-events-none absolute bottom-0 h-2.5 w-2.5 -translate-x-1/2 translate-y-1/2 rounded-full bg-[var(--accent)] ring-2 ring-[var(--surface)]"
                  style={{ left: NAME_W + nowX + 1 }}
                />
              )}
            </div>
            {/* now line: under the programmes, so their titles stay readable */}
            {now > from && now < to && (
              <div
                className="pointer-events-none absolute bottom-0 z-0 w-0.5 bg-[var(--accent)]"
                style={{ left: NAME_W + nowX, top: HEAD }}
              />
            )}
            {shown.map((it, k) => (
              <GuideRow
                key={it.id}
                it={it}
                y={HEAD + (first + k) * ROW}
                width={width}
                from={from}
                to={to}
                now={now}
                on={playingId === it.id}
                selStart={sel?.item.id === it.id ? sel.p.start : -1}
                timeshift={!!lib.timeshift}
                onSelect={onSelect}
              />
            ))}
          </div>
        </div>
      )}
      {lastError && (
        <div className="border-t border-line px-4 py-2 text-[12px] text-bad">{lastError}</div>
      )}
    </div>
  )
}

const GuideRow = memo(function GuideRow({
  it,
  y,
  width,
  from,
  to,
  now,
  on,
  selStart,
  timeshift,
  onSelect
}: {
  it: PItem
  y: number
  width: number
  from: number
  to: number
  now: number
  on: boolean
  selStart: number
  timeshift: boolean
  onSelect: (s: Sel) => void
}): React.JSX.Element {
  const list = programmes(it.id)
  return (
    <div
      className="absolute left-0 flex border-b border-line"
      style={{ top: y, height: ROW, width: width + NAME_W }}
    >
      <button
        onClick={() => void play(it, 'live')}
        title={`Watch ${it.name}`}
        className={clsx(
          'sticky left-0 z-10 flex flex-none items-center gap-2.5 border-r border-line bg-[var(--surface)] px-3 text-left transition-colors hover:bg-[var(--surface-2)]',
          on && 'shadow-[inset_3px_0_0_var(--accent)]'
        )}
        style={{ width: NAME_W }}
      >
        <ChannelLogo item={it} className="h-9 w-9" />
        <span
          className={clsx(
            'min-w-0 flex-1 truncate text-[12.5px] font-medium',
            on && 'text-accent font-semibold'
          )}
        >
          {it.num !== undefined && <span className="tnum mr-1 text-faint">{it.num}</span>}
          {it.name}
        </span>
        {it.archive ? <History size={12} className="flex-none text-faint" /> : null}
      </button>
      <div className="relative flex-1">
        {!list ? (
          <div className="shimmer absolute inset-y-2 left-2 right-2 rounded-lg opacity-60" />
        ) : !list.length ? (
          <div className="absolute inset-y-2 left-2 flex items-center px-3 text-[12px] text-faint">
            No guide for this channel
          </div>
        ) : (
          list.map((p) => {
            if (p.end <= from || p.start >= to) return null
            const l = ((Math.max(p.start, from) - from) / 60000) * PX
            const w = ((Math.min(p.end, to) - Math.max(p.start, from)) / 60000) * PX
            const live = p.start <= now && p.end > now
            const past = p.end <= now
            const replay = canReplay(it, p, now, timeshift)
            const picked = selStart === p.start
            return (
              <button
                key={p.start}
                title={`${p.title} · ${hm(p.start)}–${hm(p.end)}${replay ? ' · double-click to watch from the start' : live ? ' · double-click to watch' : ''}`}
                onClick={() => onSelect({ item: it, p })}
                onDoubleClick={() =>
                  live ? play(it, 'live') : replay ? playCatchup(it, p) : undefined
                }
                className={clsx(
                  'absolute inset-y-1.5 overflow-clip rounded-[10px] border px-2.5 text-left transition-colors',
                  live
                    ? 'border-[var(--accent-line)] bg-[var(--accent-soft)]'
                    : past
                      ? 'border-transparent bg-[var(--surface-2)]/50 text-muted'
                      : 'border-line bg-[var(--surface-2)] hover:border-[var(--line-2)] hover:bg-[var(--surface-3)]',
                  picked && 'ring-2 ring-[var(--accent)]'
                )}
                style={{ left: l + 1, width: Math.max(4, w - 3) }}
              >
                {live && (
                  <div
                    className="absolute inset-y-0 left-0 bg-[var(--accent)]/10"
                    style={{ width: `${(100 * (now - p.start)) / (p.end - p.start)}%` }}
                  />
                )}
                {/* sticks to the left edge, so a programme that began off-screen keeps its title visible */}
                <div className="sticky w-fit max-w-full" style={{ left: NAME_W + 10 }}>
                  <div className="relative truncate text-[12.5px] font-medium">
                    {replay && <History size={11} className="text-accent mr-1 inline" />}
                    {p.title}
                  </div>
                  <div className="tnum relative truncate text-[11px] text-faint">
                    {hm(p.start)} – {hm(p.end)}
                  </div>
                </div>
              </button>
            )
          })
        )}
      </div>
    </div>
  )
})
