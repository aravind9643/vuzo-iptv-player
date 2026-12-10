import { AnimatePresence, motion } from 'motion/react'
import { ChevronLeft, ChevronRight, Heart, History, Info, Play, Tv } from 'lucide-react'
import clsx from 'clsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PEpg, PItem } from '../../../shared/types'
import { Spinner, useDebounced } from '../components/ui'
import { programmes, span, useGuideVersion, want } from '../lib/guide'
import { play, playCatchup, toggleFav, usePlayer, visible, zap } from '../lib/player'
import { useSettings } from '../lib/settings'
import { Categories } from './Categories'
import { Screen } from './Screen'

export const hm = (t: number): string => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
const pct = (p: PEpg, now: number): number => Math.min(100, Math.max(0, (100 * (now - p.start)) / (p.end - p.start)))

/** Ticks every 30 s so progress bars move. */
export function useNow(ms = 30_000): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

/** Live TV: categories · channels with what's on · player with the day's programmes. */
export function LiveView(): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)!
  const group = usePlayer((s) => s.group)
  const q = useDebounced(usePlayer((s) => s.q))
  const favs = usePlayer((s) => s.favs)
  const recent = usePlayer((s) => s.recent)
  const lockKey = useSettings((s) => `${s.pinHash}|${s.unlocked}|${s.lockWords}`)
  const items = useMemo(() => visible(lib, 'live', group, q, favs, recent), [lib, group, q, favs, recent, lockKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const [info, setInfo] = useState<PItem | null>(null)
  useDigits()

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Categories section="live" />
      <div className="flex min-h-0 flex-1 gap-4 px-5 pb-5">
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div className="aspect-video max-h-[60%] w-full flex-none overflow-hidden rounded-2xl bg-black shadow-[0_30px_60px_-30px_rgba(0,0,0,.9)] ring-1 ring-line"><Screen /></div>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl bg-panel2 ring-1 ring-line"><DayGuide pick={info} /></div>
        </div>
        <div className="flex w-[380px] flex-none flex-col overflow-hidden rounded-2xl bg-panel2 ring-1 ring-line">
          <div className="flex h-12 flex-none items-center justify-between border-b border-line px-4">
            <span className="text-[13.5px] font-semibold">Channels</span>
            <span className="tnum rounded-full bg-[var(--line)] px-2 py-0.5 text-[11px] text-muted">{items.length.toLocaleString()}</span>
          </div>
          <div className="min-h-0 flex-1 pt-1"><Channels items={items} onInfo={setInfo} /></div>
        </div>
      </div>
    </div>
  )
}

const ROW = 68
function Channels({ items, onInfo }: { items: PItem[]; onInfo: (i: PItem) => void }): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)!
  const source = usePlayer((s) => s.source)
  const playing = usePlayer((s) => s.playing)
  const favs = usePlayer((s) => s.favs)
  const ref = useRef<HTMLDivElement>(null)
  const [top, setTop] = useState(0)
  const [h, setH] = useState(600)
  useGuideVersion()
  const now = useNow()
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setH(el.clientHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => { ref.current?.scrollTo({ top: 0 }) }, [items])
  const from = Math.max(0, Math.floor(top / ROW) - 6)
  const to = Math.min(items.length, Math.ceil((top + h) / ROW) + 6)
  const guided = lib.kind !== 'm3u' || !!lib.epgUrl
  useEffect(() => {
    if (!guided || from >= to) return
    const t = setTimeout(() => void want(lib, source, items.slice(from, to), ...span()), 150)
    return () => clearTimeout(t)
  }, [lib, source, items, from, to, guided])

  return (
    <div ref={ref} onScroll={(e) => setTop(e.currentTarget.scrollTop)} className="h-full overflow-auto px-2">
      {!items.length && <div className="p-8 text-center text-[13px] text-muted">Nothing here.</div>}
      <div style={{ height: items.length * ROW, position: 'relative' }}>
        {items.slice(from, to).map((it, k) => {
          const on = it.id === playing?.item.id
          const fav = favs.includes(it.id)
          const cur = (programmes(it.id) ?? []).find((p) => p.start <= now && p.end > now)
          return (
            <div key={it.id} style={{ top: (from + k) * ROW, height: ROW }} className="absolute inset-x-0 py-0.5">
              <div onClick={() => void play(it, 'live')} className={clsx('group flex h-full cursor-pointer items-center gap-3 rounded-xl px-2.5 transition-colors', on ? 'bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]/30' : 'hover:bg-[var(--line)]')}>
                <div className="relative grid h-11 w-11 flex-none place-items-center overflow-hidden rounded-lg bg-panel2 ring-1 ring-line">
                  {it.logo ? <img src={it.logo} alt="" loading="lazy" className="h-full w-full object-contain p-0.5" onError={(e) => (e.currentTarget.style.display = 'none')} /> : <Tv size={16} className="text-faint" />}
                  {on && <Bars />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className={clsx('truncate text-[13px]', on ? 'font-semibold text-[var(--accent)]' : 'font-medium')}>
                    {it.num !== undefined && <span className="tnum mr-1 text-faint">{it.num}.</span>}{it.name}
                  </div>
                  {cur ? (
                    <>
                      <div className="truncate text-[11.5px] text-muted">{cur.title}</div>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="tnum text-[10px] text-faint">{hm(cur.start)}</span>
                        <span className="h-[3px] flex-1 overflow-hidden rounded-full bg-[var(--line)]"><span className="block h-full rounded-full bg-[var(--accent)]" style={{ width: `${pct(cur, now)}%` }} /></span>
                        <span className="tnum text-[10px] text-faint">{hm(cur.end)}</span>
                      </div>
                    </>
                  ) : (
                    <div className="truncate text-[11.5px] text-faint">{guided ? 'No programme information' : it.group}</div>
                  )}
                </div>
                <div className="flex flex-none flex-col items-center gap-0.5">
                  {guided && <button title="Programme guide" onClick={(e) => { e.stopPropagation(); onInfo(it) }} className="rounded-lg p-1 text-faint opacity-0 hover:text-[var(--text)] group-hover:opacity-100"><Info size={14} /></button>}
                  <button title={fav ? 'Remove from favourites' : 'Add to favourites'} onClick={(e) => { e.stopPropagation(); toggleFav(it) }} className={clsx('rounded-lg p-1', fav ? 'text-pink-500' : 'text-faint opacity-0 hover:text-pink-400 group-hover:opacity-100')}>
                    <motion.span animate={{ scale: fav ? [1, 1.35, 1] : 1 }} className="block"><Heart size={14} fill={fav ? 'currentColor' : 'none'} /></motion.span>
                  </button>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function Bars(): React.JSX.Element {
  return (
    <span className="absolute inset-0 grid place-items-center bg-black/55">
      <span className="flex h-3.5 items-end gap-[2px]">
        {[0, 1, 2].map((b) => <motion.span key={b} className="w-[3px] rounded-full bg-white" animate={{ height: ['30%', '100%', '45%'] }} transition={{ repeat: Infinity, duration: 0.9, delay: b * 0.15, repeatType: 'mirror' }} />)}
      </span>
    </span>
  )
}

/** The chosen (or playing) channel's programmes for one day, with catch-up. */
function DayGuide({ pick }: { pick: PItem | null }): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)!
  const source = usePlayer((s) => s.source)
  const playing = usePlayer((s) => s.playing)
  const live = playing?.section === 'live' ? playing.item : null
  const [chosen, setChosen] = useState<PItem | null>(null)
  useEffect(() => setChosen(pick), [pick])
  useEffect(() => setChosen(null), [live?.id])
  const item = chosen ?? live
  const [day, setDay] = useState(0)
  const [busy, setBusy] = useState(false)
  useGuideVersion()
  const now = useNow()
  useEffect(() => {
    if (!item) return
    setBusy(true)
    void want(lib, source, [item], ...span()).finally(() => setBusy(false))
  }, [lib, source, item])
  useEffect(() => setDay(0), [item?.id])
  const d0 = new Date(); d0.setHours(0, 0, 0, 0); d0.setDate(d0.getDate() + day)
  const a = d0.getTime(), b = a + 86400_000
  const list = (item ? programmes(item.id) ?? [] : []).filter((p) => p.end > a && p.start < b)
  const listRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    listRef.current?.querySelector('[data-now]')?.scrollIntoView({ block: 'center' })
  }, [item?.id, day, list.length])
  const archive = !!lib.timeshift && !!item?.archive
  const playingId = playing?.catchup ? `${playing.item.id}@${playing.catchup.start}` : ''

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-12 flex-none items-center gap-2 px-4">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold">{item ? item.name : 'TV guide'}</div>
        </div>
        {item && (
          <div className="flex items-center gap-1">
            <button onClick={() => setDay(day - 1)} disabled={day <= -7} className="rounded-lg p-1.5 text-muted hover:bg-panel2 disabled:opacity-30"><ChevronLeft size={16} /></button>
            <span className="w-[150px] text-center text-[12.5px] font-medium">{day === 0 ? 'Today' : day === -1 ? 'Yesterday' : day === 1 ? 'Tomorrow' : ''}{Math.abs(day) <= 1 ? ', ' : ''}{d0.toLocaleDateString([], { weekday: Math.abs(day) > 1 ? 'long' : undefined, day: 'numeric', month: 'short' })}</span>
            <button onClick={() => setDay(day + 1)} disabled={day >= 3} className="rounded-lg p-1.5 text-muted hover:bg-panel2 disabled:opacity-30"><ChevronRight size={16} /></button>
          </div>
        )}
      </div>
      <div ref={listRef} className="min-h-0 flex-1 overflow-auto px-3 pb-3">
        {!item ? (
          <Empty text="Play a channel, or press ⓘ on one, to see its programmes." />
        ) : busy && !list.length ? (
          <div className="grid h-32 place-items-center"><Spinner /></div>
        ) : !list.length ? (
          <Empty text={lib.kind === 'm3u' && !lib.epgUrl ? 'This playlist has no TV guide. Add an XMLTV source in Settings.' : 'No programmes for this day.'} />
        ) : (
          <AnimatePresence initial={false}>
            {list.map((p) => {
              const isNow = p.start <= now && p.end > now
              const past = p.end <= now
              const replay = past && archive && p.start > Date.now() - item.archive! * 86400_000
              const on = playingId === `${item.id}@${p.start}`
              return (
                <motion.div layout key={p.start} data-now={isNow || undefined} className={clsx('group mb-1.5 rounded-xl px-3.5 py-2.5 ring-1 transition-colors', isNow ? 'bg-[var(--accent-soft)] ring-[var(--accent)]/35' : on ? 'bg-panel2 ring-[var(--accent)]/50' : 'ring-transparent hover:bg-panel2')}>
                  <div className="flex items-center gap-3">
                    <span className={clsx('tnum w-[92px] flex-none text-[12px]', past && !isNow ? 'text-faint' : 'text-muted')}>{hm(p.start)} – {hm(p.end)}</span>
                    <span className={clsx('min-w-0 flex-1 truncate text-[13px] font-medium', past && !isNow && 'text-muted')}>{p.title}</span>
                    {isNow && <span className="flex-none rounded-md bg-red-500 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-white">LIVE</span>}
                    {isNow && live?.id !== item.id && <button onClick={() => void play(item, 'live')} className="flex-none rounded-lg bg-[var(--accent)] px-2 py-1 text-[11px] font-semibold text-[#1b0d06]">Watch</button>}
                    {replay && <button title="Watch from the archive" onClick={() => playCatchup(item, p)} className="inline-flex flex-none items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--accent)] opacity-70 ring-1 ring-[var(--accent)]/40 hover:opacity-100">{on ? <Play size={11} fill="currentColor" /> : <History size={11} />} Catch up</button>}
                  </div>
                  {isNow && <div className="mt-2 h-[3px] overflow-hidden rounded-full bg-[var(--line)]"><div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${pct(p, now)}%` }} /></div>}
                  {p.desc && <div className={clsx('mt-1 text-[11.5px] text-faint', isNow ? 'line-clamp-3' : 'line-clamp-1 group-hover:line-clamp-3')}>{p.desc}</div>}
                </motion.div>
              )
            })}
          </AnimatePresence>
        )}
      </div>
    </div>
  )
}

const Empty = ({ text }: { text: string }): React.JSX.Element => <div className="grid h-32 place-items-center px-6 text-center text-[12.5px] text-faint">{text}</div>

/** Type a channel number to jump to it. */
function useDigits(): void {
  const digits = useRef('')
  const t = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    const k = (e: KeyboardEvent): void => {
      if (/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName) || e.ctrlKey || e.metaKey || !/^\d$/.test(e.key)) return
      digits.current += e.key
      clearTimeout(t.current)
      t.current = setTimeout(() => { zap(Number(digits.current)); digits.current = '' }, 1000)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])
}
