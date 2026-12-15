import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeft,
  Check,
  Clapperboard,
  Download,
  LayoutGrid,
  List,
  Play,
  Plus,
  RotateCcw,
  Star
} from 'lucide-react'
import clsx from 'clsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PDetails, PEpisode, PItem, PSection } from '../../../shared/types'
import { Img, Spinner } from '../components/ui'
import { details } from '../lib/details'
import { spring } from '../lib/motion'
import { download, openSeries, play, player, resume, toggleFav, usePlayer } from '../lib/player'
import { locked, useSettings } from '../lib/settings'
import { Monogram, Poster } from './Cards'
import { go } from './nav'

/** Cinematic film / series page: backdrop, poster, facts, plot, cast, episodes and more like it. */
export function DetailsPage({
  open
}: {
  /** a prop, not read from the store: the page stays on screen while it animates away */
  open: { item: PItem; section: PSection; season?: string }
}): React.JSX.Element {
  const favs = usePlayer((s) => s.favs)
  const progress = usePlayer((s) => s.progress)
  const series = usePlayer((s) => s.series)
  const lib = usePlayer((s) => s.lib)!
  const tmdbKey = useSettings((s) => s.tmdbKey)
  const [d, setD] = useState<PDetails | null>(null)
  const [more, setMore] = useState(false)
  const { item, section } = open
  const isSeries = section === 'series' && !item.url
  useEffect(() => {
    let alive = true
    void details(item, section).then((x) => alive && setD(x))
    if (isSeries && player.get().series?.item.id !== item.id) void openSeries(item)
    return () => void (alive = false)
  }, [item, section, tmdbKey, isSeries])

  const fav = favs.includes(item.id)
  const prog = progress.find((p) => (isSeries ? p.id.startsWith(`${item.id}:`) : p.id === item.id))
  const eps = series?.item.id === item.id ? (series.data?.episodes ?? []) : []
  const firstEp = [...eps].sort((a, b) => Number(a.season) - Number(b.season) || a.num - b.num)[0]
  const playNext = (): void => {
    if (prog) return resume(prog)
    if (isSeries) {
      if (firstEp) void play(item, 'series', firstEp)
    } else void play(item, section)
  }
  const art = d?.backdrop || d?.poster || series?.data?.cover || item.logo
  const plot = d?.plot || (series?.item.id === item.id ? series.data?.plot : '')
  const facts = [d?.year || item.year, d?.duration, d?.genre].filter(Boolean) as string[]
  const rating = Number(d?.rating || item.rating || 0)
  const similar = useMemo(
    () =>
      (lib.sections[section]?.items ?? [])
        .filter((i) => i.group === item.group && i.id !== item.id && !locked(i.group))
        .slice(0, 18),
    [lib, section, item]
  )
  const favSet = useMemo(() => new Set(favs), [favs])

  return (
    <div className="relative h-full overflow-y-auto">
      {/* backdrop */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[min(78vh,640px)] overflow-hidden">
        {art && d?.backdrop && (
          <motion.img
            key={art}
            initial={{ scale: 1.06, opacity: 0 }}
            animate={{ scale: 1, opacity: 0.7 }}
            transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
            src={art}
            alt=""
            decoding="async"
            className="h-full w-full object-cover object-top"
          />
        )}
        <div className="absolute inset-0 bg-[var(--bg)]/80" />
      </div>

      <div className="sticky top-0 z-10 flex h-0 items-start px-6">
        <button
          onClick={() => player.set({ details: null })}
          className="press mt-4 inline-flex h-9 items-center gap-1.5 rounded-full bg-black/60 pl-3 pr-4 text-[13px] font-medium text-white hover:bg-black/75"
        >
          <ArrowLeft size={15} /> Back
        </button>
      </div>

      <div className="relative px-10 pb-14 pt-[max(88px,13vh)]">
        <div className="flex items-end gap-9">
          <motion.div
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ ...spring, delay: 0.05 }}
            className="hidden w-[210px] flex-none md:block"
          >
            <div className="aspect-[2/3] overflow-hidden rounded-[18px] bg-[var(--surface-2)] shadow-[0_40px_80px_-24px_rgba(0,0,0,.9)] ring-1 ring-white/10">
              <Img
                src={d?.poster || item.logo}
                eager
                className="h-full w-full object-cover"
                fallback={<Monogram name={item.name} className="text-[40px]" />}
              />
            </div>
          </motion.div>
          <motion.div
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ ...spring, delay: 0.1 }}
            className="min-w-0 flex-1 pb-1"
          >
            <div className="flex items-center gap-2">
              <span className="text-accent eyebrow">{isSeries ? 'Series' : 'Film'}</span>
              <span className="eyebrow truncate text-faint">· {item.group}</span>
            </div>
            <h1 className="display mt-2 text-[clamp(30px,3.6vw,48px)] font-bold leading-[1.04]">
              {d?.title || item.name}
            </h1>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px]">
              {rating > 0 && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-400/15 px-2 py-0.5 font-semibold text-amber-400">
                  <Star size={12} fill="currentColor" /> {rating.toFixed(1)}
                </span>
              )}
              {facts.map((c, i) => (
                <span key={c} className="text-muted">
                  {i > 0 && <span className="mr-3 text-faint">•</span>}
                  {c}
                </span>
              ))}
              {isSeries && series?.data?.seasons.length ? (
                <span className="text-muted">
                  {(facts.length > 0 || rating > 0) && <span className="mr-3 text-faint">•</span>}
                  {series.data.seasons.length} season{series.data.seasons.length === 1 ? '' : 's'}
                  {' · '}
                  {series.data.episodes.length} episode
                  {series.data.episodes.length === 1 ? '' : 's'}
                </span>
              ) : null}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <button
                onClick={playNext}
                disabled={isSeries && !firstEp && !prog}
                className="press grad-btn inline-flex h-12 items-center gap-2.5 rounded-xl px-6 text-[14.5px] font-semibold disabled:opacity-40"
              >
                {prog ? <RotateCcw size={17} /> : <Play size={17} fill="currentColor" />}
                {prog
                  ? `Resume${prog.episode ? ` S${prog.episode.season} E${prog.episode.num}` : ''}`
                  : isSeries
                    ? firstEp
                      ? `Play S${firstEp.season} E${firstEp.num}`
                      : 'Loading episodes…'
                    : 'Play'}
                {prog && (
                  <span className="font-normal opacity-70">
                    · {Math.max(1, Math.round((prog.dur - prog.pos) / 60))} min left
                  </span>
                )}
              </button>
              {prog && !isSeries && (
                <Ghost onClick={() => void play(item, section)} icon={<Play size={15} />}>
                  From the start
                </Ghost>
              )}
              <Ghost
                onClick={() => toggleFav(item)}
                icon={fav ? <Check size={15} /> : <Plus size={15} />}
                on={fav}
              >
                {fav ? 'In favourites' : 'Favourite'}
              </Ghost>
              {!isSeries && (
                <Ghost onClick={() => void download(item)} icon={<Download size={15} />}>
                  Download
                </Ghost>
              )}
              {d?.trailer && (
                <Ghost
                  onClick={() =>
                    window.api.openExternal(`https://www.youtube.com/watch?v=${d.trailer}`)
                  }
                  icon={<Clapperboard size={15} />}
                >
                  Trailer
                </Ghost>
              )}
            </div>
          </motion.div>
        </div>

        <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className="min-w-0">
            {!d ? (
              <div className="flex items-center gap-2 text-[13px] text-muted">
                <Spinner /> Loading details…
              </div>
            ) : plot ? (
              <div className="max-w-[760px]">
                <p
                  className={clsx(
                    'text-[15px] leading-relaxed text-[var(--text)]/88',
                    !more && 'line-clamp-4'
                  )}
                >
                  {plot}
                </p>
                {plot.length > 300 && (
                  <button
                    onClick={() => setMore(!more)}
                    className="text-accent mt-1.5 text-[12.5px] font-medium hover:underline"
                  >
                    {more ? 'Show less' : 'Read more'}
                  </button>
                )}
              </div>
            ) : !tmdbKey ? (
              <div className="text-[13px] text-faint">
                No description from the server.{' '}
                <button className="text-accent hover:underline" onClick={() => go('settings')}>
                  Add a free TMDB key
                </button>{' '}
                for plots, cast, backdrops and trailers.
              </div>
            ) : d.error ? (
              <div className="text-[13px] text-faint">{d.error}</div>
            ) : null}
          </div>
          {(d?.director || d?.cast?.length) && (
            <dl className="space-y-3 text-[13px]">
              {d?.director && (
                <div>
                  <dt className="eyebrow text-faint">Director</dt>
                  <dd className="mt-0.5">{d.director}</dd>
                </div>
              )}
              {!!d?.cast?.length && (
                <div>
                  <dt className="eyebrow text-faint">Starring</dt>
                  <dd className="mt-0.5 leading-relaxed">
                    {d.cast
                      .slice(0, 5)
                      .map((c) => c.name)
                      .join(', ')}
                  </dd>
                </div>
              )}
            </dl>
          )}
        </div>

        {isSeries && <Episodes show={item} start={open.season} />}

        {!!d?.cast?.length && (
          <section className="mt-12">
            <h2 className="display mb-4 text-[19px] font-semibold">Cast</h2>
            <div className="no-scrollbar -mx-2 flex gap-5 overflow-x-auto px-2 pb-2">
              {d.cast.map((c, n) => (
                <div key={c.name + n} className="w-[100px] flex-none text-center">
                  <div className="mx-auto h-[100px] w-[100px] overflow-hidden rounded-full bg-[var(--surface-2)] ring-1 ring-[var(--line)]">
                    <Img
                      src={c.photo}
                      className="h-full w-full object-cover"
                      fallback={<Monogram name={c.name} className="text-[22px]" />}
                    />
                  </div>
                  <div className="mt-2 line-clamp-2 text-[12.5px] font-medium">{c.name}</div>
                  {c.role && <div className="line-clamp-1 text-[11px] text-faint">{c.role}</div>}
                </div>
              ))}
            </div>
          </section>
        )}

        {similar.length > 2 && (
          <section className="mt-12">
            <h2 className="display mb-4 text-[19px] font-semibold">More like this</h2>
            <div className="no-scrollbar -mx-2 flex gap-4 overflow-x-auto px-2 pb-3 pt-1">
              {similar.map((i) => (
                <Poster key={i.id} item={i} section={section} width={156} fav={favSet.has(i.id)} />
              ))}
            </div>
          </section>
        )}
        {d?.source === 'tmdb' && (
          <div className="mt-10 text-[10.5px] text-faint">
            Details from TMDB. This product uses the TMDB API but is not endorsed or certified by
            TMDB.
          </div>
        )}
      </div>
    </div>
  )
}

function Ghost({
  onClick,
  icon,
  on,
  children
}: {
  onClick: () => void
  icon: React.ReactNode
  on?: boolean
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <button
      onClick={onClick}
      className={clsx(
        'press inline-flex h-12 items-center gap-2 rounded-xl border px-4 text-[13.5px] font-medium transition-colors',
        on
          ? 'text-accent border-[var(--accent-line)] bg-[var(--accent-soft)]'
          : 'border-[var(--line-2)] bg-[var(--surface)]/50 hover:bg-[var(--surface-2)]'
      )}
    >
      {icon}
      {children}
    </button>
  )
}

/** `start`: a season picked on the poster; the page opens on it, scrolled to the episodes. */
function Episodes({ show, start }: { show: PItem; start?: string }): React.JSX.Element {
  const series = usePlayer((s) => (s.series?.item.id === show.id ? s.series : null))
  const progress = usePlayer((s) => s.progress)
  const [season, setSeason] = useState('')
  const [grid, setGrid] = useState(() => localStorage.getItem('tv.eps') !== 'list')
  const d = series?.data
  const seasons = [...(d?.seasons ?? [])].sort((a, b) => Number(a) - Number(b))
  const cur = season || (start && seasons.includes(start) ? start : seasons[0]) || ''
  const box = useRef<HTMLElement>(null)
  const ready = !!d?.episodes.length
  useEffect(() => {
    if (start && ready) box.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [start, ready])
  const eps = (d?.episodes ?? []).filter((e) => e.season === cur).sort((a, b) => a.num - b.num)
  const seen = (e: PEpisode): number => {
    const p = progress.find((x) => x.id === `${show.id}:${e.id}`)
    return p ? p.pos / p.dur : 0
  }
  return (
    <section ref={box} className="mt-12 scroll-mt-6">
      <div className="mb-4 flex items-center gap-3">
        <h2 className="display text-[19px] font-semibold">Episodes</h2>
        {d && !d.error && (
          <span className="tnum text-[12.5px] text-faint">{d.episodes.length} in all</span>
        )}
        <div className="flex-1" />
        <div className="flex rounded-[10px] border border-line bg-[var(--surface-2)] p-0.5">
          {[true, false].map((g) => (
            <button
              key={String(g)}
              title={g ? 'Grid' : 'List'}
              onClick={() => {
                setGrid(g)
                localStorage.setItem('tv.eps', g ? 'grid' : 'list')
              }}
              className={clsx(
                'rounded-lg p-1.5',
                grid === g
                  ? 'bg-[var(--surface)] text-[var(--text)] shadow-[var(--shadow-sm)]'
                  : 'text-faint hover:text-muted'
              )}
            >
              {g ? <LayoutGrid size={14} /> : <List size={14} />}
            </button>
          ))}
        </div>
      </div>
      {!d ? (
        <div className="grid h-32 place-items-center">
          <Spinner />
        </div>
      ) : d.error || !d.episodes.length ? (
        <div className="py-8 text-center text-[13px] text-muted">
          {d.error ?? 'No episodes found.'}
        </div>
      ) : (
        <>
          {seasons.length > 1 && (
            <div className="no-scrollbar mb-5 flex gap-1.5 overflow-x-auto pb-1">
              {seasons.map((s) => (
                <button
                  key={s}
                  onClick={() => setSeason(s)}
                  className={clsx(
                    'relative h-9 flex-none rounded-full px-4 text-[13px] font-medium transition-colors',
                    s === cur
                      ? 'text-[var(--on-accent)]'
                      : 'border border-line text-muted hover:text-[var(--text)]'
                  )}
                >
                  {s === cur && (
                    <motion.span
                      layoutId="season"
                      transition={spring}
                      className="grad-accent absolute inset-0 rounded-full"
                    />
                  )}
                  <span className="relative">Season {s}</span>
                </button>
              ))}
            </div>
          )}
          <AnimatePresence mode="wait">
            <motion.div
              key={cur + String(grid)}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className={
                grid ? 'grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-5' : 'space-y-2'
              }
            >
              {eps.map((e) => (
                <Episode key={e.id} e={e} show={show} cover={d?.cover} grid={grid} seen={seen(e)} />
              ))}
            </motion.div>
          </AnimatePresence>
        </>
      )}
    </section>
  )
}

function Episode({
  e,
  show,
  cover,
  grid,
  seen
}: {
  e: PEpisode
  show: PItem
  cover?: string
  grid: boolean
  seen: number
}): React.JSX.Element {
  const still = e.image || cover || show.logo
  const thumb = (
    <div
      className={clsx(
        'relative flex-none overflow-hidden rounded-xl bg-[var(--surface-2)] ring-1 ring-[var(--line)] group-hover:ring-[var(--accent-line)]',
        grid ? 'aspect-video w-full' : 'aspect-video w-[210px]'
      )}
    >
      <Img
        src={still}
        className={clsx(
          'h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]',
          !e.image && 'opacity-60 blur-[1px]'
        )}
      />
      <div className="absolute inset-0 grid place-items-center bg-black/30 opacity-0 transition-opacity group-hover:opacity-100">
        <span className="grid h-11 w-11 place-items-center rounded-full bg-white text-black shadow-lg">
          <Play size={18} fill="currentColor" className="ml-0.5" />
        </span>
      </div>
      <span className="tnum absolute left-2 top-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold text-white">
        E{e.num}
      </span>
      {e.duration && (
        <span className="tnum absolute bottom-2 right-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10.5px] text-white">
          {e.duration}
        </span>
      )}
      {seen > 0 && (
        <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
          <div className="h-full bg-[var(--accent)]" style={{ width: `${seen * 100}%` }} />
        </div>
      )}
    </div>
  )
  return (
    <div
      className={clsx(
        'group relative',
        !grid && 'flex items-start gap-4 rounded-2xl p-2 hover:bg-[var(--surface)]'
      )}
    >
      <button
        onClick={() => void play(show, 'series', e)}
        className={clsx('text-left', grid ? 'lift block w-full' : 'flex flex-1 items-start gap-4')}
      >
        {thumb}
        <div className={clsx('min-w-0', grid && 'mt-2.5')}>
          <div className="truncate text-[13.5px] font-medium">
            <span className="text-faint">{e.num}.</span> {e.title || `Episode ${e.num}`}
          </div>
          {e.plot && (
            <div
              className={clsx(
                'mt-0.5 text-[12px] leading-relaxed text-faint',
                grid ? 'line-clamp-2' : 'line-clamp-3'
              )}
            >
              {e.plot}
            </div>
          )}
        </div>
      </button>
      <button
        title="Download this episode"
        onClick={() => void download(show, e)}
        className={clsx(
          'press absolute grid h-8 w-8 place-items-center rounded-lg bg-black/60 text-white opacity-0 hover:bg-black/80 group-hover:opacity-100',
          grid ? 'right-2 top-2' : 'right-3 top-3'
        )}
      >
        <Download size={14} />
      </button>
    </div>
  )
}
