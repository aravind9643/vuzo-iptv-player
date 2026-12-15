import {
  ChevronLeft,
  ChevronRight,
  Heart,
  History,
  Maximize2,
  Minimize2,
  Play,
  Radio,
  Rows2,
  Rows4,
  SearchX
} from 'lucide-react'
import clsx from 'clsx'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import type { PEpg, PItem } from '../../../shared/types'
import { Button, Kbd, Spinner } from '../components/ui'
import { setAppearance, useAppearance } from '../lib/appearance'
import { programmes, span, useGuideVersion, want } from '../lib/guide'
import { hm, typing, useDebounced, useNow, useViewport } from '../lib/hooks'
import {
  FAV,
  RECENT,
  play,
  playCatchup,
  player,
  toggleFav,
  usePlayer,
  visible,
  zap
} from '../lib/player'
import { useSettings } from '../lib/settings'
import { getState } from '../lib/store'
import { type Health, isOff, useHealth, useOffKey } from '../lib/health'
import { ChannelLogo, LiveCard } from './Cards'
import { Categories } from './Categories'
import { HealthButtons, HealthDot, HealthProgress } from './Health'
import { focusCol } from './listNav'
import { Screen } from './Screen'

const pct = (p: PEpg, now: number): number =>
  Math.min(100, Math.max(0, (100 * (now - p.start)) / (p.end - p.start)))

/** "12 min left", "1 h 5 min left" */
function left(ms: number): string {
  const m = Math.max(1, Math.ceil(ms / 60000))
  return m < 60 ? `${m} min left` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''} left`
}

/** What a channel shows now, and after it. */
function nowNext(id: string, now: number): { cur?: PEpg; next?: PEpg } {
  const list = programmes(id) ?? []
  const cur = list.find((p) => p.start <= now && p.end > now)
  const next = list.find((p) => p.start >= (cur?.end ?? now))
  return { cur, next }
}

/** Live TV: categories · channels with what's on · player with the day's programmes. */
export function LiveView(): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)!
  const group = usePlayer((s) => s.group)
  const q = useDebounced(usePlayer((s) => s.q))
  const favs = usePlayer((s) => s.favs)
  const recent = usePlayer((s) => s.recent)
  const live = usePlayer((s) => (s.playing?.section === 'live' ? s.playing.item : null))
  const liveId = live?.id ?? ''
  const dense = useAppearance((a) => a.dense)
  const lockKey = useSettings((s) => `${s.pinHash}|${s.unlocked}|${s.lockWords}`)
  const offKey = useOffKey()
  const items = useMemo(
    () => visible(lib, 'live', group, q, favs, recent),
    // the lock settings and hidden channels change what visible() returns
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lib, group, q, favs, recent, lockKey, offKey]
  )
  const all = lib.sections.live?.items
  const byId = useMemo(() => new Map((all ?? []).map((i) => [i.id, i])), [all])

  // the channel picked in the list: its programmes show, a second click (or Enter) plays it
  const [sel, setSel] = useState(liveId)
  const [seen, setSeen] = useState(liveId)
  if (liveId !== seen) {
    setSeen(liveId)
    if (liveId) setSel(liveId)
  }
  const selItem = (sel && byId.get(sel)) || null
  const choose = (it: PItem): void => {
    if (it.id === sel && it.id !== liveId) void play(it, 'live')
    else setSel(it.id)
  }

  const [theater, setTheater] = useState(() => localStorage.getItem('live.theater') === '1')
  const toggleTheater = (): void => {
    localStorage.setItem('live.theater', theater ? '0' : '1')
    setTheater(!theater)
  }
  useDigits()
  useEffect(() => {
    const k = (e: KeyboardEvent): void => {
      const busy = getState().dialog || player.get().adding || player.get().palette
      if (e.key !== 't' || typing(e) || e.ctrlKey || e.metaKey || e.altKey || busy) return
      e.preventDefault()
      setTheater((t) => {
        localStorage.setItem('live.theater', t ? '0' : '1')
        return !t
      })
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])

  const label =
    group === ''
      ? 'All channels'
      : group === FAV
        ? 'Favourites'
        : group === RECENT
          ? 'Recently watched'
          : group
  const shown = selItem ?? live
  const recentLive = useMemo(
    () =>
      recent
        .map((id) => byId.get(id))
        .filter(Boolean)
        .slice(0, 6) as PItem[],
    [recent, byId]
  )

  return (
    <div className="page-in flex h-full min-h-0">
      {!theater && <Categories section="live" />}
      {!theater && (
        <div className="flex w-[352px] flex-none flex-col border-r border-line">
          <div className="flex h-12 flex-none items-center gap-1 pl-4 pr-2">
            <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{label}</span>
            <span className="tnum mr-1 rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[11px] text-muted">
              {items.length.toLocaleString()}
            </span>
            <HealthButtons items={items} label={label} />
            <button
              onClick={() => setAppearance({ dense: !dense })}
              data-tip={dense ? 'Two lines per channel' : 'One line per channel'}
              aria-label={dense ? 'Two lines per channel' : 'One line per channel'}
              className="press grid h-7 w-7 flex-none place-items-center rounded-lg text-muted hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            >
              {dense ? <Rows2 size={14} /> : <Rows4 size={14} />}
            </button>
          </div>
          <HealthProgress />
          <div className="min-h-0 flex-1">
            <Channels
              items={items}
              resetKey={`${group}|${q}`}
              dense={dense}
              sel={sel}
              showGroup={group === '' || group === FAV || group === RECENT || !!q}
              empty={group === FAV ? 'fav' : q ? 'search' : group === RECENT ? 'recent' : 'none'}
              onChoose={choose}
              onSelect={setSel}
            />
          </div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-4 p-4">
        {live || theater ? (
          <div
            className={clsx(
              'relative w-full flex-none overflow-hidden rounded-2xl bg-black shadow-[0_30px_60px_-30px_rgba(0,0,0,.9)] ring-1 ring-[var(--line)]',
              theater ? 'min-h-0 flex-1' : 'aspect-video max-h-[62%]'
            )}
          >
            <Screen />
          </div>
        ) : selItem ? (
          <Preview item={selItem} />
        ) : (
          <Idle recent={recentLive} list={items} label={label} />
        )}
        {!theater && shown && (
          <div className="card flex min-h-0 flex-1 flex-col overflow-hidden">
            <DayGuide key={shown.id} item={shown} live={live} />
          </div>
        )}
        {(live || theater) && (
          <div className="-mt-1 flex flex-none justify-end">
            <button
              onClick={toggleTheater}
              data-tip={theater ? 'Show channels and guide' : 'Video only'}
              data-key="T"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12px] text-muted hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            >
              {theater ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              {theater ? 'Show channels and guide' : 'Theater mode'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * Nothing playing or picked: what's on now, on the channels watched last and on the first ones
 * of the list, each a click away from playing.
 */
function Idle({
  recent,
  list,
  label
}: {
  recent: PItem[]
  list: PItem[]
  label: string
}): React.JSX.Element {
  const more = useMemo(() => {
    const seen = new Set(recent.map((r) => r.id))
    return list.filter((i) => !seen.has(i.id)).slice(0, Math.max(3, 9 - recent.length))
  }, [recent, list])
  return (
    <div className="card min-h-0 flex-1 overflow-y-auto p-6">
      <div className="flex items-center gap-3">
        <div className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-[var(--surface-2)] text-muted">
          <Radio size={19} />
        </div>
        <div className="min-w-0">
          <div className="text-[15px] font-semibold">Pick a channel to start watching</div>
          <div className="text-[12.5px] text-muted">
            Click a card to watch, or a channel in the list to see what’s on first. You can also
            type its number.
          </div>
        </div>
      </div>
      {recent.length > 0 && <Board title="Watched lately" items={recent} />}
      {more.length > 0 && <Board title={`On now · ${label}`} items={more} />}
    </div>
  )
}

function Board({ title, items }: { title: string; items: PItem[] }): React.JSX.Element {
  return (
    <section className="mt-6">
      <h3 className="eyebrow mb-2.5 text-faint">{title}</h3>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-3">
        {items.map((it) => (
          <LiveCard key={it.id} item={it} wide />
        ))}
      </div>
    </section>
  )
}

/** A channel picked but not playing: what's on, and Watch. */
function Preview({ item }: { item: PItem }): React.JSX.Element {
  useGuideVersion()
  const now = useNow()
  const { cur, next } = nowNext(item.id, now)
  return (
    <div className="relative grid aspect-video max-h-[62%] w-full flex-none place-items-center overflow-hidden rounded-2xl bg-[var(--surface)] ring-1 ring-[var(--line)]">
      <div className="flex max-w-[460px] flex-col items-center px-6 text-center">
        <ChannelLogo item={item} className="h-16 w-16" />
        <div className="mt-3 text-[17px] font-semibold">{item.name}</div>
        {cur ? (
          <div className="mt-2 w-full">
            <div className="truncate text-[13px]">{cur.title}</div>
            <div className="tnum mt-0.5 text-[11.5px] text-faint">
              {hm(cur.start)} – {hm(cur.end)} · {left(cur.end - now)}
            </div>
            <div className="mx-auto mt-2 h-[3px] w-48 overflow-hidden rounded-full bg-[var(--surface-3)]">
              <div
                className="h-full rounded-full bg-[var(--accent)]"
                style={{ width: `${pct(cur, now)}%` }}
              />
            </div>
            {next && (
              <div className="mt-2 truncate text-[11.5px] text-faint">
                Next {hm(next.start)} · {next.title}
              </div>
            )}
          </div>
        ) : (
          <div className="mt-1 text-[12px] text-faint">{item.group}</div>
        )}
        <div className="mt-5 flex items-center gap-3">
          <Button variant="primary" onClick={() => void play(item, 'live')}>
            <Play size={14} fill="currentColor" /> Watch
          </Button>
          <span className="text-[11.5px] text-faint">
            or press <Kbd>Enter</Kbd>
          </span>
        </div>
      </div>
    </div>
  )
}

const ROW = 64
const DENSE = 44
type EmptyKind = 'fav' | 'search' | 'recent' | 'none'

function Channels({
  items,
  resetKey,
  dense,
  sel,
  showGroup,
  empty,
  onChoose,
  onSelect
}: {
  items: PItem[]
  /** back to the top when this changes (another category or search) */
  resetKey: string
  dense: boolean
  sel: string
  /** the second line names the category when there's no programme (All, Favourites, search) */
  showGroup: boolean
  empty: EmptyKind
  onChoose: (i: PItem) => void
  onSelect: (id: string) => void
}): React.JSX.Element {
  const health = useHealth((s) => s.map)
  const lib = usePlayer((s) => s.lib)!
  const source = usePlayer((s) => s.source)
  const playingId = usePlayer((s) => s.playing?.item.id)
  const favs = usePlayer((s) => s.favs)
  const favSet = useMemo(() => new Set(favs), [favs])
  // the number that jumps to a channel: its own, else its place in the playlist
  const all = lib.sections.live?.items
  const pos = useMemo(() => new Map((all ?? []).map((i, k) => [i.id, i.num ?? k + 1])), [all])
  const digits = useMemo(() => {
    let max = 9
    for (const n of pos.values()) if (n > max) max = n
    return String(max).length
  }, [pos])
  const h = dense ? DENSE : ROW
  const ref = useRef<HTMLDivElement>(null)
  const vp = useViewport(ref, h)
  useGuideVersion()
  const now = useNow()
  useEffect(() => {
    ref.current?.scrollTo({ top: 0 })
  }, [resetKey])
  const from = Math.max(0, Math.floor(vp.top / h) - 4)
  const to = Math.min(items.length, Math.ceil((vp.top + vp.h) / h) + 4)
  const guided = lib.kind !== 'm3u' || !!lib.epgUrl
  useEffect(() => {
    if (!guided || from >= to) return
    const t = setTimeout(() => void want(lib, source, items.slice(from, to), ...span()), 150)
    return () => clearTimeout(t)
  }, [lib, source, items, from, to, guided])

  // the keys move focus to a row that may not be drawn yet: focus it once it is
  const pending = useRef<number | null>(null)
  useEffect(() => {
    if (pending.current === null) return
    const el = ref.current?.querySelector<HTMLElement>(`[data-idx="${pending.current}"]`)
    if (el) {
      el.focus({ preventScroll: true })
      pending.current = null
    }
  })
  const keys = (e: React.KeyboardEvent): void => {
    const at = Number((document.activeElement as HTMLElement | null)?.dataset.idx ?? -1)
    const page = Math.max(1, Math.floor(vp.h / h) - 1)
    let next: number
    switch (e.key) {
      case 'ArrowDown':
        next = at + 1
        break
      case 'ArrowUp':
        next = at < 0 ? 0 : at - 1
        break
      case 'PageDown':
        next = at + page
        break
      case 'PageUp':
        next = at - page
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = items.length - 1
        break
      case 'ArrowLeft':
        if (focusCol('cats')) {
          e.preventDefault()
          e.stopPropagation()
        }
        return
      default:
        return
    }
    // the video player would take these for the volume or the channel
    e.preventDefault()
    e.stopPropagation()
    if (!items.length) return
    next = Math.min(items.length - 1, Math.max(0, next))
    onSelect(items[next].id)
    const box = ref.current!
    const top = next * h
    if (top < box.scrollTop) box.scrollTop = top
    else if (top + h > box.scrollTop + box.clientHeight) box.scrollTop = top + h - box.clientHeight
    const el = box.querySelector<HTMLElement>(`[data-idx="${next}"]`)
    if (el) el.focus({ preventScroll: true })
    else pending.current = next
  }

  const drawn = items.slice(from, to)
  // one row takes Tab: the picked one, else the playing one, else the first on screen
  const anchor =
    drawn.find((i) => i.id === sel)?.id ?? drawn.find((i) => i.id === playingId)?.id ?? drawn[0]?.id

  return (
    <div
      ref={ref}
      data-col="items"
      onKeyDown={keys}
      className="thin-scroll h-full overflow-y-auto px-2 pb-2"
    >
      {!items.length && <NoChannels kind={empty} />}
      <div style={{ height: items.length * h, position: 'relative' }}>
        {drawn.map((it, k) => (
          <ChannelRow
            key={it.id}
            it={it}
            idx={from + k}
            num={pos.get(it.id)}
            digits={digits}
            top={(from + k) * h}
            h={h}
            dense={dense}
            on={it.id === playingId}
            sel={it.id === sel}
            anchor={it.id === anchor}
            fav={favSet.has(it.id)}
            hl={health[it.id]}
            showGroup={showGroup}
            now={now}
            onChoose={onChoose}
          />
        ))}
      </div>
    </div>
  )
}

function NoChannels({ kind }: { kind: EmptyKind }): React.JSX.Element {
  const [Icon, title, text] =
    kind === 'fav'
      ? [Heart, 'No favourites yet', 'Click the ♥ on a channel to keep it here.']
      : kind === 'search'
        ? [SearchX, 'No channels match', 'Try another name, or clear the search.']
        : kind === 'recent'
          ? [History, 'Nothing watched yet', 'Channels you watch show up here.']
          : [Radio, 'No channels here', 'This category is empty.']
  return (
    <div className="px-6 py-14 text-center">
      <Icon className="mx-auto mb-2.5 text-faint" size={22} />
      <div className="text-[13px] font-medium">{title}</div>
      <div className="mt-1 text-[12px] text-faint">{text}</div>
    </div>
  )
}

const ChannelRow = memo(function ChannelRow({
  it,
  idx,
  num,
  digits,
  top,
  h,
  dense,
  on,
  sel,
  anchor,
  fav,
  hl,
  showGroup,
  now,
  onChoose
}: {
  it: PItem
  idx: number
  num?: number
  digits: number
  top: number
  h: number
  dense: boolean
  /** playing */
  on: boolean
  /** picked in the list */
  sel: boolean
  /** takes Tab */
  anchor: boolean
  fav: boolean
  hl?: Health
  showGroup: boolean
  now: number
  onChoose: (i: PItem) => void
}): React.JSX.Element {
  const { cur } = nowNext(it.id, now)
  const off = isOff(hl)
  const sub = off
    ? `Offline${hl?.why ? ` · ${hl.why}` : ''}`
    : cur
      ? cur.title
      : showGroup
        ? it.group
        : ''
  const heart = (
    <button
      title={fav ? 'Remove from favourites' : 'Add to favourites'}
      tabIndex={-1}
      onClick={(e) => {
        e.stopPropagation()
        toggleFav(it)
      }}
      className={clsx(
        'press -my-1 grid h-6 w-6 flex-none place-items-center rounded-md transition-opacity hover:text-pink-400',
        fav
          ? 'text-pink-400'
          : // only on the row under the pointer or the keyboard: a column of hearts is noise
            'text-faint opacity-0 hover:opacity-100 group-focus-within:opacity-80 group-hover:opacity-80'
      )}
    >
      <Heart size={13} fill={fav ? 'currentColor' : 'none'} />
    </button>
  )
  return (
    <div style={{ top, height: h }} className="absolute inset-x-0 py-[2px]">
      <div
        role="button"
        tabIndex={anchor ? 0 : -1}
        data-nav
        data-idx={idx}
        data-on={sel || undefined}
        aria-current={on || undefined}
        aria-pressed={sel}
        onClick={() => onChoose(it)}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault()
            e.stopPropagation()
            void play(it, 'live')
          }
        }}
        className={clsx(
          'group relative flex h-full cursor-default items-center gap-2.5 rounded-xl pl-1 pr-2 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
          sel ? 'is-sel' : 'hover:bg-[var(--surface-2)]'
        )}
      >
        <span
          className="tnum flex-none text-right text-[11px] text-faint"
          style={{ width: `${digits + 0.5}ch` }}
        >
          {num}
        </span>
        <div className="relative flex-none">
          <ChannelLogo
            item={it}
            className={clsx(
              dense ? 'h-8 w-8 rounded-lg' : 'h-11 w-11',
              off && !on && 'opacity-45 grayscale'
            )}
          />
          <HealthDot h={hl} className="absolute -bottom-0.5 -right-0.5" />
          {on && (
            <span
              className={clsx(
                'absolute inset-0 grid place-items-center bg-black/55 text-white',
                dense ? 'rounded-lg' : 'rounded-xl'
              )}
            >
              <span className="eq">
                <i />
                <i />
                <i />
              </span>
            </span>
          )}
        </div>
        {dense ? (
          <>
            <div className="flex min-w-0 flex-1 items-baseline gap-2">
              <span
                className={clsx(
                  'max-w-[65%] flex-none truncate text-[13px]',
                  on ? 'text-accent font-semibold' : 'font-medium',
                  off && !on && 'text-muted'
                )}
              >
                {it.name}
              </span>
              {sub && (
                <span
                  className={clsx(
                    'min-w-0 flex-1 truncate text-[11.5px]',
                    off ? 'text-rose-400/90' : 'text-faint'
                  )}
                >
                  {sub}
                </span>
              )}
            </div>
            {heart}
          </>
        ) : (
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span
                className={clsx(
                  'min-w-0 flex-1 truncate text-[13px]',
                  on ? 'text-accent font-semibold' : 'font-medium',
                  off && !on && 'text-muted'
                )}
              >
                {it.name}
              </span>
              {cur && !off && (
                <span className="tnum flex-none text-[10.5px] text-faint">
                  {left(cur.end - now)}
                </span>
              )}
              {heart}
            </div>
            {sub && (
              <div
                className={clsx(
                  'truncate text-[11.5px]',
                  off ? 'text-rose-400/90' : cur ? 'text-muted' : 'text-faint'
                )}
              >
                {sub}
              </div>
            )}
            {cur && !off && (
              <div className="mt-1 h-[3px] overflow-hidden rounded-full bg-[var(--surface-3)]">
                <div
                  className="h-full rounded-full bg-[var(--accent)]"
                  style={{ width: `${pct(cur, now)}%` }}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
})

/** The picked (or playing) channel's programmes for one day, with catch-up. */
function DayGuide({ item, live }: { item: PItem; live: PItem | null }): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)!
  const source = usePlayer((s) => s.source)
  const saved = usePlayer((s) => s.sources.find((x) => x.source === s.source))
  const playing = usePlayer((s) => s.playing)
  const [day, setDay] = useState(0)
  useGuideVersion()
  const now = useNow()
  useEffect(() => {
    void want(lib, source, [item], ...span())
  }, [lib, source, item])
  const d0 = new Date()
  d0.setHours(0, 0, 0, 0)
  d0.setDate(d0.getDate() + day)
  const a = d0.getTime()
  const b = a + 86400_000
  const all = programmes(item.id)
  const list = (all ?? []).filter((p) => p.end > a && p.start < b)
  const listRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    listRef.current?.querySelector('[data-now]')?.scrollIntoView({ block: 'center' })
  }, [item.id, day, list.length])
  const archive = !!lib.timeshift && !!item.archive
  const watching = live?.id === item.id
  const playingId = playing?.catchup ? `${playing.item.id}@${playing.catchup.start}` : ''
  const noGuide = lib.kind === 'm3u' && !lib.epgUrl
  const dayName =
    day === 0
      ? 'Today'
      : day === -1
        ? 'Yesterday'
        : day === 1
          ? 'Tomorrow'
          : d0.toLocaleDateString([], { weekday: 'long' })

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-14 flex-none items-center gap-3 border-b border-line px-4">
        <ChannelLogo item={item} className="h-9 w-9" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold">{item.name}</div>
          <div className="truncate text-[11.5px] text-faint">
            {watching ? 'Now playing' : 'Programmes'}
            {archive ? ` · ${item.archive} days of catch-up` : ''}
          </div>
        </div>
        {!watching && (
          <Button size="sm" variant="primary" onClick={() => void play(item, 'live')}>
            <Play size={12} fill="currentColor" /> Watch
          </Button>
        )}
        <div className="flex items-center gap-0.5 rounded-xl bg-[var(--surface-2)] p-0.5">
          <button
            onClick={() => setDay(day - 1)}
            disabled={day <= -7}
            aria-label="Day before"
            className="grid h-7 w-7 place-items-center rounded-lg text-muted hover:bg-[var(--surface-3)] disabled:opacity-30"
          >
            <ChevronLeft size={15} />
          </button>
          <span className="w-[130px] text-center text-[12.5px] font-medium">
            {dayName}
            <span className="text-faint">
              {' '}
              · {d0.toLocaleDateString([], { day: 'numeric', month: 'short' })}
            </span>
          </span>
          <button
            onClick={() => setDay(day + 1)}
            disabled={day >= 3}
            aria-label="Day after"
            className="grid h-7 w-7 place-items-center rounded-lg text-muted hover:bg-[var(--surface-3)] disabled:opacity-30"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>
      <div ref={listRef} className="thin-scroll min-h-0 flex-1 overflow-y-auto px-2.5 py-2">
        {all === undefined && !noGuide ? (
          <div className="grid h-32 place-items-center">
            <Spinner />
          </div>
        ) : !list.length ? (
          <div className="grid h-32 place-items-center px-6 text-center text-[12.5px] text-faint">
            {noGuide ? (
              <div>
                This playlist has no programme guide.
                {saved?.key && (
                  <button
                    onClick={() => player.set({ adding: { edit: saved, focus: 'guide' } })}
                    className="text-accent ml-1 font-medium hover:underline"
                  >
                    Add one
                  </button>
                )}
              </div>
            ) : (
              'No programmes for this day.'
            )}
          </div>
        ) : (
          list.map((p) => {
            const isNow = p.start <= now && p.end > now
            const past = p.end <= now
            const replay = past && archive && p.start > now - item.archive! * 86400_000
            const on = playingId === `${item.id}@${p.start}`
            return (
              <div
                key={p.start}
                data-now={isNow || undefined}
                className={clsx(
                  'group relative mb-1 rounded-xl px-3.5 py-2.5 transition-colors',
                  isNow || on ? 'is-sel' : 'hover:bg-[var(--surface-2)]'
                )}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={clsx(
                      'tnum w-[132px] flex-none whitespace-nowrap text-[12px]',
                      past && !isNow ? 'text-faint' : 'text-muted'
                    )}
                  >
                    {hm(p.start)} – {hm(p.end)}
                  </span>
                  <span
                    className={clsx(
                      'min-w-0 flex-1 truncate text-[13px] font-medium',
                      past && !isNow && 'text-muted'
                    )}
                  >
                    {p.title}
                  </span>
                  {isNow && (
                    <span className="flex flex-none items-center gap-1 rounded-md bg-live px-1.5 py-0.5 text-[9.5px] font-bold tracking-wider text-white">
                      <span className="live-dot" /> LIVE
                    </span>
                  )}
                  {replay && (
                    <button
                      title="Watch from the archive"
                      onClick={() => playCatchup(item, p)}
                      className="text-accent inline-flex flex-none items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-medium ring-1 ring-[var(--accent-line)] transition-opacity hover:bg-[var(--accent-soft)]"
                    >
                      {on ? <Play size={11} fill="currentColor" /> : <History size={11} />} Catch up
                    </button>
                  )}
                </div>
                {isNow && (
                  <div className="mt-2 h-[3px] overflow-hidden rounded-full bg-[var(--surface-3)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent)]"
                      style={{ width: `${pct(p, now)}%` }}
                    />
                  </div>
                )}
                {p.desc && (
                  <div
                    className={clsx(
                      'mt-1 pl-[144px] text-[11.5px] text-faint',
                      isNow ? 'line-clamp-3' : 'line-clamp-1 group-hover:line-clamp-3'
                    )}
                  >
                    {p.desc}
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}

/** Type a channel number to jump to it. */
function useDigits(): void {
  const digits = useRef('')
  const t = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    const k = (e: KeyboardEvent): void => {
      if (typing(e) || e.ctrlKey || e.metaKey || !/^\d$/.test(e.key)) return
      digits.current += e.key
      clearTimeout(t.current)
      t.current = setTimeout(() => {
        zap(Number(digits.current))
        digits.current = ''
      }, 1000)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])
}
