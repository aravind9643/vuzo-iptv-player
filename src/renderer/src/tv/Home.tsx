import { AnimatePresence, motion } from 'motion/react'
import {
  CalendarDays,
  ChevronRight,
  Clapperboard,
  Info,
  Library,
  Play,
  Radio,
  RotateCcw,
  Star
} from 'lucide-react'
import clsx from 'clsx'
import { useEffect, useMemo, useState } from 'react'
import type { PDetails, PItem, PSection } from '../../../shared/types'
import { Img } from '../components/ui'
import { details } from '../lib/details'
import { usePlayer, type Progress } from '../lib/player'
import { locked, useSettings } from '../lib/settings'
import { openItem, resumeItem, useLookup } from './actions'
import { ContinueCard, LiveCard, Poster, Shelf, type Entry } from './Cards'
import { go } from './nav'
import { Tips } from './Tips'

/** A small seeded shuffle: the same picks all day, new ones tomorrow. */
function picks<T>(list: T[], n: number, seed: string): T[] {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  const rnd = (): number =>
    ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) /
    4294967296
  const a = [...list]
  const out: T[] = []
  while (a.length && out.length < n) out.push(a.splice(Math.floor(rnd() * a.length), 1)[0])
  return out
}
const today = (): string => new Date().toDateString()

/* ================================================================ dashboard */
export function Dashboard(): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)!
  const favs = usePlayer((s) => s.favs)
  const recent = usePlayer((s) => s.recent)
  const progress = usePlayer((s) => s.progress)
  const lockKey = useSettings((s) => `${s.pinHash}|${s.unlocked}|${s.lockWords}`)
  const find = useLookup()
  const favSet = useMemo(() => new Set(favs), [favs])
  const favMedia = favs.map((f) => find(f, ['movies', 'series'])).filter(Boolean) as Entry[]
  const favLive = favs.map((f) => find(f, ['live'])).filter(Boolean) as Entry[]
  const recentAll = recent.map((r) => find(r)).filter(Boolean) as Entry[]
  const cont = progress
    .map((p) => ({ p, e: find(p.id.split(':')[0], [p.section]) }))
    .filter((x) => x.e) as { p: Progress; e: Entry }[]

  // discovery shelves, worked out once per library
  const discover = useMemo(() => {
    const ok = (i: PItem): boolean => !!i.logo && !locked(i.group)
    const movies = (lib.sections.movies?.items ?? []).filter(ok)
    const series = (lib.sections.series?.items ?? []).filter(ok)
    const rated = (l: PItem[]): PItem[] =>
      l
        .filter((i) => Number(i.rating) > 0)
        .sort((a, b) => Number(b.rating) - Number(a.rating))
        .slice(0, 24)
    const newest = movies
      .filter((i) => Number(i.year) > 1900)
      .sort((a, b) => Number(b.year) - Number(a.year))
      .slice(0, 24)
    return {
      topMovies: rated(movies),
      topSeries: rated(series),
      newest,
      daily: picks(movies.length ? movies : series, 24, lib.key + today()),
      dailySection: (movies.length ? 'movies' : 'series') as PSection,
      seriesPicks: picks(series, 24, `s${lib.key}${today()}`)
    }
  }, [lib, lockKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const hero = useMemo(() => {
    const seen = new Set<string>()
    const pool: Entry[] = [
      ...cont.map((c) => c.e),
      ...favMedia,
      ...recentAll.filter((r) => r.section !== 'live')
    ]
    for (const i of discover.topMovies.slice(0, 4)) pool.push({ item: i, section: 'movies' })
    for (const i of discover.daily.slice(0, 6))
      pool.push({ item: i, section: discover.dailySection })
    for (const i of discover.seriesPicks.slice(0, 3)) pool.push({ item: i, section: 'series' })
    return pool
      .filter((e) => e.item.logo && !seen.has(e.item.id) && seen.add(e.item.id))
      .slice(0, 7)
  }, [lib, discover]) // eslint-disable-line react-hooks/exhaustive-deps

  const pct = (id: string): number | undefined => {
    const p = progress.find((x) => x.id === id)
    return p ? p.pos / p.dur : undefined
  }
  const posters = (list: PItem[], section: PSection): React.ReactNode =>
    list.map((i) => (
      <Poster
        key={i.id}
        item={i}
        section={section}
        width={168}
        fav={favSet.has(i.id)}
        progress={pct(i.id)}
      />
    ))

  return (
    <div className="page-in h-full overflow-y-auto pb-12">
      {hero.length > 0 && <Hero list={hero} progress={progress} />}
      <Tiles />
      <Tips />
      <div className="mt-8 space-y-8">
        {cont.length > 0 && (
          <Shelf title="Continue watching">
            {cont.map(({ p, e }) => (
              <ContinueCard key={p.id} p={p} item={e.item} />
            ))}
          </Shelf>
        )}
        {favLive.length > 0 && (
          <Shelf title="On now" all={() => go('favorites')}>
            {favLive.slice(0, 20).map((e) => (
              <LiveCard key={e.item.id} item={e.item} />
            ))}
          </Shelf>
        )}
        {recentAll.length > 0 && (
          <Shelf title="Recently watched" all={() => go('recent')}>
            {recentAll
              .slice(0, 24)
              .map((e) =>
                e.section === 'live' ? (
                  <LiveCard key={e.item.id} item={e.item} />
                ) : (
                  <Poster key={e.item.id} {...e} width={168} fav={favSet.has(e.item.id)} />
                )
              )}
          </Shelf>
        )}
        {favMedia.length > 0 && (
          <Shelf title="Favourites" all={() => go('favorites')}>
            {favMedia.slice(0, 30).map((e) => (
              <Poster key={e.item.id} {...e} width={168} fav />
            ))}
          </Shelf>
        )}
        {discover.topMovies.length >= 6 && (
          <Shelf title="Top rated films" all={() => go('movies')}>
            {posters(discover.topMovies, 'movies')}
          </Shelf>
        )}
        {discover.daily.length >= 6 && (
          <Shelf title="Today's picks">{posters(discover.daily, discover.dailySection)}</Shelf>
        )}
        {discover.newest.length >= 6 && (
          <Shelf title="Newest films" all={() => go('movies')}>
            {posters(discover.newest, 'movies')}
          </Shelf>
        )}
        {(discover.topSeries.length >= 6 ? discover.topSeries : discover.seriesPicks).length >=
          6 && (
          <Shelf
            title={discover.topSeries.length >= 6 ? 'Top rated series' : 'Series to binge'}
            all={() => go('series')}
          >
            {posters(
              discover.topSeries.length >= 6 ? discover.topSeries : discover.seriesPicks,
              'series'
            )}
          </Shelf>
        )}
        {!cont.length && !favs.length && !recent.length && (
          <div className="mx-8 rounded-2xl border border-dashed border-[var(--line-2)] px-6 py-8 text-center text-[13px] text-muted">
            Tip: press <span className="font-semibold text-[var(--text)]">♥</span> on a channel,
            film or series to keep it here. What you watch shows up here too.
          </div>
        )}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- section tiles */
function Tiles(): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)!
  const tiles = [
    lib.sections.live && {
      v: 'live' as const,
      label: 'Live TV',
      n: `${lib.sections.live.items.length.toLocaleString()} channels`,
      icon: Radio
    },
    lib.sections.live && {
      v: 'guide' as const,
      label: 'TV Guide',
      n: lib.kind === 'm3u' && !lib.epgUrl ? 'Add a guide in Settings' : "What's on, and catch-up",
      icon: CalendarDays
    },
    lib.sections.movies && {
      v: 'movies' as const,
      label: 'Movies',
      n: `${lib.sections.movies.items.length.toLocaleString()} films`,
      icon: Clapperboard
    },
    lib.sections.series && {
      v: 'series' as const,
      label: 'Series',
      n: `${lib.sections.series.items.length.toLocaleString()} shows`,
      icon: Library
    }
  ].filter(Boolean) as {
    v: 'live' | 'guide' | 'movies' | 'series'
    label: string
    n: string
    icon: typeof Radio
  }[]
  return (
    <div
      className="grid gap-3 px-8"
      style={{ gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))` }}
    >
      {tiles.map((t) => (
        <button
          key={t.v}
          onClick={() => go(t.v)}
          className="lift group relative flex items-center gap-4 overflow-hidden rounded-2xl border border-line bg-[var(--surface)] p-4 text-left hover:border-[var(--accent-line)]"
        >
          <span className="relative grid h-11 w-11 flex-none place-items-center rounded-xl bg-[var(--surface-2)] ring-1 ring-[var(--line-2)]">
            <t.icon size={20} />
          </span>
          <span className="relative min-w-0 flex-1">
            <span className="display block text-[15px] font-semibold">{t.label}</span>
            <span className="tnum block truncate text-[12px] text-faint">{t.n}</span>
          </span>
          <ChevronRight
            size={16}
            className="relative text-faint transition-transform group-hover:translate-x-0.5"
          />
        </button>
      ))}
    </div>
  )
}

/* ---------------------------------------------------------------- hero */
function Hero({ list, progress }: { list: Entry[]; progress: Progress[] }): React.JSX.Element {
  const [n, setN] = useState(0)
  const [pause, setPause] = useState(false)
  const [d, setD] = useState<Record<string, PDetails>>({})
  const cur = list[n % list.length]
  useEffect(() => {
    if (pause || list.length < 2) return
    const t = setTimeout(() => setN((x) => (x + 1) % list.length), 9000)
    return () => clearTimeout(t)
  }, [n, pause, list.length])
  useEffect(() => {
    if (d[cur.item.id]) return
    let alive = true
    void details(cur.item, cur.section).then(
      (x) => alive && setD((m) => ({ ...m, [cur.item.id]: x }))
    )
    return () => void (alive = false)
  }, [cur]) // eslint-disable-line react-hooks/exhaustive-deps
  const info = d[cur.item.id]
  const p = progress.find((x) => x.id === cur.item.id || x.id.startsWith(`${cur.item.id}:`))
  const rating = Number(info?.rating || cur.item.rating || 0)
  const chips = [
    info?.year || cur.item.year,
    info?.duration,
    info?.genre?.split(',').slice(0, 2).join(' · ')
  ].filter(Boolean) as string[]
  const art = info?.backdrop || cur.item.logo
  return (
    <div className="px-8 pb-6 pt-1">
      <div
        className="relative h-[clamp(300px,44vh,460px)] overflow-hidden rounded-[26px] bg-[var(--surface)] ring-1 ring-[var(--line)]"
        onMouseEnter={() => setPause(true)}
        onMouseLeave={() => setPause(false)}
      >
        <AnimatePresence initial={false}>
          <motion.div
            key={cur.item.id + (info?.backdrop ? 'b' : '')}
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.9 }}
          >
            <img
              src={art}
              alt=""
              decoding="async"
              className={clsx(
                'h-full w-full object-cover',
                info?.backdrop ? 'hero-zoom' : 'hidden'
              )}
              onError={(e) => (e.currentTarget.style.display = 'none')}
            />
          </motion.div>
        </AnimatePresence>
        {/* one flat dimming layer keeps the text readable over the picture */}
        <div className="absolute inset-0 bg-[var(--bg)]/75" />

        <AnimatePresence mode="wait">
          <motion.div
            key={cur.item.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-y-0 left-0 flex w-[64%] items-center gap-8 pl-10"
          >
            <div className="hidden aspect-[2/3] h-[72%] flex-none overflow-hidden rounded-2xl bg-[var(--surface-2)] shadow-[0_30px_60px_-20px_rgba(0,0,0,.85)] ring-1 ring-white/10 lg:block">
              <Img
                src={info?.poster || cur.item.logo}
                eager
                className="h-full w-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-accent eyebrow">
                  {cur.section === 'series' ? 'Series' : 'Film'}
                </span>
                {p && <span className="eyebrow text-faint">· In progress</span>}
              </div>
              <h2 className="display mt-2 line-clamp-2 text-[clamp(26px,3vw,40px)] font-bold leading-[1.05]">
                {info?.title || cur.item.name}
              </h2>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px]">
                {rating > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-400/15 px-2 py-0.5 font-semibold text-amber-400">
                    <Star size={11} fill="currentColor" />
                    {rating.toFixed(1)}
                  </span>
                )}
                {chips.map((c) => (
                  <span key={c} className="text-muted">
                    {c}
                  </span>
                ))}
              </div>
              {info?.plot && (
                <p className="mt-3 line-clamp-3 max-w-[580px] text-[13.5px] leading-relaxed text-[var(--text)]/80">
                  {info.plot}
                </p>
              )}
              {p && (
                <div className="mt-4 flex max-w-[320px] items-center gap-2.5 text-[11.5px] text-muted">
                  <span className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--surface-3)]">
                    <span
                      className="block h-full rounded-full bg-[var(--accent)]"
                      style={{ width: `${(100 * p.pos) / p.dur}%` }}
                    />
                  </span>
                  {Math.max(1, Math.round((p.dur - p.pos) / 60))} min left
                </div>
              )}
              <div className="mt-6 flex gap-2.5">
                <button
                  onClick={() => (p ? resumeItem(p) : openItem(cur.item, cur.section))}
                  className="press grad-btn inline-flex h-11 items-center gap-2 rounded-xl px-6 text-[14px] font-semibold"
                >
                  {p ? <RotateCcw size={16} /> : <Play size={16} fill="currentColor" />}
                  {p ? 'Resume' : cur.section === 'series' ? 'Episodes' : 'Watch'}
                </button>
                <button
                  onClick={() => openItem(cur.item, cur.section)}
                  className="press inline-flex h-11 items-center gap-2 rounded-xl border border-[var(--line-2)] bg-[var(--surface)] px-5 text-[14px] font-medium hover:bg-[var(--surface-2)]"
                >
                  <Info size={16} /> More info
                </button>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>

        {list.length > 1 && (
          <div className="absolute bottom-5 right-6 flex gap-1.5">
            {list.map((e, k) => (
              <button
                key={e.item.id}
                title={e.item.name}
                onClick={() => setN(k)}
                className="relative h-1.5 overflow-hidden rounded-full bg-[var(--text)]/20 transition-[width] duration-300"
                style={{ width: k === n % list.length ? 30 : 8 }}
              >
                {k === n % list.length && (
                  <span
                    key={`${n}${pause}`}
                    className={clsx(
                      'absolute inset-y-0 left-0 bg-[var(--text)]',
                      pause ? 'w-full' : 'hero-progress'
                    )}
                  />
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
