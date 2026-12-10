import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, Clapperboard, Download, Heart, LayoutGrid, List, Play, RotateCcw, Star } from 'lucide-react'
import clsx from 'clsx'
import { useEffect, useState } from 'react'
import type { PDetails, PEpisode } from '../../../shared/types'
import { Spinner, spring } from '../components/ui'
import { details } from '../lib/details'
import { download, openSeries, play, player, resume, toggleFav, usePlayer } from '../lib/player'
import { useSettings } from '../lib/settings'
import { go } from './nav'

/** Cinematic film / series page: backdrop, poster, facts, plot, cast; episodes for a series. */
export function DetailsPage(): React.JSX.Element {
  const open = usePlayer((s) => s.details)!
  const favs = usePlayer((s) => s.favs)
  const progress = usePlayer((s) => s.progress)
  const series = usePlayer((s) => s.series)
  const tmdbKey = useSettings((s) => s.tmdbKey)
  const [d, setD] = useState<PDetails | null>(null)
  const [more, setMore] = useState(false)
  const { item, section } = open
  const isSeries = section === 'series' && !item.url
  useEffect(() => {
    let alive = true
    setD(null)
    void details(item, section).then((x) => alive && setD(x))
    if (isSeries && series?.item.id !== item.id) void openSeries(item)
    return () => void (alive = false)
  }, [item, section, tmdbKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const fav = favs.includes(item.id)
  const prog = progress.find((p) => (isSeries ? p.id.startsWith(`${item.id}:`) : p.id === item.id))
  const eps = series?.item.id === item.id ? series.data?.episodes ?? [] : []
  const firstEp = [...eps].sort((a, b) => Number(a.season) - Number(b.season) || a.num - b.num)[0]
  const playNext = (): void => {
    if (prog) return resume(prog)
    if (isSeries) { if (firstEp) void play(item, 'series', firstEp) }
    else void play(item, section)
  }
  const art = d?.backdrop || d?.poster || series?.data?.cover || item.logo
  const plot = d?.plot || (series?.item.id === item.id ? series.data?.plot : '')
  const chips = [d?.year || item.year, d?.duration, d?.genre, item.group].filter(Boolean) as string[]
  const rating = Number(d?.rating || item.rating || 0)

  return (
    <div className="relative h-full overflow-auto">
      {/* backdrop */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[560px] overflow-hidden">
        {art && (
          <motion.img key={art} initial={{ scale: 1.08, opacity: 0 }} animate={{ scale: 1, opacity: 0.55 }} transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }} src={art} alt=""
            className={clsx('h-full w-full object-cover', !d?.backdrop && 'scale-125 blur-2xl')} />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg)] via-[var(--bg)]/70 to-[var(--bg)]/10" />
        <div className="absolute inset-0 bg-gradient-to-r from-[var(--bg)] via-[var(--bg)]/40 to-transparent" />
      </div>

      <div className="relative mx-auto max-w-[1200px] px-10 pb-12 pt-6">
        <button onClick={() => player.set({ details: null })} className="mb-6 inline-flex items-center gap-1.5 rounded-xl bg-black/30 px-3 py-1.5 text-[12.5px] font-medium backdrop-blur hover:bg-black/50">
          <ArrowLeft size={14} /> Back
        </button>
        <div className="flex gap-9">
          <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...spring, delay: 0.05 }} className="hidden w-[250px] flex-none md:block">
            <div className="aspect-[2/3] overflow-hidden rounded-2xl bg-panel2 shadow-[0_30px_60px_-20px_rgba(0,0,0,.8)] ring-1 ring-white/10">
              {(d?.poster || item.logo) && <img src={d?.poster || item.logo} alt="" className="h-full w-full object-cover" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />}
            </div>
          </motion.div>
          <motion.div initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...spring, delay: 0.1 }} className="min-w-0 flex-1 pt-6">
            <div className="text-[11.5px] font-bold uppercase tracking-[.18em] text-[var(--accent)]">{isSeries ? 'Series' : 'Movie'}{fav ? ' · Favourite' : ''}</div>
            <h1 className="mt-2 text-[40px] font-bold leading-[1.05] tracking-tight">{d?.title || item.name}</h1>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {rating > 0 && <span className="inline-flex items-center gap-1 rounded-lg bg-amber-400/15 px-2 py-1 text-[12px] font-semibold text-amber-300"><Star size={12} fill="currentColor" /> {rating.toFixed(1)}</span>}
              {chips.map((c) => <span key={c} className="rounded-lg bg-white/10 px-2 py-1 text-[12px] text-[var(--text)]/85 backdrop-blur">{c}</span>)}
            </div>
            {!d ? (
              <div className="mt-6 flex items-center gap-2 text-[13px] text-muted"><Spinner /> Loading details…</div>
            ) : plot ? (
              <div className="mt-5 max-w-[720px]">
                <p className={clsx('text-[14.5px] leading-relaxed text-[var(--text)]/90', !more && 'line-clamp-3')}>{plot}</p>
                {plot.length > 240 && <button onClick={() => setMore(!more)} className="mt-1 text-[12.5px] font-medium text-[var(--accent)] hover:underline">{more ? 'Less' : 'More'}</button>}
              </div>
            ) : !tmdbKey ? (
              <div className="mt-5 text-[12.5px] text-faint">No description from the server. <button className="text-[var(--accent)] hover:underline" onClick={() => go('settings')}>Add a TMDB key</button> for plots, cast and trailers.</div>
            ) : d.error ? <div className="mt-5 text-[12.5px] text-faint">{d.error}</div> : null}

            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <motion.button whileTap={{ scale: 0.96 }} onClick={playNext} disabled={isSeries && !firstEp && !prog}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-[14px] font-semibold text-[#0f1115] shadow-[0_10px_30px_-10px_var(--glow)] disabled:opacity-40">
                {prog ? <RotateCcw size={16} /> : <Play size={16} fill="currentColor" />}
                {prog ? `Resume${prog.episode ? ` S${prog.episode.season}E${prog.episode.num}` : ''} · ${Math.max(1, Math.round((prog.dur - prog.pos) / 60))} min left` : isSeries ? (firstEp ? `Play S${firstEp.season}E${firstEp.num}${firstEp.title ? ` · ${firstEp.title}` : ''}` : 'Loading episodes…') : 'Play'}
              </motion.button>
              {prog && !isSeries && <Btn onClick={() => void play(item, section)} icon={<Play size={15} />}>From the start</Btn>}
              {!isSeries && <Btn onClick={() => void download(item)} icon={<Download size={15} />}>Download</Btn>}
              {d?.trailer && <Btn onClick={() => window.api.openExternal(`https://www.youtube.com/watch?v=${d.trailer}`)} icon={<Clapperboard size={15} />}>Trailer</Btn>}
              <motion.button whileTap={{ scale: 0.9 }} title={fav ? 'Remove from favourites' : 'Add to favourites'} onClick={() => toggleFav(item)} className={clsx('grid h-10 w-10 place-items-center rounded-xl bg-white/10 backdrop-blur hover:bg-white/15', fav && 'text-pink-500')}>
                <motion.span animate={{ scale: fav ? [1, 1.35, 1] : 1 }}><Heart size={17} fill={fav ? 'currentColor' : 'none'} /></motion.span>
              </motion.button>
            </div>
            {(d?.cast?.length || d?.director) && (
              <div className="mt-6 space-y-1.5 text-[13px]">
                {!!d?.cast?.length && <div><span className="text-faint">Starring </span>{d.cast.slice(0, 5).map((c) => c.name).join(', ')}</div>}
                {d?.director && <div><span className="text-faint">Director </span>{d.director}</div>}
              </div>
            )}
          </motion.div>
        </div>

        {isSeries && <Episodes />}

        {!!d?.cast?.length && (
          <section className="mt-10">
            <h2 className="mb-4 text-[18px] font-semibold">Cast</h2>
            <div className="flex gap-5 overflow-x-auto pb-2">
              {d.cast.map((c, n) => (
                <motion.div key={c.name + n} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: n * 0.03 }} className="w-[96px] flex-none text-center">
                  <div className="mx-auto h-[96px] w-[96px] overflow-hidden rounded-full bg-panel2 ring-1 ring-line">
                    {c.photo ? <img src={c.photo} alt="" loading="lazy" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-[22px] font-semibold text-faint">{c.name[0]}</div>}
                  </div>
                  <div className="mt-2 line-clamp-2 text-[12px] font-medium">{c.name}</div>
                  {c.role && <div className="line-clamp-1 text-[11px] text-faint">{c.role}</div>}
                </motion.div>
              ))}
            </div>
          </section>
        )}
        {d?.source === 'tmdb' && <div className="mt-8 text-[10.5px] text-faint">Details from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</div>}
      </div>
    </div>
  )
}

function Btn({ onClick, icon, children }: { onClick: () => void; icon: React.ReactNode; children: React.ReactNode }): React.JSX.Element {
  return (
    <motion.button whileTap={{ scale: 0.96 }} onClick={onClick} className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-[13.5px] font-medium backdrop-blur hover:bg-white/15">
      {icon}{children}
    </motion.button>
  )
}

function Episodes(): React.JSX.Element {
  const series = usePlayer((s) => s.series)
  const progress = usePlayer((s) => s.progress)
  const [season, setSeason] = useState('')
  const [grid, setGrid] = useState(() => localStorage.getItem('tv.eps') !== 'list')
  const d = series?.data
  const seasons = [...(d?.seasons ?? [])].sort((a, b) => Number(a) - Number(b))
  const cur = season || seasons[0] || ''
  const eps = (d?.episodes ?? []).filter((e) => e.season === cur).sort((a, b) => a.num - b.num)
  const seen = (e: PEpisode): number => {
    const p = progress.find((x) => x.id === `${series!.item.id}:${e.id}`)
    return p ? p.pos / p.dur : 0
  }
  return (
    <section className="mt-12">
      <div className="mb-4 flex items-center gap-3">
        <h2 className="text-[20px] font-semibold">Episodes</h2>
        <div className="flex-1" />
        <div className="flex rounded-lg bg-panel2 p-0.5 ring-1 ring-line">
          {[true, false].map((g) => (
            <button key={String(g)} onClick={() => { setGrid(g); localStorage.setItem('tv.eps', g ? 'grid' : 'list') }} className={clsx('rounded-md p-1.5', grid === g ? 'bg-[var(--panel-solid)] text-[var(--text)] shadow' : 'text-faint hover:text-muted')}>
              {g ? <LayoutGrid size={14} /> : <List size={14} />}
            </button>
          ))}
        </div>
      </div>
      {!d ? (
        <div className="grid h-32 place-items-center"><Spinner /></div>
      ) : d.error || !d.episodes.length ? (
        <div className="py-8 text-center text-[13px] text-muted">{d.error ?? 'No episodes found.'}</div>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap gap-1.5 border-b border-line">
            {seasons.map((s) => (
              <button key={s} onClick={() => setSeason(s)} className={clsx('relative px-3.5 pb-2.5 pt-1 text-[13px] font-medium transition-colors', s === cur ? 'text-[var(--accent)]' : 'text-muted hover:text-[var(--text)]')}>
                Season {s}
                {s === cur && <motion.span layoutId="season" transition={spring} className="absolute inset-x-2 -bottom-px h-[2px] rounded-full bg-[var(--accent)]" />}
              </button>
            ))}
          </div>
          <AnimatePresence mode="wait">
            <motion.div key={cur + String(grid)} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={grid ? 'grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-4' : 'space-y-2'}>
              {eps.map((e) => <Episode key={e.id} e={e} grid={grid} seen={seen(e)} />)}
            </motion.div>
          </AnimatePresence>
        </>
      )}
    </section>
  )
}

function Episode({ e, grid, seen }: { e: PEpisode; grid: boolean; seen: number }): React.JSX.Element {
  const series = usePlayer((s) => s.series)!
  const still = e.image || series.data?.cover || series.item.logo
  const thumb = (
    <div className={clsx('relative flex-none overflow-hidden rounded-xl bg-panel2 ring-1 ring-line', grid ? 'aspect-video w-full' : 'aspect-video w-[200px]')}>
      {still && <img src={still} alt="" loading="lazy" className={clsx('h-full w-full object-cover transition-transform duration-500 group-hover:scale-105', !e.image && 'opacity-60 blur-[1px]')} onError={(x) => (x.currentTarget.style.display = 'none')} />}
      <div className="absolute inset-0 grid place-items-center bg-black/35 opacity-0 transition-opacity group-hover:opacity-100">
        <span className="grid h-11 w-11 place-items-center rounded-full bg-white/25 backdrop-blur"><Play size={18} fill="white" className="text-white" /></span>
      </div>
      <span className="tnum absolute left-2 top-2 rounded-md bg-black/65 px-1.5 py-0.5 text-[11px] font-semibold text-white">E{e.num}</span>
      {e.duration && <span className="tnum absolute bottom-2 right-2 rounded-md bg-black/65 px-1.5 py-0.5 text-[10.5px] text-white">{e.duration}</span>}
      {seen > 0 && <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20"><div className="h-full bg-[var(--accent)]" style={{ width: `${seen * 100}%` }} /></div>}
    </div>
  )
  return (
    <div className={clsx('group relative', !grid && 'flex items-start gap-4 rounded-2xl p-2 hover:bg-panel2')}>
      <button onClick={() => void play(series.item, 'series', e)} className={clsx('text-left', grid ? 'block w-full' : 'flex flex-1 items-start gap-4')}>
        {thumb}
        <div className={clsx('min-w-0', grid && 'mt-2.5')}>
          <div className="truncate text-[13.5px] font-medium">{e.num}. {e.title || `Episode ${e.num}`}</div>
          {e.plot && <div className={clsx('mt-0.5 text-[12px] text-faint', grid ? 'line-clamp-2' : 'line-clamp-3')}>{e.plot}</div>}
        </div>
      </button>
      <button title="Download this episode" onClick={() => void download(series.item, e)} className={clsx('absolute rounded-lg bg-black/60 p-1.5 text-white opacity-0 backdrop-blur hover:bg-black/80 group-hover:opacity-100', grid ? 'right-2 top-2' : 'right-3 top-3')}>
        <Download size={14} />
      </button>
    </div>
  )
}
