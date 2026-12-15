import { AnimatePresence, motion } from 'motion/react'
import {
  AlertTriangle,
  Copy,
  Info,
  Languages,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCw,
  Settings2,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX
} from 'lucide-react'
import clsx from 'clsx'
import { useCallback, useEffect, useRef, useState } from 'react'
import { copy } from '../lib/store'
import { Spinner } from './ui'

type Engine = 'hls' | 'mpegts' | 'native'
export interface Track {
  id: number
  name: string
}

/** Which engines to try for a URL, best first. */
function engines(url: string): Engine[] {
  if (/\.m3u8?(\?|$)|\/hls\/|m3u8/i.test(url)) return ['hls', 'mpegts', 'native']
  if (/\.(mp4|m4v|mkv|webm|mov|avi|mp3|aac)(\?|$)/i.test(url)) return ['native', 'mpegts']
  return ['mpegts', 'hls', 'native']
}

interface Handle {
  destroy: () => void
  levels?: () => Track[]
  level?: (i: number) => void
  audios?: () => Track[]
  audio?: (i: number) => void
}

/** hls.js and mpegts.js are big: load them after first paint instead of at startup. */
interface Libs {
  Hls: typeof import('hls.js').default
  mpegts: typeof import('mpegts.js').default
}
let libs: Libs | null = null
let loading: Promise<Libs> | null = null
const loadLibs = (): Promise<Libs> =>
  (loading ??= Promise.all([import('hls.js'), import('mpegts.js')]).then(
    ([h, m]) => (libs = { Hls: h.default, mpegts: m.default })
  ))
if (typeof requestIdleCallback === 'function') requestIdleCallback(() => void loadLibs())

/** Attach one engine to the video element (the engines must be loaded). `fail` is called once if it cannot play. */
function attach(
  v: HTMLVideoElement,
  url: string,
  engine: Engine,
  live: boolean,
  fail: (why: string) => void
): Handle {
  const { Hls, mpegts } = libs!
  if (engine === 'hls') {
    if (!Hls.isSupported()) {
      fail('HLS not supported')
      return { destroy: () => {} }
    }
    const h = new Hls({
      enableWorker: true,
      backBufferLength: 30,
      maxBufferLength: live ? 20 : 60,
      manifestLoadingMaxRetry: 2,
      levelLoadingMaxRetry: 3,
      fragLoadingMaxRetry: 4
    })
    let recovered = false
    h.on(Hls.Events.ERROR, (_e, d) => {
      if (!d.fatal) return
      if (d.type === Hls.ErrorTypes.MEDIA_ERROR && !recovered) {
        recovered = true
        h.recoverMediaError()
      } else fail(d.details || 'HLS error')
    })
    h.loadSource(url)
    h.attachMedia(v)
    h.on(Hls.Events.MANIFEST_PARSED, () => void v.play().catch(() => {}))
    return {
      destroy: () => h.destroy(),
      levels: () =>
        h.levels.map((l, id) => ({
          id,
          name: l.height
            ? `${l.height}p${l.bitrate ? ` · ${Math.round(l.bitrate / 1000)} kb/s` : ''}`
            : `${Math.round(l.bitrate / 1000)} kb/s`
        })),
      level: (i) => (h.currentLevel = i),
      audios: () =>
        h.audioTracks.map((a, id) => ({ id, name: a.name || a.lang || `Track ${id + 1}` })),
      audio: (i) => (h.audioTrack = i)
    }
  }
  if (engine === 'mpegts') {
    if (!mpegts.isSupported()) {
      fail('MPEG-TS not supported')
      return { destroy: () => {} }
    }
    const p = mpegts.createPlayer(
      { type: /\.flv(\?|$)/i.test(url) ? 'flv' : 'mpegts', isLive: live, url },
      {
        enableWorker: true,
        lazyLoad: !live,
        liveBufferLatencyChasing: live,
        liveBufferLatencyMaxLatency: 8,
        liveBufferLatencyMinRemain: 2,
        autoCleanupSourceBuffer: true
      }
    )
    p.on(mpegts.Events.ERROR, (type: string, detail: string) => fail(`${type}: ${detail}`))
    p.attachMediaElement(v)
    p.load()
    void Promise.resolve(p.play()).catch(() => {})
    return {
      destroy: () => {
        try {
          p.pause()
          p.unload()
          p.detachMediaElement()
          p.destroy()
        } catch {
          /* already gone */
        }
      }
    }
  }
  const onErr = (): void => fail(v.error?.message || 'The file could not be played')
  v.addEventListener('error', onErr, { once: true })
  v.src = url
  void v.play().catch(() => {})
  return {
    destroy: () => {
      v.removeEventListener('error', onErr)
      v.removeAttribute('src')
      v.load()
    }
  }
}

const fmtT = (s: number): string => {
  if (!isFinite(s)) return '--:--'
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = Math.floor(s % 60)
  return `${h ? `${h}:` : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(sec).padStart(2, '0')}`
}

export function VideoPlayer({
  url,
  title,
  sub,
  live,
  logo,
  onPrev,
  onNext,
  children,
  onProgress,
  onEnded,
  onOutcome,
  extra,
  compact
}: {
  url: string
  title: string
  sub?: string
  live: boolean
  logo?: string
  onPrev?: () => void
  onNext?: () => void
  /** overlay shown under the title (e.g. EPG) */
  children?: React.ReactNode
  /** called every few seconds with position and duration (films, episodes) */
  onProgress?: (pos: number, dur: number) => void
  /** called when a film or episode plays to the end */
  onEnded?: () => void
  /** called once per stream: did it start playing, and if not, why */
  onOutcome?: (ok: boolean, why: string) => void
  /** extra buttons in the control bar */
  extra?: React.ReactNode
  /** small floating player: minimal controls, no keyboard shortcuts */
  compact?: boolean
}): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const progress = useRef(onProgress)
  const ended = useRef(onEnded)
  const outcome = useRef(onOutcome)
  useEffect(() => {
    progress.current = onProgress
    ended.current = onEnded
    outcome.current = onOutcome
  })
  const [hover, setHover] = useState<number | null>(null)
  const video = useRef<HTMLVideoElement>(null)
  const handle = useRef<Handle | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [engine, setEngine] = useState<Engine | ''>('')
  const [state, setStateV] = useState<'loading' | 'playing' | 'paused' | 'error'>('loading')
  const [error, setError] = useState('')
  const [time, setTime] = useState({ cur: 0, dur: NaN, buf: 0, w: 0, h: 0, drop: 0 })
  const [vol, setVol] = useState(() => Number(localStorage.getItem('player.vol') ?? 1))
  const [muted, setMuted] = useState(false)
  const [full, setFull] = useState(false)
  const [idle, setIdle] = useState(false)
  const [stats, setStats] = useState(false)
  const [fit, setFit] = useState<'contain' | 'cover' | 'fill'>('contain')
  const [menu, setMenu] = useState<'' | 'quality' | 'audio'>('')
  const [levels, setLevels] = useState<Track[]>([])
  const [audios, setAudios] = useState<Track[]>([])
  const [osd, setOsd] = useState('')
  const osdT = useRef<ReturnType<typeof setTimeout>>(undefined)
  const flash = useCallback((t: string) => {
    setOsd(t)
    clearTimeout(osdT.current)
    osdT.current = setTimeout(() => setOsd(''), 900)
  }, [])

  // load the stream, falling back through engines; a stream that never starts counts as failed
  useEffect(() => {
    const v = video.current
    if (!v || !url) return
    const order = engines(url)
    let i = 0
    let dead = false
    let told = false
    let watchdog: ReturnType<typeof setTimeout>
    const start = (): void => {
      handle.current?.destroy()
      const eng = order[i]
      setEngine(eng)
      setStateV('loading')
      setError('')
      setLevels([])
      setAudios([])
      let failed = false
      const fail = (why: string): void => {
        if (failed || dead) return
        failed = true
        clearTimeout(watchdog)
        if (++i < order.length) start()
        else {
          handle.current?.destroy()
          handle.current = null
          setError(why)
          setStateV('error')
          if (!told) outcome.current?.(false, why)
          told = true
        }
      }
      handle.current = attach(v, url, eng, live, fail)
      clearTimeout(watchdog)
      watchdog = setTimeout(
        () => v.readyState < 2 && fail('The stream did not start within 20 seconds'),
        20000
      )
    }
    const onPlaying = (): void => {
      if (!told) outcome.current?.(true, '')
      told = true
      clearTimeout(watchdog)
      setStateV('playing')
      setLevels(handle.current?.levels?.() ?? [])
      setAudios(handle.current?.audios?.() ?? [])
    }
    v.addEventListener('playing', onPlaying)
    if (libs) start()
    else
      loadLibs().then(
        () => !dead && start(),
        () => !dead && (setError('The video player could not be loaded'), setStateV('error'))
      )
    return () => {
      dead = true
      clearTimeout(watchdog)
      v.removeEventListener('playing', onPlaying)
      handle.current?.destroy()
      handle.current = null
    }
  }, [url, live, attempt])

  // resume films and episodes where they were left
  useEffect(() => {
    const v = video.current
    if (!v || live) return
    const key = `pos:${url.replace(/[?#].*/, '')}`
    const saved = Number(localStorage.getItem(key) ?? 0)
    const onMeta = (): void => {
      if (saved > 30 && saved < v.duration - 60) {
        v.currentTime = saved
        flash(`Resumed at ${fmtT(saved)}`)
      }
    }
    const t = setInterval(() => {
      if (v.currentTime > 30) progress.current?.(v.currentTime, v.duration)
      if (v.currentTime > 30) {
        if (v.duration - v.currentTime < 60) localStorage.removeItem(key)
        else localStorage.setItem(key, String(Math.floor(v.currentTime)))
      }
    }, 5000)
    v.addEventListener('loadedmetadata', onMeta, { once: true })
    return () => {
      clearInterval(t)
      v.removeEventListener('loadedmetadata', onMeta)
    }
  }, [url, live, flash])

  // media element → UI
  useEffect(() => {
    const v = video.current!
    const tick = (): void => {
      const b = v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0
      setTime({
        cur: v.currentTime,
        dur: v.duration,
        buf: b,
        w: v.videoWidth,
        h: v.videoHeight,
        drop: v.getVideoPlaybackQuality?.().droppedVideoFrames ?? 0
      })
    }
    const pause = (): void => setStateV((s) => (s === 'error' ? s : 'paused'))
    const wait = (): void => setStateV((s) => (s === 'error' ? s : 'loading'))
    const play = (): void => setStateV('playing')
    const end = (): void => ended.current?.()
    v.addEventListener('ended', end)
    v.addEventListener('timeupdate', tick)
    v.addEventListener('progress', tick)
    v.addEventListener('pause', pause)
    v.addEventListener('waiting', wait)
    v.addEventListener('playing', play)
    return () => {
      v.removeEventListener('ended', end)
      v.removeEventListener('timeupdate', tick)
      v.removeEventListener('progress', tick)
      v.removeEventListener('pause', pause)
      v.removeEventListener('waiting', wait)
      v.removeEventListener('playing', play)
    }
  }, [])

  useEffect(() => {
    const v = video.current!
    v.volume = vol
    v.muted = muted
    localStorage.setItem('player.vol', String(vol))
  }, [vol, muted])

  useEffect(() => {
    const f = (): void => setFull(document.fullscreenElement === box.current)
    document.addEventListener('fullscreenchange', f)
    return () => document.removeEventListener('fullscreenchange', f)
  }, [])

  // hide controls when the mouse rests
  const idleT = useRef<ReturnType<typeof setTimeout>>(undefined)
  const wake = useCallback(() => {
    setIdle(false)
    clearTimeout(idleT.current)
    idleT.current = setTimeout(() => setIdle(true), 2800)
  }, [])
  // controls show on a new stream, then fade if the mouse rests (the player is remounted per URL)
  useEffect(() => {
    idleT.current = setTimeout(() => setIdle(true), 2800)
    return () => clearTimeout(idleT.current)
  }, [url])

  const toggle = useCallback(() => {
    const v = video.current!
    if (v.paused) void v.play().catch(() => {})
    else v.pause()
  }, [])
  const fullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void box.current?.requestFullscreen()
  }, [])
  const pip = async (): Promise<void> => {
    const v = video.current!
    if (document.pictureInPictureElement) await document.exitPictureInPicture()
    else await v.requestPictureInPicture().catch(() => flash('Picture-in-picture is not available'))
  }

  // keyboard
  useEffect(() => {
    if (compact) return
    const k = (e: KeyboardEvent): void => {
      const tag = (e.target as HTMLElement).tagName
      if (/INPUT|TEXTAREA|SELECT/.test(tag) || e.ctrlKey || e.metaKey || e.altKey) return
      const v = video.current!
      let used = true
      switch (e.key) {
        case ' ':
        case 'k':
          toggle()
          break
        case 'f':
          fullscreen()
          break
        case 'm':
          setMuted((m) => !m)
          flash(muted ? 'Sound on' : 'Muted')
          break
        case 'ArrowUp':
          setVol((x) => {
            const n = Math.min(1, x + 0.05)
            flash(`Volume ${Math.round(n * 100)}%`)
            return n
          })
          setMuted(false)
          break
        case 'ArrowDown':
          setVol((x) => {
            const n = Math.max(0, x - 0.05)
            flash(`Volume ${Math.round(n * 100)}%`)
            return n
          })
          break
        case 'ArrowRight':
          if (live || !isFinite(v.duration)) used = false
          else {
            v.currentTime = Math.min(v.duration, v.currentTime + 10)
            flash('+10s')
          }
          break
        case 'ArrowLeft':
          if (live || !isFinite(v.duration)) used = false
          else {
            v.currentTime = Math.max(0, v.currentTime - 10)
            flash('−10s')
          }
          break
        case 'PageDown':
        case 'n':
        case ']':
          if (onNext) onNext()
          else used = false
          break
        case 'PageUp':
        case '[':
          if (onPrev) onPrev()
          else used = false
          break
        case 'i':
          setStats((s) => !s)
          break
        case 'a':
          setFit((f) => {
            const n = f === 'contain' ? 'cover' : f === 'cover' ? 'fill' : 'contain'
            flash({ contain: 'Fit', cover: 'Fill (crop)', fill: 'Stretch' }[n])
            return n
          })
          break
        case 'r':
          setAttempt((n) => n + 1)
          break
        default:
          used = false
      }
      if (used) {
        e.preventDefault()
        wake()
      }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [toggle, fullscreen, flash, muted, live, onNext, onPrev, wake, compact])

  const canSeek = !live && isFinite(time.dur) && time.dur > 0
  const VolIcon = muted || vol === 0 ? VolumeX : vol < 0.5 ? Volume1 : Volume2
  const show = !idle || state !== 'playing' || !!menu

  if (compact)
    return (
      <div ref={box} className="group/player relative h-full w-full overflow-hidden bg-black">
        <video
          ref={video}
          playsInline
          className="h-full w-full"
          style={{ objectFit: fit }}
          onClick={toggle}
        />
        {state === 'loading' && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <Spinner className="h-6 w-6" />
          </div>
        )}
        {state === 'error' && (
          <div className="absolute inset-0 grid place-items-center bg-black/70 p-3 text-center text-[12px] text-white/80">
            <div>
              <AlertTriangle className="mx-auto mb-1.5 text-warn" size={20} />
              Not playing
              <button
                onClick={() => setAttempt((n) => n + 1)}
                className="mt-2 block w-full rounded-lg bg-white/15 px-2 py-1 font-medium hover:bg-white/25"
              >
                Try again
              </button>
            </div>
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 bg-black/25 opacity-0 transition-opacity group-hover/player:opacity-100" />
        <div className="absolute bottom-2 left-2 flex items-center gap-1 opacity-0 transition-opacity group-hover/player:opacity-100">
          <Ctl title="Play / pause" onClick={toggle}>
            {state === 'playing' || state === 'loading' ? (
              <Pause size={16} fill="currentColor" />
            ) : (
              <Play size={16} fill="currentColor" />
            )}
          </Ctl>
          <Ctl title="Mute" onClick={() => setMuted(!muted)}>
            <VolIcon size={16} />
          </Ctl>
        </div>
        {children}
      </div>
    )

  return (
    <div
      ref={box}
      onMouseMove={wake}
      onWheel={(e) => {
        setVol((x) => Math.max(0, Math.min(1, x - Math.sign(e.deltaY) * 0.05)))
        setMuted(false)
        wake()
      }}
      className={clsx(
        'group/player relative h-full w-full overflow-hidden bg-black',
        !show && 'cursor-none'
      )}
    >
      <video
        ref={video}
        playsInline
        className="h-full w-full"
        style={{ objectFit: fit }}
        onClick={toggle}
        onDoubleClick={fullscreen}
      />

      {/* loading / error */}
      <AnimatePresence>
        {state === 'loading' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-0 grid place-items-center"
          >
            <div className="flex flex-col items-center gap-3">
              {logo && (
                <img
                  src={logo}
                  alt=""
                  className="h-16 w-16 rounded-xl object-contain opacity-80"
                  onError={(e) => (e.currentTarget.style.display = 'none')}
                />
              )}
              <Spinner className="h-8 w-8" />
              <div className="text-[12px] text-white/60">
                Connecting
                {engine ? ` · ${engine === 'mpegts' ? 'MPEG-TS' : engine.toUpperCase()}` : ''}…
              </div>
            </div>
          </motion.div>
        )}
        {state === 'error' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 grid place-items-center bg-black/70 p-6"
          >
            <div className="max-w-md text-center text-white">
              <AlertTriangle className="mx-auto mb-3 text-warn" size={36} />
              <div className="text-[16px] font-semibold">This stream will not play</div>
              <div className="mt-1 break-words text-[12.5px] text-white/60">{error}</div>
              <div className="mt-2 text-[12px] text-white/45">
                It may be offline, need a different format, or be limited to one connection at a
                time.
              </div>
              <div className="mt-4 flex justify-center gap-2">
                <button
                  onClick={() => setAttempt((n) => n + 1)}
                  className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2 text-[13px] font-medium hover:bg-white/25"
                >
                  <RotateCw size={14} /> Try again
                </button>
                <button
                  onClick={() => copy(url, 'Stream link copied')}
                  className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-[13px] font-medium hover:bg-white/20"
                >
                  <Copy size={14} /> Copy URL
                </button>
                {onNext && (
                  <button
                    onClick={onNext}
                    className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-[13px] font-medium hover:bg-white/20"
                  >
                    Next <SkipForward size={14} />
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* on-screen message */}
      <AnimatePresence>
        {osd && (
          <motion.div
            key={osd}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-black/65 px-5 py-3 text-[15px] font-semibold text-white"
          >
            {osd}
          </motion.div>
        )}
      </AnimatePresence>

      {/* stats */}
      {stats && (
        <div className="mono pointer-events-none absolute right-4 top-20 rounded-xl bg-black/70 px-4 py-3 text-[11.5px] leading-relaxed text-white/85">
          <div>Engine: {engine}</div>
          <div>
            Video: {time.w}×{time.h}
          </div>
          <div>Buffer: {Math.max(0, time.buf - time.cur).toFixed(1)}s</div>
          <div>Dropped: {time.drop} frames</div>
          <div className="max-w-[340px] truncate">URL: {url}</div>
        </div>
      )}

      {/* top bar */}
      <motion.div
        animate={{ opacity: show ? 1 : 0, y: show ? 0 : -10 }}
        className="pointer-events-none absolute inset-x-0 top-0 bg-black/60 px-5 pb-4 pt-4 text-white"
      >
        <div className="flex items-center gap-3">
          {logo && (
            <img
              src={logo}
              alt=""
              className="h-9 w-9 rounded-lg bg-white/10 object-contain p-0.5"
              onError={(e) => (e.currentTarget.style.display = 'none')}
            />
          )}
          <div className="min-w-0">
            <div className="display truncate text-[17px] font-semibold drop-shadow">{title}</div>
            {sub && <div className="truncate text-[12px] text-white/65">{sub}</div>}
          </div>
          {live && (
            <span className="ml-1 inline-flex items-center gap-1.5 rounded-md bg-live px-2 py-0.5 text-[10.5px] font-bold tracking-wider">
              <span className="live-dot" /> LIVE
            </span>
          )}
        </div>
        {children && state !== 'error' && (
          <div className="pointer-events-auto mt-3 max-w-xl">{children}</div>
        )}
      </motion.div>

      {/* bottom controls */}
      <motion.div
        animate={{ opacity: show ? 1 : 0, y: show ? 0 : 12 }}
        transition={{ duration: 0.2 }}
        className={clsx(
          'absolute inset-x-0 bottom-0 bg-black/60 px-4 pb-3 pt-4 text-white',
          !show && 'pointer-events-none'
        )}
      >
        {canSeek && (
          <div
            className="group/seek relative mb-2 h-4 cursor-pointer"
            onMouseMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              setHover(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)))
            }}
            onMouseLeave={() => setHover(null)}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              video.current!.currentTime = ((e.clientX - r.left) / r.width) * time.dur
            }}
          >
            {hover !== null && (
              <div
                className="tnum pointer-events-none absolute bottom-5 -translate-x-1/2 rounded-md bg-black/85 px-2 py-1 text-[11.5px] font-semibold text-white"
                style={{ left: `${hover * 100}%` }}
              >
                {fmtT(hover * time.dur)}
              </div>
            )}
            <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/20 transition-all group-hover/seek:h-1.5">
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-white/30"
                style={{ width: `${(100 * time.buf) / time.dur}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-[var(--accent)]"
                style={{ width: `${(100 * time.cur) / time.dur}%` }}
              />
            </div>
            <div
              className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 scale-0 rounded-full bg-white shadow transition-transform group-hover/seek:scale-100"
              style={{ left: `${(100 * time.cur) / time.dur}%` }}
            />
          </div>
        )}
        <div className="flex items-center gap-1">
          {onPrev && (
            <Ctl title="Previous ( [ )" onClick={onPrev}>
              <SkipBack size={18} />
            </Ctl>
          )}
          <Ctl title="Play / pause (Space)" onClick={toggle} big>
            {state === 'playing' || state === 'loading' ? (
              <Pause size={22} fill="currentColor" />
            ) : (
              <Play size={22} fill="currentColor" />
            )}
          </Ctl>
          {onNext && (
            <Ctl title="Next ( ] )" onClick={onNext}>
              <SkipForward size={18} />
            </Ctl>
          )}
          <div className="group/vol flex items-center">
            <Ctl title="Mute (M)" onClick={() => setMuted(!muted)}>
              <VolIcon size={19} />
            </Ctl>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={muted ? 0 : vol}
              onChange={(e) => {
                setVol(+e.target.value)
                setMuted(false)
              }}
              className="w-0 accent-white opacity-0 transition-all duration-200 group-hover/vol:w-24 group-hover/vol:opacity-100"
            />
          </div>
          <span className="tnum ml-2 text-[12.5px] text-white/75">
            {canSeek ? `${fmtT(time.cur)} / ${fmtT(time.dur)}` : live ? '' : fmtT(time.cur)}
          </span>
          <div className="flex-1" />
          {levels.length > 1 && (
            <Menu
              open={menu === 'quality'}
              onOpen={() => setMenu(menu === 'quality' ? '' : 'quality')}
              icon={<Settings2 size={18} />}
              title="Quality"
              items={[{ id: -1, name: 'Auto' }, ...levels]}
              pick={(i) => {
                handle.current?.level?.(i)
                setMenu('')
                flash(i < 0 ? 'Auto quality' : levels[i].name)
              }}
            />
          )}
          {audios.length > 1 && (
            <Menu
              open={menu === 'audio'}
              onOpen={() => setMenu(menu === 'audio' ? '' : 'audio')}
              icon={<Languages size={18} />}
              title="Audio"
              items={audios}
              pick={(i) => {
                handle.current?.audio?.(i)
                setMenu('')
                flash(audios[i].name)
              }}
            />
          )}
          <Ctl
            title="Aspect (A)"
            onClick={() =>
              setFit(fit === 'contain' ? 'cover' : fit === 'cover' ? 'fill' : 'contain')
            }
          >
            <span className="text-[11px] font-bold">
              {fit === 'contain' ? 'FIT' : fit === 'cover' ? 'FILL' : '16:9'}
            </span>
          </Ctl>
          {extra}
          <Ctl title="Stream info (I)" onClick={() => setStats(!stats)}>
            <Info size={18} />
          </Ctl>
          <Ctl title="Reload (R)" onClick={() => setAttempt((n) => n + 1)}>
            <RotateCw size={17} />
          </Ctl>
          <Ctl title="Picture in picture" onClick={pip}>
            <PictureInPicture2 size={18} />
          </Ctl>
          <Ctl title="Full screen (F)" onClick={fullscreen}>
            {full ? <Minimize size={18} /> : <Maximize size={18} />}
          </Ctl>
        </div>
      </motion.div>
    </div>
  )
}

function Ctl({
  children,
  title,
  onClick,
  big
}: {
  children: React.ReactNode
  title: string
  onClick: () => void
  big?: boolean
}): React.JSX.Element {
  return (
    <motion.button
      whileTap={{ scale: 0.88 }}
      title={title}
      onClick={onClick}
      className={clsx(
        'grid place-items-center rounded-xl text-white/90 transition-colors hover:bg-white/15 hover:text-white',
        big ? 'h-11 w-11' : 'h-9 w-9'
      )}
    >
      {children}
    </motion.button>
  )
}

function Menu({
  open,
  onOpen,
  icon,
  title,
  items,
  pick
}: {
  open: boolean
  onOpen: () => void
  icon: React.ReactNode
  title: string
  items: Track[]
  pick: (i: number) => void
}): React.JSX.Element {
  return (
    <div className="relative">
      <Ctl title={title} onClick={onOpen}>
        {icon}
      </Ctl>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="absolute bottom-11 right-0 min-w-[190px] rounded-xl bg-[#111]/95 p-1 text-[12.5px] shadow-2xl ring-1 ring-white/10"
          >
            <div className="px-3 py-1.5 text-[11.5px] font-semibold text-white/45">{title}</div>
            {items.map((t) => (
              <button
                key={t.id}
                onClick={() => pick(t.id)}
                className="block w-full rounded-lg px-3 py-1.5 text-left hover:bg-white/15"
              >
                {t.name}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
