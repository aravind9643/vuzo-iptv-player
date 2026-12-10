import { AnimatePresence, motion } from 'motion/react'
import { Download, Heart, Library, Play, RotateCcw, Star, X, Clapperboard } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { PDetails } from '../../../shared/types'
import { details } from '../lib/details'
import { download, openSeries, play, player, resume, toggleFav, usePlayer } from '../lib/player'
import { useSettings } from '../lib/settings'
import { setState, useStore } from '../lib/store'
import { Button, Spinner, spring } from './ui'

/** Film / series page: backdrop, poster, plot, cast, trailer, and what you can do with it. */
export function DetailsDialog(): React.JSX.Element {
  const open = usePlayer((s) => s.details)
  const favs = usePlayer((s) => s.favs)
  const progress = usePlayer((s) => s.progress)
  const tmdbKey = useSettings((s) => s.tmdbKey)
  const [d, setD] = useState<PDetails | null>(null)
  const close = (): void => player.set({ details: null })
  const view = useStore((s) => s.view)
  useEffect(() => {
    if (view !== 'player') player.set({ details: null })
  }, [view])

  useEffect(() => {
    if (!open) return
    let alive = true
    setD(null)
    void details(open.item, open.section).then((x) => alive && setD(x))
    const k = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', k)
    return () => {
      alive = false
      window.removeEventListener('keydown', k)
    }
  }, [open, tmdbKey])

  const item = open?.item
  const fav = !!item && favs.includes(item.id)
  const prog = item && progress.find((p) => p.id === item.id)
  const isSeries = open?.section === 'series'

  return (
    <AnimatePresence>
      {open && item && (
        <motion.div
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-6 backdrop-blur-[3px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={close}
        >
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={spring}
            onClick={(e) => e.stopPropagation()}
            className="solid relative max-h-[90vh] w-[min(980px,96vw)] overflow-auto rounded-3xl shadow-[0_40px_100px_-20px_rgba(0,0,0,.8)]"
          >
            {/* backdrop */}
            <div className="relative h-[300px] overflow-hidden">
              {(d?.backdrop || d?.poster || item.logo) && (
                <motion.img
                  initial={{ scale: 1.08, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
                  src={d?.backdrop || d?.poster || item.logo}
                  alt=""
                  className={
                    d?.backdrop
                      ? 'h-full w-full object-cover'
                      : 'h-full w-full scale-125 object-cover blur-2xl'
                  }
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[var(--panel-solid)] via-[var(--panel-solid)]/50 to-transparent" />
              <button
                onClick={close}
                className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-black/50 text-white backdrop-blur hover:bg-black/70"
              >
                <X size={16} />
              </button>
            </div>
            <div className="relative -mt-44 flex gap-7 px-8 pb-8">
              <motion.img
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ ...spring, delay: 0.1 }}
                src={d?.poster || item.logo}
                alt=""
                className="hidden h-[300px] w-[200px] flex-none rounded-2xl bg-panel2 object-cover shadow-2xl ring-1 ring-white/10 sm:block"
                onError={(e) => (e.currentTarget.style.visibility = 'hidden')}
              />
              <div className="min-w-0 flex-1 pt-20">
                <h2 className="text-[28px] font-bold leading-tight tracking-tight">
                  {d?.title || item.name}
                </h2>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
                  {(d?.year || item.year) && <span>{d?.year || item.year}</span>}
                  {d?.duration && <span>{d.duration}</span>}
                  {(d?.rating || item.rating) && Number(d?.rating || item.rating) > 0 && (
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <Star size={13} fill="currentColor" />{' '}
                      {Number(d?.rating || item.rating).toFixed(1)}
                    </span>
                  )}
                  {d?.genre && <span>{d.genre}</span>}
                  <span className="text-faint">{item.group}</span>
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                  {isSeries ? (
                    <Button
                      variant="primary"
                      icon={<Library size={15} />}
                      onClick={() => {
                        close()
                        void openSeries(item)
                      }}
                    >
                      Episodes
                    </Button>
                  ) : (
                    <>
                      {prog && (
                        <Button
                          variant="primary"
                          icon={<RotateCcw size={15} />}
                          onClick={() => {
                            close()
                            resume(prog)
                          }}
                        >
                          Resume · {Math.round((prog.dur - prog.pos) / 60)} min left
                        </Button>
                      )}
                      <Button
                        variant={prog ? 'secondary' : 'primary'}
                        icon={<Play size={15} fill="currentColor" />}
                        onClick={() => {
                          close()
                          void play(item, 'movies')
                        }}
                      >
                        {prog ? 'From the start' : 'Play'}
                      </Button>
                      <Button icon={<Download size={15} />} onClick={() => void download(item)}>
                        Download
                      </Button>
                    </>
                  )}
                  {d?.trailer && (
                    <Button
                      icon={<Clapperboard size={15} />}
                      onClick={() =>
                        window.api.openExternal(`https://www.youtube.com/watch?v=${d.trailer}`)
                      }
                    >
                      Trailer
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    icon={
                      <Heart
                        size={15}
                        fill={fav ? 'currentColor' : 'none'}
                        className={fav ? 'text-pink-500' : ''}
                      />
                    }
                    onClick={() => toggleFav(item)}
                  >
                    {fav ? 'Favourite' : 'Add to favourites'}
                  </Button>
                </div>
                {!d ? (
                  <div className="mt-6 flex items-center gap-2 text-[13px] text-muted">
                    <Spinner /> Loading details…
                  </div>
                ) : (
                  <>
                    {d.plot && (
                      <p className="mt-5 max-w-[640px] text-[14px] leading-relaxed text-[var(--text)]/90">
                        {d.plot}
                      </p>
                    )}
                    {d.director && (
                      <div className="mt-3 text-[13px] text-muted">
                        Director <span className="text-[var(--text)]">{d.director}</span>
                      </div>
                    )}
                    {d.error && <div className="mt-4 text-[12.5px] text-faint">{d.error}</div>}
                    {!d.plot && !d.error && !tmdbKey && (
                      <div className="mt-4 text-[12.5px] text-faint">
                        No description from the server.{' '}
                        <button
                          className="text-[var(--accent)] hover:underline"
                          onClick={() => {
                            close()
                            setState({ view: 'settings' })
                          }}
                        >
                          Add a TMDB key
                        </button>{' '}
                        for plots, cast and trailers.
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
            {d?.cast && d.cast.length > 0 && (
              <div className="border-t border-line px-8 py-5">
                <div className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-faint">
                  Cast
                </div>
                <div className="flex gap-4 overflow-x-auto pb-1">
                  {d.cast.map((c, n) => (
                    <motion.div
                      key={c.name + n}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: n * 0.03 }}
                      className="w-[92px] flex-none text-center"
                    >
                      <div className="mx-auto h-[92px] w-[92px] overflow-hidden rounded-full bg-panel2 ring-1 ring-line">
                        {c.photo ? (
                          <img
                            src={c.photo}
                            alt=""
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="grid h-full place-items-center text-[22px] font-semibold text-faint">
                            {c.name[0]}
                          </div>
                        )}
                      </div>
                      <div className="mt-2 line-clamp-2 text-[12px] font-medium">{c.name}</div>
                      {c.role && (
                        <div className="line-clamp-1 text-[11px] text-faint">{c.role}</div>
                      )}
                    </motion.div>
                  ))}
                </div>
              </div>
            )}
            {d?.source === 'tmdb' && (
              <div className="px-8 pb-4 text-[10.5px] text-faint">
                Details from TMDB. This product uses the TMDB API but is not endorsed or certified
                by TMDB.
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
