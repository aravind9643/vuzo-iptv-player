import { AnimatePresence, motion } from 'motion/react'
import { ChevronRight, Clapperboard, FileText, Film, Heart, Info, Link2, Play, Plus, Server, Star, Tv, AlertTriangle, Clock } from 'lucide-react'
import clsx from 'clsx'
import { useEffect, useMemo, useState } from 'react'
import type { PDetails, PItem, PSection } from '../../../shared/types'
import { Guide } from '../components/Guide'
import { Spinner, spring, useDebounced } from '../components/ui'
import { details } from '../lib/details'
import { programmes, span, useGuideVersion, want } from '../lib/guide'
import { openSource, play, player, resume, usePlayer, visible, type Progress } from '../lib/player'
import { locked, useSettings } from '../lib/settings'
import { useStore } from '../lib/store'
import { Categories } from './Categories'
import { hm, useNow } from './LiveView'
import { go } from './nav'
import { Screen } from './Screen'
import { kindLabel } from './Shell'

/** Open anything: channels play in Live TV, films and series open their page. */
export function openItem(item: PItem, section: PSection): void {
  if (section === 'live') {
    void play(item, 'live')
    go('live')
  } else {
    go(section)
    player.set({ details: { item, section } })
  }
}

type Entry = { item: PItem; section: PSection }
function useLookup(): (id: string, sections?: PSection[]) => Entry | undefined {
  const lib = usePlayer((s) => s.lib)
  const maps = useMemo(() => {
    const m = {} as Record<PSection, Map<string, PItem>>
    for (const s of ['live', 'movies', 'series'] as PSection[]) m[s] = new Map((lib?.sections[s]?.items ?? []).map((i) => [i.id, i]))
    return m
  }, [lib])
  return (id, sections = ['movies', 'series', 'live']) => {
    for (const s of sections) {
      const item = maps[s].get(id)
      if (item && !locked(item.group)) return { item, section: s }
    }
    return undefined
  }
}

/* ---------------- dashboard ---------------- */
export function Dashboard(): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)!
  const favs = usePlayer((s) => s.favs)
  const recent = usePlayer((s) => s.recent)
  const progress = usePlayer((s) => s.progress)
  useSettings((s) => `${s.pinHash}|${s.unlocked}`)
  const find = useLookup()
  const favMedia = favs.map((f) => find(f, ['movies', 'series'])).filter(Boolean) as Entry[]
  const favLive = favs.map((f) => find(f, ['live'])).filter(Boolean) as Entry[]
  const recentAll = recent.map((r) => find(r)).filter(Boolean) as Entry[]
  const cont = progress.map((p) => ({ p, e: find(p.id.split(':')[0], [p.section]) })).filter((x) => x.e) as { p: Progress; e: Entry }[]
  const hero = useMemo(() => {
    const seen = new Set<string>()
    const pool = [...cont.map((c) => c.e), ...favMedia, ...recentAll.filter((r) => r.section !== 'live')]
    if (pool.length < 5)
      for (const s of ['movies', 'series'] as PSection[]) {
        const withArt = (lib.sections[s]?.items ?? []).filter((i) => i.logo && !locked(i.group))
        for (let n = 0; n < 6 && withArt.length; n++) pool.push({ item: withArt[Math.floor(Math.random() * withArt.length)], section: s })
      }
    return pool.filter((e) => e.item.logo && !seen.has(e.item.id) && seen.add(e.item.id)).slice(0, 7)
  }, [lib]) // eslint-disable-line react-hooks/exhaustive-deps
  const counts = (['live', 'movies', 'series'] as PSection[]).filter((s) => lib.sections[s]).map((s) => [s, lib.sections[s]!.items.length] as const)

  return (
    <div className="h-full overflow-auto pb-10">
      {hero.length > 0 ? <Hero list={hero} favs={favs} progress={progress} /> : <div className="h-6" />}
      <div className="space-y-9 px-8">
        <div className="grid grid-cols-3 gap-3">
          {counts.map(([s, n], k) => {
            const I = { live: Tv, movies: Clapperboard, series: Film }[s]
            return (
              <motion.button key={s} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: k * 0.05 }} whileHover={{ y: -2 }} onClick={() => go(s)}
                className="group flex items-center gap-4 rounded-2xl bg-panel2 p-4 text-left ring-1 ring-line transition-colors hover:ring-[var(--accent)]/40">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]"><I size={20} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-semibold">{{ live: 'Live TV', movies: 'Movies', series: 'Series' }[s]}</span>
                  <span className="tnum block text-[12px] text-faint">{n.toLocaleString()} {s === 'live' ? 'channels' : 'titles'}</span>
                </span>
                <ChevronRight size={16} className="text-faint transition-transform group-hover:translate-x-0.5" />
              </motion.button>
            )
          })}
        </div>
        {cont.length > 0 && (
          <Shelf title="Continue Watching">
            {cont.map(({ p, e }) => <ContinueCard key={p.id} p={p} item={e.item} />)}
          </Shelf>
        )}
        {favLive.length > 0 && (
          <Shelf title="Live now on your favourites" all={() => go('favorites')}>
            {favLive.slice(0, 20).map((e) => <LiveCard key={e.item.id} item={e.item} />)}
          </Shelf>
        )}
        {favMedia.length > 0 && (
          <Shelf title="Favourite movies & series" all={() => go('favorites')}>
            {favMedia.slice(0, 30).map((e) => <Poster key={e.item.id} {...e} />)}
          </Shelf>
        )}
        {recentAll.length > 0 && (
          <Shelf title="Recently viewed" all={() => go('recent')}>
            {recentAll.slice(0, 30).map((e) => (e.section === 'live' ? <LiveCard key={e.item.id} item={e.item} /> : <Poster key={e.item.id} {...e} />))}
          </Shelf>
        )}
        {!cont.length && !favs.length && !recent.length && (
          <div className="rounded-2xl border border-dashed border-line px-6 py-10 text-center text-[13px] text-muted">
            Your favourites, recently viewed channels and unfinished films will show up here.
          </div>
        )}
      </div>
    </div>
  )
}

function Hero({ list, favs, progress }: { list: Entry[]; favs: string[]; progress: Progress[] }): React.JSX.Element {
  const [n, setN] = useState(0)
  const [pause, setPause] = useState(false)
  const [d, setD] = useState<Record<string, PDetails>>({})
  const cur = list[n % list.length]
  useEffect(() => {
    if (pause || list.length < 2) return
    const t = setTimeout(() => setN((x) => (x + 1) % list.length), 8000)
    return () => clearTimeout(t)
  }, [n, pause, list.length])
  useEffect(() => {
    if (d[cur.item.id]) return
    let alive = true
    void details(cur.item, cur.section).then((x) => alive && setD((m) => ({ ...m, [cur.item.id]: x })))
    return () => void (alive = false)
  }, [cur]) // eslint-disable-line react-hooks/exhaustive-deps
  const info = d[cur.item.id]
  const p = progress.find((x) => x.id === cur.item.id || x.id.startsWith(`${cur.item.id}:`))
  const kicker = [cur.section === 'series' ? 'Series' : 'Movie', favs.includes(cur.item.id) && 'Favourite', p && 'Continue watching'].filter(Boolean).join(' · ')
  const rating = Number(info?.rating || cur.item.rating || 0)
  const chips = [info?.year || cur.item.year, info?.duration, info?.genre?.split(',')[0]].filter(Boolean) as string[]
  return (
    <div className="relative mx-8 mb-8 mt-2 h-[380px] overflow-hidden rounded-3xl ring-1 ring-line" onMouseEnter={() => setPause(true)} onMouseLeave={() => setPause(false)}>
      <AnimatePresence initial={false}>
        <motion.div key={cur.item.id} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.8 }}>
          <motion.img src={info?.backdrop || cur.item.logo} alt="" initial={{ scale: 1.1 }} animate={{ scale: 1 }} transition={{ duration: 8, ease: 'linear' }}
            className={clsx('h-full w-full object-cover', !info?.backdrop && 'scale-125 opacity-60 blur-2xl')} />
        </motion.div>
      </AnimatePresence>
      <div className="absolute inset-0 bg-gradient-to-r from-[var(--bg)] via-[var(--bg)]/75 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg)]/80 via-transparent to-transparent" />
      <AnimatePresence mode="wait">
        <motion.div key={cur.item.id} initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }} transition={spring} className="absolute inset-y-0 left-0 flex w-[58%] items-center gap-7 pl-10">
          <img src={info?.poster || cur.item.logo} alt="" className="hidden h-[270px] w-[180px] flex-none rounded-2xl object-cover shadow-[0_24px_50px_-16px_rgba(0,0,0,.8)] ring-1 ring-white/10 lg:block" onError={(e) => (e.currentTarget.style.display = 'none')} />
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-[.18em] text-[var(--accent)]">{kicker}</div>
            <h2 className="mt-2 line-clamp-2 text-[34px] font-bold leading-[1.08] tracking-tight">{info?.title || cur.item.name}</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {rating > 0 && <span className="inline-flex items-center gap-1 rounded-lg bg-amber-400/15 px-2 py-0.5 text-[12px] font-semibold text-amber-300"><Star size={11} fill="currentColor" />{rating.toFixed(1)}</span>}
              {chips.map((c) => <span key={c} className="rounded-lg bg-white/10 px-2 py-0.5 text-[12px] backdrop-blur">{c}</span>)}
            </div>
            {info?.plot && <p className="mt-3 line-clamp-3 max-w-[560px] text-[13.5px] leading-relaxed text-[var(--text)]/80">{info.plot}</p>}
            {p && (
              <div className="mt-3 flex max-w-[320px] items-center gap-2 text-[11.5px] text-muted">
                <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/15"><span className="block h-full rounded-full bg-[var(--accent)]" style={{ width: `${(100 * p.pos) / p.dur}%` }} /></span>
                {Math.max(1, Math.round((p.dur - p.pos) / 60))} min left
              </div>
            )}
            <div className="mt-5 flex gap-2.5">
              <motion.button whileTap={{ scale: 0.96 }} onClick={() => (p ? resume(p) : openItem(cur.item, cur.section))} className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-[13.5px] font-semibold text-[#1b0d06]">
                <Play size={15} fill="currentColor" /> {p ? 'Resume' : cur.section === 'series' ? 'Episodes' : 'Play'}
              </motion.button>
              <motion.button whileTap={{ scale: 0.96 }} onClick={() => openItem(cur.item, cur.section)} className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-[13.5px] font-medium backdrop-blur hover:bg-white/15">
                <Info size={15} /> Details
              </motion.button>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
      {list.length > 1 && (
        <div className="absolute bottom-5 right-6 flex gap-1.5">
          {list.map((e, k) => (
            <button key={e.item.id} onClick={() => setN(k)} className="relative h-1.5 overflow-hidden rounded-full bg-white/25 transition-all" style={{ width: k === n % list.length ? 28 : 8 }}>
              {k === n % list.length && !pause && <motion.span key={n} className="absolute inset-y-0 left-0 bg-white" initial={{ width: 0 }} animate={{ width: '100%' }} transition={{ duration: 8, ease: 'linear' }} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Shelf({ title, all, children }: { title: string; all?: () => void; children: React.ReactNode }): React.JSX.Element {
  return (
    <section>
      <div className="mb-3 flex items-center">
        <h2 className="text-[17px] font-semibold">{title}</h2>
        <div className="flex-1" />
        {all && <button onClick={all} className="inline-flex items-center gap-0.5 text-[12.5px] font-medium text-[var(--accent)] hover:underline">See all <ChevronRight size={14} /></button>}
      </div>
      <div className="-mx-2 flex gap-3 overflow-x-auto px-2 pb-3">{children}</div>
    </section>
  )
}

function ContinueCard({ p, item }: { p: Progress; item: PItem }): React.JSX.Element {
  return (
    <motion.button whileHover={{ y: -3 }} onClick={() => resume(p)} className="group w-[280px] flex-none overflow-hidden rounded-2xl bg-panel2 text-left ring-1 ring-line hover:ring-[var(--accent)]/40">
      <div className="relative aspect-video bg-black/30">
        {(p.episode?.image || item.logo) && <img src={p.episode?.image || item.logo} alt="" className="h-full w-full object-cover" onError={(e) => (e.currentTarget.style.display = 'none')} />}
        <div className="absolute inset-0 grid place-items-center bg-black/30 opacity-0 transition-opacity group-hover:opacity-100"><span className="grid h-12 w-12 place-items-center rounded-full bg-white/25 backdrop-blur"><Play size={20} fill="white" className="text-white" /></span></div>
        <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20"><div className="h-full bg-[var(--accent)]" style={{ width: `${(100 * p.pos) / p.dur}%` }} /></div>
      </div>
      <div className="px-3 py-2.5">
        <div className="truncate text-[13px] font-medium">{item.name}</div>
        <div className="truncate text-[11.5px] text-faint">{p.episode ? `S${p.episode.season} E${p.episode.num} · ` : ''}{Math.max(1, Math.round((p.dur - p.pos) / 60))} min left</div>
      </div>
    </motion.button>
  )
}

export function LiveCard({ item }: { item: PItem }): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)!
  const source = usePlayer((s) => s.source)
  useGuideVersion()
  const now = useNow()
  const guided = lib.kind !== 'm3u' || !!lib.epgUrl
  useEffect(() => void (guided && want(lib, source, [item], ...span())), [lib, source, item, guided])
  const cur = (programmes(item.id) ?? []).find((p) => p.start <= now && p.end > now)
  return (
    <motion.button whileHover={{ y: -3 }} onClick={() => openItem(item, 'live')} className="group w-[240px] flex-none rounded-2xl bg-panel2 p-3 text-left ring-1 ring-line hover:ring-[var(--accent)]/40">
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 flex-none place-items-center overflow-hidden rounded-xl bg-black/25 ring-1 ring-line">
          {item.logo ? <img src={item.logo} alt="" loading="lazy" className="h-full w-full object-contain p-1" onError={(e) => (e.currentTarget.style.display = 'none')} /> : <Tv size={18} className="text-faint" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold">{item.name}</span>
          <span className="block truncate text-[11px] text-faint">{item.group}</span>
        </span>
        <span className="flex-none rounded-md bg-red-500 px-1.5 py-0.5 text-[9.5px] font-bold tracking-wider text-white">LIVE</span>
      </div>
      <div className="mt-3 truncate text-[12px] text-muted">{cur ? cur.title : guided ? 'No programme information' : 'Watch live'}</div>
      {cur && (
        <div className="mt-1.5 flex items-center gap-2">
          <span className="tnum text-[10px] text-faint">{hm(cur.start)}</span>
          <span className="h-[3px] flex-1 overflow-hidden rounded-full bg-[var(--line)]"><span className="block h-full rounded-full bg-[var(--accent)]" style={{ width: `${(100 * (now - cur.start)) / (cur.end - cur.start)}%` }} /></span>
          <span className="tnum text-[10px] text-faint">{hm(cur.end)}</span>
        </div>
      )}
    </motion.button>
  )
}

export function Poster({ item, section, wide }: Entry & { wide?: boolean }): React.JSX.Element {
  const favs = usePlayer((s) => s.favs)
  const rating = Number(item.rating || 0)
  return (
    <motion.button whileHover={{ y: -4 }} onClick={() => openItem(item, section)} className={clsx('group flex-none text-left', wide ? 'w-full' : 'w-[150px]')}>
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-panel2 shadow-[0_10px_30px_-15px_rgba(0,0,0,.6)] ring-1 ring-line group-hover:ring-[var(--accent)]/50">
        {item.logo ? <img src={item.logo} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" onError={(e) => (e.currentTarget.style.display = 'none')} /> : <div className="grid h-full place-items-center p-3 text-center text-[12.5px] font-semibold text-muted">{item.name}</div>}
        {rating > 0 && <span className="absolute left-2 top-2 rounded-md bg-black/65 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber-300 backdrop-blur">★ {rating.toFixed(1)}</span>}
        {favs.includes(item.id) && <Heart size={13} fill="currentColor" className="absolute right-2 top-2 text-pink-500 drop-shadow" />}
      </div>
      <div className="mt-2 truncate text-[12.5px] font-medium">{item.name}</div>
      <div className="truncate text-[11px] text-faint">{[section === 'series' ? 'Series' : 'Movie', item.year].filter(Boolean).join(' · ')}</div>
    </motion.button>
  )
}

/* ---------------- favourites / recent / search ---------------- */
export function Collection({ kind }: { kind: 'favorites' | 'recent' | 'search' }): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)!
  const favs = usePlayer((s) => s.favs)
  const recent = usePlayer((s) => s.recent)
  const q = useDebounced(usePlayer((s) => s.q), 200)
  useSettings((s) => `${s.pinHash}|${s.unlocked}|${s.lockWords}`)
  const find = useLookup()
  const groups = useMemo(() => {
    const out: Record<PSection, PItem[]> = { live: [], movies: [], series: [] }
    if (kind === 'search') {
      const t = q.trim().toLowerCase()
      if (t.length >= 2)
        for (const s of ['live', 'movies', 'series'] as PSection[]) out[s] = visible(lib, s, '', t, [], []).filter((i) => i.name.toLowerCase().includes(t)).slice(0, 120)
    } else {
      const t = q.trim().toLowerCase()
      for (const id of kind === 'favorites' ? favs : recent) {
        const e = find(id)
        if (e && (!t || e.item.name.toLowerCase().includes(t))) out[e.section].push(e.item)
      }
    }
    return out
  }, [kind, lib, favs, recent, q]) // eslint-disable-line react-hooks/exhaustive-deps
  const total = groups.live.length + groups.movies.length + groups.series.length
  const title = { favorites: 'Favourites', recent: 'Recently viewed', search: 'Search' }[kind]
  return (
    <div className="h-full overflow-auto px-8 pb-10 pt-4">
      <div className="mb-6 flex items-baseline gap-3">
        <h1 className="text-[24px] font-bold tracking-tight">{title}</h1>
        <span className="tnum text-[13px] text-faint">{total.toLocaleString()} items</span>
      </div>
      {kind === 'search' && q.trim().length < 2 ? (
        <Blank icon={<SearchIcon />} text="Type in the search box above to search channels, movies and series in this playlist." />
      ) : !total ? (
        <Blank icon={kind === 'favorites' ? <Heart size={26} /> : <Clock size={26} />} text={kind === 'search' ? 'Nothing matches.' : kind === 'favorites' ? 'Press ♥ on a channel, film or series to keep it here.' : 'What you watch shows up here.'} />
      ) : (
        <div className="space-y-9">
          {groups.live.length > 0 && (
            <section>
              <h2 className="mb-3 text-[16px] font-semibold">Live TV <span className="tnum text-[12px] font-normal text-faint">{groups.live.length}</span></h2>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3">{groups.live.slice(0, 60).map((i) => <LiveCard key={i.id} item={i} />)}</div>
            </section>
          )}
          {(['movies', 'series'] as PSection[]).map((s) => groups[s].length > 0 && (
            <section key={s}>
              <h2 className="mb-3 text-[16px] font-semibold">{s === 'movies' ? 'Movies' : 'Series'} <span className="tnum text-[12px] font-normal text-faint">{groups[s].length}</span></h2>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-4">{groups[s].map((i) => <Poster key={i.id} item={i} section={s} wide />)}</div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
const SearchIcon = (): React.JSX.Element => <Tv size={26} />
function Blank({ icon, text }: { icon: React.ReactNode; text: string }): React.JSX.Element {
  return (
    <div className="grid place-items-center py-24 text-center">
      <div className="mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-panel2 text-faint ring-1 ring-line">{icon}</div>
      <div className="max-w-[360px] text-[13.5px] text-muted">{text}</div>
    </div>
  )
}

/* ---------------- multi-channel guide ---------------- */
export function GuideView(): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)!
  const group = usePlayer((s) => s.group)
  const q = useDebounced(usePlayer((s) => s.q))
  const favs = usePlayer((s) => s.favs)
  const recent = usePlayer((s) => s.recent)
  const playing = usePlayer((s) => s.playing)
  const lockKey = useSettings((s) => `${s.pinHash}|${s.unlocked}|${s.lockWords}`)
  const items = useMemo(() => visible(lib, 'live', group, q, favs, recent), [lib, group, q, favs, recent, lockKey]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex h-full min-h-0 flex-col">
      <Categories section="live" />
      <div className="flex min-h-0 flex-1 flex-col gap-4 px-5 pb-5">
        {playing?.section === 'live' && <div className="h-[38%] flex-none overflow-hidden rounded-2xl ring-1 ring-line"><Screen /></div>}
        <div className="min-h-0 flex-1 overflow-hidden rounded-2xl bg-panel2 ring-1 ring-line"><Guide items={items} /></div>
      </div>
    </div>
  )
}

/* ---------------- no playlist open ---------------- */
const KIND_ICON = { m3u: FileText, xtream: Server, stalker: Link2 } as const
export function Welcome(): React.JSX.Element {
  const sources = usePlayer((s) => s.sources)
  const loading = usePlayer((s) => s.loading)
  const error = usePlayer((s) => s.error)
  const source = usePlayer((s) => s.source)
  const theme = useStore((s) => s.theme)
  void theme
  const sorted = [...sources].sort((a, b) => (b.opened ?? 0) - (a.opened ?? 0))
  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto max-w-[980px] px-8 py-14">
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={spring} className="text-center">
          <motion.div animate={{ y: [0, -6, 0] }} transition={{ repeat: Infinity, duration: 4, ease: 'easeInOut' }} className="mx-auto mb-6 grid h-20 w-20 place-items-center rounded-3xl bg-gradient-to-br from-brand-1 to-brand-2 shadow-[0_20px_50px_-12px_var(--glow)]">
            <Tv size={36} className="text-[#1b0d06]" />
          </motion.div>
          <h1 className="text-[30px] font-bold tracking-tight">{sources.length ? 'Your playlists' : 'Welcome to IPTV Player'}</h1>
          <p className="mx-auto mt-2 max-w-[520px] text-[14px] text-muted">
            {sources.length ? 'Pick a playlist to open, or add another one.' : 'Add an M3U playlist, an Xtream Codes account or a Stalker portal to start watching live TV, movies and series.'}
          </p>
          <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }} onClick={() => player.set({ adding: {} })} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-6 py-3 text-[14px] font-semibold text-[#1b0d06] shadow-[0_12px_30px_-10px_var(--glow)]">
            <Plus size={17} /> Add playlist
          </motion.button>
        </motion.div>

        {loading && <div className="mt-10 flex items-center justify-center gap-2 text-[13px] text-muted"><Spinner /> Opening playlist…</div>}
        {error && !loading && (
          <div className="mx-auto mt-10 flex max-w-[560px] items-start gap-3 rounded-2xl bg-bad/10 px-4 py-3 text-[13px] text-bad ring-1 ring-bad/30">
            <AlertTriangle size={16} className="mt-0.5 flex-none" /> <span className="min-w-0 break-words">{error}</span>
          </div>
        )}

        {sorted.length > 0 && (
          <div className="mt-12 grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3">
            {sorted.map((s, k) => {
              const I = KIND_ICON[s.kind]
              return (
                <motion.div key={s.source} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: k * 0.04 }} whileHover={{ y: -3 }}
                  className={clsx('group relative flex items-center gap-3 rounded-2xl bg-panel2 p-4 ring-1 transition-colors', s.source === source && loading ? 'ring-[var(--accent)]/60' : 'ring-line hover:ring-[var(--accent)]/40')}>
                  <button onClick={() => void openSource(s.source)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <span className="grid h-11 w-11 flex-none place-items-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]"><I size={18} /></span>
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-semibold">{s.title}</span>
                      <span className="block truncate text-[11.5px] text-faint">{kindLabel(s.kind)}{s.count ? ` · ${s.count.toLocaleString()}` : ''}{s.opened ? ` · opened ${new Date(s.opened).toLocaleDateString()}` : ''}</span>
                    </span>
                  </button>
                  <button title="Edit" onClick={() => player.set({ adding: { edit: s } })} className="rounded-lg p-1.5 text-faint opacity-0 hover:bg-[var(--line)] hover:text-[var(--text)] group-hover:opacity-100"><Info size={14} /></button>
                </motion.div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
