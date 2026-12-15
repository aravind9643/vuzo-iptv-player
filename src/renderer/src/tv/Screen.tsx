import { motion } from 'motion/react'
import { Download as DownloadIcon, Maximize2, Radio, SkipForward, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { PItem } from '../../../shared/types'
import { Spinner } from '../components/ui'
import { VideoPlayer } from '../components/VideoPlayer'
import { programmes, span, useGuideVersion, want } from '../lib/guide'
import { recordPlay } from '../lib/health'
import { hm, useNow } from '../lib/hooks'
import { download, player, saveProgress, siblingEpisode, step, usePlayer } from '../lib/player'
import { toast, useStore } from '../lib/store'
import { go, TITLES } from './nav'

/** The video area: what's playing, or an idle hint. */
export function Screen({
  idle = 'Pick a channel to start watching',
  compact
}: {
  idle?: string
  /** small preview: minimal controls, and a button to open Live TV */
  compact?: boolean
}): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)
  const playing = usePlayer((s) => s.playing)
  const series = usePlayer((s) => s.series)
  const externals = usePlayer((s) => s.externals)
  const [upNext, setUpNext] = useState(false)
  if (!playing)
    return (
      // nothing playing: part of the page, not a black screen
      <div className="relative grid h-full place-items-center overflow-hidden bg-[var(--surface)]">
        <div className="relative px-4 text-center">
          <div className="grad-accent mx-auto mb-3 grid h-11 w-11 place-items-center rounded-2xl text-[var(--on-accent)]">
            <Radio size={20} />
          </div>
          <div className="text-[14px] font-medium">{idle}</div>
          <div className="mt-1 text-[12px] text-muted">
            Type a channel number, or press Ctrl+K to find anything
          </div>
        </div>
      </div>
    )
  if (!playing.url)
    return (
      <div className="grid h-full place-items-center bg-black text-white/60">
        <Spinner className="h-8 w-8" />
      </div>
    )
  const zapping = playing.section === 'live' && !playing.catchup
  const isEp = !!playing.episode
  const canStep = zapping || isEp || (playing.section === 'movies' && !playing.catchup)
  const nextEp = isEp && series?.item.id === playing.item.id ? siblingEpisode(1) : undefined
  const sub = playing.catchup
    ? `${playing.item.name} · from the archive`
    : playing.episode
      ? `${playing.item.name} · Season ${playing.episode.season}, episode ${playing.episode.num}`
      : playing.item.group
  return (
    <div className="relative h-full bg-black">
      <VideoPlayer
        compact={compact}
        key={playing.url}
        url={playing.url}
        title={playing.catchup?.title || playing.episode?.title || playing.item.name}
        sub={sub}
        live={zapping}
        logo={playing.section === 'live' ? playing.item.logo : undefined}
        onPrev={
          canStep && !isEp
            ? () => step(-1)
            : isEp && siblingEpisode(-1)
              ? () => step(-1)
              : undefined
        }
        onNext={canStep && !isEp ? () => step(1) : nextEp ? () => step(1) : undefined}
        onProgress={saveProgress}
        onOutcome={
          playing.section === 'live' && !playing.catchup
            ? (ok, why) => recordPlay(playing.item, ok, why)
            : undefined
        }
        onEnded={nextEp ? () => setUpNext(true) : undefined}
        extra={[
          ...(!zapping && !playing.catchup
            ? [
                <button
                  key="dl"
                  title="Download"
                  onClick={() => void download(playing.item, playing.episode)}
                  className="grid h-9 w-9 place-items-center rounded-xl text-white/90 hover:bg-white/15"
                >
                  <DownloadIcon size={17} />
                </button>
              ]
            : []),
          ...externals.map((app) => (
            <button
              key={app}
              title={`Open in ${app.toUpperCase()}`}
              onClick={async () => {
                const r = await window.api.player.external(app, playing.url, playing.item.name)
                toast(r.error || `Opened in ${app.toUpperCase()}`, r.error ? 'bad' : 'ok')
              }}
              className="grid h-9 place-items-center rounded-xl px-2 text-[11px] font-bold text-white/90 hover:bg-white/15"
            >
              {app.toUpperCase()}
            </button>
          ))
        ]}
      >
        {compact ? (
          <button
            title="Open in Live TV"
            onClick={() => go('live')}
            className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-lg bg-black/60 text-white opacity-0 transition-opacity hover:bg-black/80 group-hover/player:opacity-100"
          >
            <Maximize2 size={14} />
          </button>
        ) : zapping && lib && (lib.kind !== 'm3u' || lib.epgUrl) ? (
          <NowNext item={playing.item} />
        ) : null}
      </VideoPlayer>
      {upNext && nextEp && (
        <UpNext
          key={nextEp.id}
          title={nextEp.title || `Episode ${nextEp.num}`}
          label={`S${nextEp.season} · E${nextEp.num}`}
          image={nextEp.image}
          onPlay={() => {
            setUpNext(false)
            step(1)
          }}
          onCancel={() => setUpNext(false)}
        />
      )}
    </div>
  )
}

/** "Next episode in 8…" card after an episode ends. */
function UpNext({
  title,
  label,
  image,
  onPlay,
  onCancel
}: {
  title: string
  label: string
  image?: string
  onPlay: () => void
  onCancel: () => void
}): React.JSX.Element {
  const [n, setN] = useState(8)
  useEffect(() => {
    if (n <= 0) return onPlay()
    const t = setTimeout(() => setN(n - 1), 1000)
    return () => clearTimeout(t)
  }, [n]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <motion.div
      initial={{ opacity: 0, x: 30 }}
      animate={{ opacity: 1, x: 0 }}
      className="absolute bottom-24 right-6 z-10 w-[320px] overflow-hidden rounded-2xl bg-[#111]/95 text-white shadow-2xl ring-1 ring-white/10"
    >
      {image && <img src={image} alt="" className="aspect-video w-full object-cover" />}
      <div className="p-4">
        <div className="eyebrow text-white/50">Up next · {label}</div>
        <div className="mt-1 truncate text-[14px] font-semibold">{title}</div>
        <div className="mt-3 flex gap-2">
          <button
            onClick={onPlay}
            className="relative flex-1 overflow-hidden rounded-lg bg-white py-2 text-[13px] font-semibold text-black"
          >
            <span
              className="absolute inset-y-0 left-0 bg-black/10 transition-[width] duration-1000 ease-linear"
              style={{ width: `${((8 - n) / 8) * 100}%` }}
            />
            <span className="relative inline-flex items-center gap-1.5">
              <SkipForward size={14} /> Play now · {n}
            </span>
          </button>
          <button
            onClick={onCancel}
            className="rounded-lg bg-white/10 px-3 text-[13px] font-medium hover:bg-white/20"
          >
            Cancel
          </button>
        </div>
      </div>
    </motion.div>
  )
}

/** Now / next for the channel on screen, from the guide (or the portal). */
export function NowNext({ item }: { item: PItem }): React.JSX.Element | null {
  const lib = usePlayer((s) => s.lib)!
  const source = usePlayer((s) => s.source)
  useGuideVersion()
  const now = useNow()
  useEffect(() => {
    void want(lib, source, [item], ...span())
  }, [lib, source, item])
  const list = programmes(item.id) ?? []
  const cur = list.find((e) => e.start <= now && e.end > now)
  const next = list.find((e) => e.start >= (cur?.end ?? now))
  if (!cur && !next) return null
  return (
    <motion.div
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-[440px] rounded-xl bg-black/70 px-3.5 py-2.5"
    >
      {cur && (
        <>
          <div className="flex items-baseline gap-2 text-[13px]">
            <span className="eyebrow text-[11.5px] text-[var(--accent-text)]">Now</span>
            <span className="truncate font-semibold">{cur.title}</span>
            <span className="tnum ml-auto whitespace-nowrap text-[11px] text-white/55">
              {hm(cur.start)}–{hm(cur.end)}
            </span>
          </div>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/15">
            <div
              className="grad-accent h-full rounded-full"
              style={{ width: `${(100 * (now - cur.start)) / (cur.end - cur.start)}%` }}
            />
          </div>
          {cur.desc && (
            <div className="mt-1.5 line-clamp-2 text-[11.5px] text-white/60">{cur.desc}</div>
          )}
        </>
      )}
      {next && (
        <div className="mt-1.5 flex items-baseline gap-2 text-[12px] text-white/70">
          <span className="eyebrow text-[11.5px] text-white/45">Next</span>
          <span className="truncate">{next.title}</span>
          <span className="tnum ml-auto whitespace-nowrap text-[11px] text-white/45">
            {hm(next.start)}
          </span>
        </div>
      )}
    </motion.div>
  )
}

/**
 * What's playing keeps going in a corner while you browse the rest of the app: a channel outside
 * Live TV and the guide, a film or episode outside its section.
 */
export function MiniPlayer(): React.JSX.Element | null {
  const view = useStore((s) => s.view)
  const playing = usePlayer((s) => s.playing)
  const dialog = useStore((s) => !!s.dialog)
  if (!playing || !playing.url || dialog || view === 'player') return null
  const live = playing.section === 'live'
  const home = live ? 'live' : playing.section
  if (view === home || (live && view === 'guide')) return null
  const label = live
    ? playing.catchup?.title || playing.item.name
    : playing.episode?.title || playing.item.name
  return (
    <motion.div
      initial={{ opacity: 0, y: 30, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 28 }}
      className="group fixed bottom-5 right-5 z-[45] w-[340px] overflow-hidden rounded-2xl bg-black shadow-[0_30px_70px_-20px_rgba(0,0,0,.9)] ring-1 ring-white/10"
    >
      <div className="aspect-video">
        <VideoPlayer
          key={playing.url}
          url={playing.url}
          title={label}
          live={live && !playing.catchup}
          onProgress={live ? undefined : saveProgress}
          compact
        >
          <div className="absolute right-2 top-2 flex gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
            <button
              title={`Back to ${TITLES[home]}`}
              onClick={() => go(home)}
              className="grid h-8 w-8 place-items-center rounded-lg bg-black/60 text-white hover:bg-black/80"
            >
              <Maximize2 size={14} />
            </button>
            <button
              title="Stop"
              onClick={() => player.set({ playing: null })}
              className="grid h-8 w-8 place-items-center rounded-lg bg-black/60 text-white hover:bg-black/80"
            >
              <X size={15} />
            </button>
          </div>
        </VideoPlayer>
      </div>
      <button
        onClick={() => go(home)}
        className="flex w-full items-center gap-2.5 bg-[#0d0d12] px-3 py-2 text-left text-white"
      >
        {live && !playing.catchup ? (
          <span className="flex items-center gap-1 rounded bg-live px-1.5 py-0.5 text-[9px] font-bold tracking-wider">
            <span className="live-dot" /> LIVE
          </span>
        ) : (
          <span className="rounded bg-white/15 px-1.5 py-0.5 text-[9px] font-bold tracking-wider">
            {playing.episode
              ? `S${playing.episode.season} E${playing.episode.num}`
              : playing.catchup
                ? 'ARCHIVE'
                : 'FILM'}
          </span>
        )}
        <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium">
          {playing.episode ? `${playing.item.name} · ${label}` : label}
        </span>
      </button>
    </motion.div>
  )
}
