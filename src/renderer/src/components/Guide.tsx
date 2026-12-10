import { motion } from 'motion/react'
import { History, Play, Tv } from 'lucide-react'
import clsx from 'clsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PEpg, PItem } from '../../../shared/types'
import { lastError, programmes, useGuideVersion, want } from '../lib/guide'
import { play, playCatchup, player, usePlayer } from '../lib/player'
import { Button, Spinner } from './ui'

const ROW = 62
const PX = 5 // pixels per minute
const NAME_W = 220
const hm = (t: number): string =>
  new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

/** Channels down, time across: the classic TV guide. */
export function Guide({ items }: { items: PItem[] }): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)!
  const source = usePlayer((s) => s.source)
  const playingId = usePlayer((s) => s.playing?.item.id)
  useGuideVersion()
  const [now, setNow] = useState(() => Date.now())
  const from = useMemo(() => {
    const d = new Date(now - 2 * 3600_000)
    d.setMinutes(0, 0, 0)
    return d.getTime()
  }, [now])
  const to = from + 14 * 3600_000
  const ref = useRef<HTMLDivElement>(null)
  const [view, setView] = useState({ top: 0, h: 600 })
  const [sel, setSel] = useState<{ item: PItem; p: PEpg } | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setView((v) => ({ ...v, h: el.clientHeight })))
    ro.observe(el)
    el.scrollLeft = ((Date.now() - from) / 60000) * PX - 120 // start just before now
    return () => ro.disconnect()
  }, [from])

  const first = Math.max(0, Math.floor(view.top / ROW) - 4)
  const last = Math.min(items.length, Math.ceil((view.top + view.h) / ROW) + 4)
  const shown = items.slice(first, last)
  useEffect(() => {
    if (!shown.length) return
    setLoading(true)
    const t = setTimeout(
      () => void want(lib, source, shown, from, to).finally(() => setLoading(false)),
      120
    )
    return () => clearTimeout(t)
  }, [lib, source, from, to, first, last]) // eslint-disable-line react-hooks/exhaustive-deps

  const width = ((to - from) / 60000) * PX
  const hours = Array.from({ length: 14 }, (_, i) => from + i * 3600_000)
  const noGuide = lib.kind === 'm3u' && !lib.epgUrl

  return (
    <div className="flex h-full min-h-0 flex-col">
      {noGuide ? (
        <div className="grid flex-1 place-items-center p-10 text-center text-muted">
          <div>
            <Tv className="mx-auto mb-3 text-faint" size={36} />
            This playlist has no programme guide (no <span className="mono">url-tvg</span> in its
            header).
          </div>
        </div>
      ) : (
        <div
          ref={ref}
          onScroll={(e) =>
            setView({ top: e.currentTarget.scrollTop, h: e.currentTarget.clientHeight })
          }
          className="relative min-h-0 flex-1 overflow-auto"
        >
          <div
            style={{ width: width + NAME_W, height: items.length * ROW + 36 }}
            className="relative"
          >
            {/* time ruler */}
            <div
              className="sticky top-0 z-20 flex h-9 border-b border-line bg-[var(--panel-solid)]"
              style={{ width: width + NAME_W }}
            >
              <div
                className="sticky left-0 z-10 flex flex-none items-center gap-2 border-r border-line bg-[var(--panel-solid)] px-3 text-[11px] font-semibold uppercase tracking-wider text-faint"
                style={{ width: NAME_W }}
              >
                {loading && <Spinner className="h-3 w-3" />}{' '}
                {new Date(now).toLocaleDateString([], {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'short'
                })}
              </div>
              {hours.map((h) => (
                <div
                  key={h}
                  className="flex-none border-l border-line px-2 pt-2.5 text-[11.5px] text-muted"
                  style={{ width: 60 * PX }}
                >
                  {hm(h)}
                </div>
              ))}
            </div>
            {/* now line */}
            <div
              className="pointer-events-none absolute bottom-0 top-9 z-10 w-0.5 bg-gradient-to-b from-brand-2 to-brand-1 shadow-[0_0_12px_var(--glow)]"
              style={{ left: NAME_W + ((now - from) / 60000) * PX }}
            />
            {shown.map((it, k) => {
              const list = programmes(it.id)
              const y = 36 + (first + k) * ROW
              return (
                <div
                  key={it.id}
                  className="absolute left-0 flex border-b border-line"
                  style={{ top: y, height: ROW, width: width + NAME_W }}
                >
                  <button
                    onClick={() => play(it, 'live')}
                    className={clsx(
                      'sticky left-0 z-10 flex flex-none items-center gap-2.5 border-r border-line bg-[var(--panel-solid)] px-3 text-left hover:bg-panel2',
                      playingId === it.id && 'text-[var(--accent)]'
                    )}
                    style={{ width: NAME_W }}
                  >
                    <div className="grid h-8 w-8 flex-none place-items-center overflow-hidden rounded-md bg-panel2">
                      {it.logo ? (
                        <img
                          src={it.logo}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-contain"
                          onError={(e) => (e.currentTarget.style.display = 'none')}
                        />
                      ) : (
                        <Tv size={13} className="text-faint" />
                      )}
                    </div>
                    <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium">
                      {it.num !== undefined && (
                        <span className="tnum mr-1 text-faint">{it.num}</span>
                      )}
                      {it.name}
                    </span>
                    {it.archive && <History size={12} className="flex-none text-faint" />}
                  </button>
                  <div className="relative flex-1">
                    {!list ? (
                      <div className="shimmer absolute inset-y-2 left-2 right-2 rounded-lg opacity-50" />
                    ) : !list.length ? (
                      <div className="absolute inset-y-2 left-2 flex items-center px-3 text-[12px] text-faint">
                        No guide for this channel
                      </div>
                    ) : (
                      list.map((p) => {
                        const l = ((Math.max(p.start, from) - from) / 60000) * PX
                        const w = ((Math.min(p.end, to) - Math.max(p.start, from)) / 60000) * PX
                        const live = p.start <= now && p.end > now
                        const past = p.end <= now
                        const canReplay =
                          past &&
                          !!it.archive &&
                          now - p.start < it.archive * 864e5 &&
                          !!lib.timeshift
                        return (
                          <button
                            key={p.start}
                            title={`${p.title} · ${hm(p.start)}–${hm(p.end)}`}
                            onClick={() => setSel({ item: it, p })}
                            onDoubleClick={() =>
                              live ? play(it, 'live') : canReplay ? playCatchup(it, p) : undefined
                            }
                            className={clsx(
                              'absolute inset-y-1.5 overflow-hidden rounded-lg border px-2.5 text-left transition-colors',
                              live
                                ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)]'
                                : past
                                  ? 'border-transparent bg-panel2/60 text-muted'
                                  : 'border-line bg-panel2 hover:border-[var(--line-2)]',
                              sel?.p === p && 'ring-2 ring-[var(--accent)]'
                            )}
                            style={{ left: l + 1, width: Math.max(4, w - 2) }}
                          >
                            {live && (
                              <div
                                className="absolute inset-y-0 left-0 bg-[var(--accent)]/10"
                                style={{ width: `${(100 * (now - p.start)) / (p.end - p.start)}%` }}
                              />
                            )}
                            <div className="relative truncate text-[12.5px] font-medium">
                              {canReplay && (
                                <History size={11} className="mr-1 inline text-[var(--accent)]" />
                              )}
                              {p.title}
                            </div>
                            <div className="relative truncate text-[11px] text-faint">
                              {hm(p.start)}–{hm(p.end)}
                            </div>
                          </button>
                        )
                      })
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
      {lastError && !noGuide && (
        <div className="border-t border-line px-4 py-2 text-[12px] text-bad">{lastError}</div>
      )}
      {sel && (
        <Details sel={sel} now={now} timeshift={!!lib.timeshift} onClose={() => setSel(null)} />
      )}
    </div>
  )
}

function Details({
  sel,
  now,
  timeshift,
  onClose
}: {
  sel: { item: PItem; p: PEpg }
  now: number
  timeshift: boolean
  onClose: () => void
}): React.JSX.Element {
  const { item, p } = sel
  const live = p.start <= now && p.end > now
  const canReplay =
    p.end <= now && !!item.archive && timeshift && now - p.start < item.archive * 864e5
  const go = (f: () => void): void => {
    f()
    player.set({ mode: 'browse' })
  }
  return (
    <motion.div
      initial={{ y: 30, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="flex items-start gap-4 border-t border-line bg-[var(--panel-solid)] px-5 py-4"
    >
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-faint">
          {item.name} · {new Date(p.start).toLocaleDateString([], { weekday: 'short' })}{' '}
          {hm(p.start)}–{hm(p.end)}
        </div>
        <div className="text-[15px] font-semibold">{p.title}</div>
        {p.desc && <div className="mt-1 line-clamp-3 text-[12.5px] text-muted">{p.desc}</div>}
      </div>
      <div className="flex flex-none gap-2">
        {live && (
          <Button
            variant="primary"
            icon={<Play size={14} fill="currentColor" />}
            onClick={() => go(() => play(item, 'live'))}
          >
            Watch live
          </Button>
        )}
        {canReplay && (
          <Button
            variant="primary"
            icon={<History size={14} />}
            onClick={() => go(() => playCatchup(item, p))}
          >
            Watch from start
          </Button>
        )}
        {!live && !canReplay && p.start > now && (
          <span className="self-center text-[12.5px] text-muted">
            Starts in {Math.round((p.start - now) / 60000)} min
          </span>
        )}
        <Button variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>
    </motion.div>
  )
}
