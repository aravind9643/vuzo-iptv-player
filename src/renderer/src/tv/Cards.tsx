import { ChevronLeft, ChevronRight, Heart, Layers, Play, Radio, Star, Tv } from 'lucide-react'
import clsx from 'clsx'
import { memo, useEffect, useRef, useState } from 'react'
import type { PItem, PSeries } from '../../../shared/types'
import { Img } from '../components/ui'
import { programmes, span, useGuideVersion, want } from '../lib/guide'
import { hm, useNow } from '../lib/hooks'
import { toggleFav, usePlayer, type Progress } from '../lib/player'
import { seasonsOf, useSeriesInfo } from '../lib/seriesInfo'
import { openItem, resumeItem } from './actions'

export type { Entry } from './actions'
import type { Entry } from './actions'

/** Initials on a flat colour, for channels and films with no artwork. */
export function Monogram({
  name,
  className
}: {
  name: string
  className?: string
}): React.JSX.Element {
  const clean = name
    .replace(/^\s*[A-Z]{2,4}\s*[|:-]\s*/, '')
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .trim()
  const letters =
    clean
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase() || '?'
  let h = 0
  for (const c of clean) h = (h * 31 + c.charCodeAt(0)) % 360
  return (
    <div
      className={clsx(
        'grid h-full w-full place-items-center font-semibold text-white/90',
        className
      )}
      style={{
        background: `hsl(${h} 30% 24%)`
      }}
    >
      {letters}
    </div>
  )
}

/** A channel logo in a rounded tile. */
export const ChannelLogo = memo(function ChannelLogo({
  item,
  className
}: {
  item: PItem
  className?: string
}): React.JSX.Element {
  return (
    <span
      className={clsx(
        'grid flex-none place-items-center overflow-hidden rounded-xl bg-[var(--surface-2)] ring-1 ring-[var(--line)]',
        className
      )}
    >
      <Img
        src={item.logo}
        className="h-full w-full object-contain p-1"
        fallback={<Monogram name={item.name} className="text-[12px]" />}
      />
    </span>
  )
})

/* ---------------------------------------------------------------- shelf */
/** A titled horizontal row with arrow paging. */
export function Shelf({
  title,
  sub,
  all,
  children
}: {
  title: string
  sub?: string
  all?: () => void
  children: React.ReactNode
}): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState({ l: false, r: true })
  const measure = (): void => {
    const el = ref.current
    if (el)
      setEdge({ l: el.scrollLeft > 8, r: el.scrollLeft + el.clientWidth < el.scrollWidth - 8 })
  }
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const page = (d: number): void =>
    ref.current?.scrollBy({ left: d * ref.current.clientWidth * 0.85, behavior: 'smooth' })
  return (
    <section className="group/shelf">
      <div className="mb-3 flex items-end gap-3 px-8">
        <div className="min-w-0 flex-1">
          {/* "See all" beside the title: on a short row it would float far from the cards */}
          <div className="flex items-baseline gap-3">
            <h2 className="display text-[18px] font-semibold">{title}</h2>
            {all && (
              <button
                onClick={all}
                className="text-accent inline-flex items-center gap-0.5 text-[12.5px] font-medium hover:underline"
              >
                See all <ChevronRight size={14} className="self-center" />
              </button>
            )}
          </div>
          {sub && <div className="text-[12px] text-faint">{sub}</div>}
        </div>
        {(edge.l || edge.r) && (
          <div className="flex gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover/shelf:opacity-100">
            <ArrowBtn disabled={!edge.l} onClick={() => page(-1)} label="Scroll back">
              <ChevronLeft size={16} />
            </ArrowBtn>
            <ArrowBtn disabled={!edge.r} onClick={() => page(1)} label="Scroll on">
              <ChevronRight size={16} />
            </ArrowBtn>
          </div>
        )}
      </div>
      <div
        ref={ref}
        onScroll={measure}
        className="no-scrollbar flex gap-4 overflow-x-auto scroll-smooth px-8 pb-4 pt-1"
      >
        {children}
      </div>
    </section>
  )
}
function ArrowBtn({
  disabled,
  onClick,
  label,
  children
}: {
  disabled: boolean
  label: string
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <button
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      className="grid h-7 w-7 place-items-center rounded-full border border-line bg-[var(--surface)] text-muted transition hover:text-[var(--text)] disabled:opacity-30"
    >
      {children}
    </button>
  )
}

/* ---------------------------------------------------------------- poster */
export const Poster = memo(function Poster({
  item,
  section,
  width,
  fav,
  progress
}: Entry & { width?: number; fav?: boolean; progress?: number }): React.JSX.Element {
  const rating = Number(item.rating || 0)
  const isSeries = section === 'series' && !item.url
  // a series shows its seasons on hover: asked for after a short pause, so a sweep of the
  // mouse over the grid doesn't ask the server about every poster it crosses
  const [hot, setHot] = useState(false)
  const pause = useRef(0)
  const info = useSeriesInfo(isSeries ? item : null, hot)
  const hover = isSeries
    ? {
        onPointerEnter: () => void (pause.current = window.setTimeout(() => setHot(true), 250)),
        onPointerLeave: () => clearTimeout(pause.current),
        onFocus: () => setHot(true)
      }
    : {}
  useEffect(() => () => clearTimeout(pause.current), [])
  return (
    <div className="group relative flex-none" style={{ width: width ?? '100%' }} {...hover}>
      <button
        data-nav
        onClick={() => openItem(item, section)}
        className="lift block w-full text-left"
      >
        <div className="relative aspect-[2/3] overflow-hidden rounded-[14px] bg-[var(--surface-2)] shadow-[0_14px_30px_-18px_rgba(0,0,0,.8)] ring-1 ring-[var(--line)] transition-shadow group-hover:shadow-[0_22px_40px_-18px_rgba(0,0,0,.9)] group-hover:ring-[var(--accent-line)]">
          <Img
            src={item.logo}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
            fallback={<PosterFallback item={item} section={section} />}
          />
          <div className="absolute inset-0 bg-black/40 opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
          <span
            className={clsx(
              'absolute bottom-3 left-3 grid h-10 w-10 translate-y-2 place-items-center rounded-full bg-white text-black opacity-0 shadow-lg transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100',
              info && 'hidden'
            )}
          >
            {isSeries ? (
              <Layers size={17} />
            ) : (
              <Play size={17} fill="currentColor" className="ml-0.5" />
            )}
          </span>
          {rating > 0 && (
            <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber-300">
              <Star size={10} fill="currentColor" />
              {rating.toFixed(1)}
            </span>
          )}
          {!!progress && (
            <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
              <div className="h-full bg-[var(--accent)]" style={{ width: `${progress * 100}%` }} />
            </div>
          )}
        </div>
        <div className="mt-2.5 truncate text-[13px] font-medium leading-tight">{item.name}</div>
        <div className="mt-0.5 truncate text-[11.5px] text-faint">
          {[item.year, item.group].filter(Boolean).join(' · ') || (isSeries ? 'Series' : 'Movie')}
        </div>
      </button>
      {info && <Seasons item={item} info={info} />}
      <button
        title={fav ? 'Remove from favourites' : 'Add to favourites'}
        onClick={() => toggleFav(item)}
        className={clsx(
          'press absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-black/60 transition-opacity',
          fav
            ? 'text-pink-400'
            : 'text-white opacity-0 focus-visible:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100'
        )}
      >
        <Heart size={13} fill={fav ? 'currentColor' : 'none'} />
      </button>
    </div>
  )
})

/** Season chips over a series poster: each opens the series at that season. */
function Seasons({ item, info }: { item: PItem; info: PSeries }): React.JSX.Element {
  const all = seasonsOf(info)
  const shown = all.length > 8 ? all.slice(0, 7) : all
  const chip =
    'pointer-events-auto h-6 rounded-full bg-black/65 px-2 text-[11px] font-semibold text-white backdrop-blur transition-colors hover:bg-white hover:text-black focus-visible:bg-white focus-visible:text-black'
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 flex aspect-[2/3] translate-y-1 flex-col justify-end bg-gradient-to-t from-black/85 via-black/45 via-35% to-transparent to-70% p-2.5 opacity-0 transition-all duration-300 group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100">
      <div className="mb-1.5 text-[11px] font-medium text-white/85">
        {all.length} season{all.length === 1 ? '' : 's'} · {info.episodes.length} episode
        {info.episodes.length === 1 ? '' : 's'}
      </div>
      <div className="flex flex-wrap gap-1">
        {shown.map((n) => (
          <button
            key={n}
            aria-label={`Season ${n}`}
            onClick={() => openItem(item, 'series', n)}
            className={chip}
          >
            S{n}
          </button>
        ))}
        {shown.length < all.length && (
          <button
            aria-label="All seasons"
            onClick={() => openItem(item, 'series')}
            className={chip}
          >
            +{all.length - shown.length}
          </button>
        )}
      </div>
    </div>
  )
}

function PosterFallback({ item, section }: Entry): React.JSX.Element {
  let h = 0
  for (const c of item.name) h = (h * 31 + c.charCodeAt(0)) % 360
  return (
    <div
      className="flex h-full flex-col justify-end p-3"
      style={{
        background: `hsl(${h} 25% 18%)`
      }}
    >
      <div className="eyebrow mb-1 text-[11px] text-white/50">
        {section === 'series' ? 'Series' : 'Movie'}
      </div>
      <div className="display line-clamp-4 text-[15px] font-semibold leading-tight text-white">
        {item.name}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- continue watching */
export const ContinueCard = memo(function ContinueCard({
  p,
  item
}: {
  p: Progress
  item: PItem
}): React.JSX.Element {
  const left = Math.max(1, Math.round((p.dur - p.pos) / 60))
  return (
    <button onClick={() => resumeItem(p)} className="lift group w-[300px] flex-none text-left">
      <div className="relative aspect-video overflow-hidden rounded-[14px] bg-[var(--surface-2)] ring-1 ring-[var(--line)] group-hover:ring-[var(--accent-line)]">
        <Img
          src={p.episode?.image || item.logo}
          className="h-full w-full object-cover"
          fallback={<Monogram name={item.name} className="text-[28px]" />}
        />
        <div className="absolute inset-x-0 bottom-0 h-[52px] bg-black/60" />
        <span className="absolute left-1/2 top-1/2 grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 scale-90 place-items-center rounded-full bg-white/90 text-black opacity-0 shadow-xl transition-all duration-300 group-hover:scale-100 group-hover:opacity-100">
          <Play size={20} fill="currentColor" className="ml-0.5" />
        </span>
        <div className="absolute inset-x-3 bottom-2.5">
          <div className="truncate text-[13.5px] font-semibold text-white">{item.name}</div>
          <div className="mt-0.5 flex items-center gap-2 text-[11.5px] text-white/70">
            {p.episode && (
              <span className="font-medium text-white/85">
                S{p.episode.season} · E{p.episode.num}
              </span>
            )}
            <span>{left} min left</span>
          </div>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full rounded-full bg-[var(--accent)]"
              style={{ width: `${(100 * p.pos) / p.dur}%` }}
            />
          </div>
        </div>
      </div>
    </button>
  )
})

/* ---------------------------------------------------------------- live channel */
export const LiveCard = memo(function LiveCard({
  item,
  wide
}: {
  item: PItem
  wide?: boolean
}): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)!
  const source = usePlayer((s) => s.source)
  const on = usePlayer((s) => s.playing?.item.id === item.id)
  useGuideVersion()
  const now = useNow()
  const guided = lib.kind !== 'm3u' || !!lib.epgUrl
  useEffect(() => {
    if (guided) void want(lib, source, [item], ...span())
  }, [lib, source, item, guided])
  const list = programmes(item.id) ?? []
  const cur = list.find((p) => p.start <= now && p.end > now)
  const next = cur && list.find((p) => p.start >= cur.end)
  return (
    <button
      onClick={() => openItem(item, 'live')}
      className={clsx(
        'lift group flex-none rounded-2xl border bg-[var(--surface)] p-3.5 text-left hover:border-[var(--accent-line)]',
        on ? 'border-[var(--accent-line)]' : 'border-line',
        wide ? 'w-full' : 'w-[272px]'
      )}
    >
      <div className="flex items-center gap-3">
        <ChannelLogo item={item} className="h-11 w-11" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13.5px] font-semibold">{item.name}</span>
          <span className="block truncate text-[11.5px] text-faint">{item.group}</span>
        </span>
        {on ? (
          <span className="eq text-accent">
            <i />
            <i />
            <i />
          </span>
        ) : (
          <span className="flex flex-none items-center gap-1 rounded-md bg-live/15 px-1.5 py-0.5 text-[9.5px] font-bold tracking-wider text-live">
            <span className="live-dot" /> LIVE
          </span>
        )}
      </div>
      <div className="mt-3 min-h-[34px]">
        {cur ? (
          <>
            <div className="truncate text-[12.5px] font-medium">{cur.title}</div>
            <div className="mt-1.5 flex items-center gap-2">
              <span className="tnum text-[10.5px] text-faint">{hm(cur.start)}</span>
              <span className="h-[3px] flex-1 overflow-hidden rounded-full bg-[var(--surface-3)]">
                <span
                  className="block h-full rounded-full bg-[var(--accent)]"
                  style={{ width: `${(100 * (now - cur.start)) / (cur.end - cur.start)}%` }}
                />
              </span>
              <span className="tnum text-[10.5px] text-faint">{hm(cur.end)}</span>
            </div>
            {next && (
              <div className="mt-1 truncate text-[11px] text-faint">Next · {next.title}</div>
            )}
          </>
        ) : (
          <div className="flex items-center gap-1.5 text-[12px] text-muted">
            {guided ? (
              <Tv size={13} className="text-faint" />
            ) : (
              <Radio size={13} className="text-faint" />
            )}
            {guided ? 'No programme information' : 'Watch live'}
          </div>
        )}
      </div>
    </button>
  )
})
