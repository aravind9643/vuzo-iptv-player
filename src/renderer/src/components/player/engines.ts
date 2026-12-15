/** Playing a stream URL in a <video> element with hls.js, mpegts.js or the browser itself. */
export type Engine = 'hls' | 'mpegts' | 'native'
export interface Track {
  id: number
  name: string
}

/** Which engines to try for a URL, best first. */
export function engines(url: string): Engine[] {
  if (/\.m3u8?(\?|$)|\/hls\/|m3u8/i.test(url)) return ['hls', 'mpegts', 'native']
  if (/\.(mp4|m4v|mkv|webm|mov|avi|mp3|aac)(\?|$)/i.test(url)) return ['native', 'mpegts']
  return ['mpegts', 'hls', 'native']
}

export interface Handle {
  destroy: () => void
  levels?: () => Track[]
  level?: (i: number) => void
  audios?: () => Track[]
  audio?: (i: number) => void
  /** subtitle tracks in the stream itself */
  subs?: () => Track[]
  /** show one (-1: none) */
  sub?: (i: number) => void
  /** the one showing now (-1: none); a stream can switch its default on by itself */
  subNow?: () => number
}

/** Tracks a subtitle file was loaded into: the player lists those itself. */
export const FILE_SUBS = 'vuzo-file'

/** Subtitle tracks the browser found in a file it plays itself. */
const nativeSubs = (v: HTMLVideoElement): TextTrack[] =>
  [...v.textTracks].filter(
    (t) => (t.kind === 'subtitles' || t.kind === 'captions') && t.label !== FILE_SUBS
  )

/** hls.js and mpegts.js are big: load them after first paint instead of at startup. */
interface Libs {
  Hls: typeof import('hls.js').default
  mpegts: typeof import('mpegts.js').default
}
let libs: Libs | null = null
/** whether hls.js and mpegts.js are loaded yet */
export const libsReady = (): boolean => libs !== null
let loading: Promise<Libs> | null = null
export const loadLibs = (): Promise<Libs> =>
  (loading ??= Promise.all([import('hls.js'), import('mpegts.js')]).then(
    ([h, m]) => (libs = { Hls: h.default, mpegts: m.default })
  ))
if (typeof requestIdleCallback === 'function') requestIdleCallback(() => void loadLibs())

/** Attach one engine to the video element (the engines must be loaded). `fail` is called once if it cannot play. */
export function attach(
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
    // closed captions inside the video (CEA-608) arrive as tracks of their own: they are listed after
    // the subtitles (ids from 100), and once the viewer has chosen, only the choice shows
    let chosen: number | null = null
    const caps = (): TextTrack[] => [...v.textTracks].filter((t) => t.kind === 'captions')
    const apply = (): void => {
      if (chosen === null) return
      caps().forEach((t, n) => (t.mode = chosen === 100 + n ? 'showing' : 'disabled'))
    }
    v.textTracks.addEventListener('addtrack', apply)
    h.loadSource(url)
    h.attachMedia(v)
    h.on(Hls.Events.MANIFEST_PARSED, () => void v.play().catch(() => {}))
    return {
      destroy: () => {
        v.textTracks.removeEventListener('addtrack', apply)
        h.destroy()
      },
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
      audio: (i) => (h.audioTrack = i),
      subs: () => [
        ...h.subtitleTracks.map((s, id) => ({
          id,
          name: s.name || s.lang || `Subtitles ${id + 1}`
        })),
        ...caps().map((t, n) => ({
          id: 100 + n,
          name: `${t.label || t.language || 'Closed'} captions`
        }))
      ],
      sub: (i) => {
        chosen = i
        h.subtitleTrack = i >= 0 && i < 100 ? i : -1
        h.subtitleDisplay = i >= 0 && i < 100
        apply()
      },
      subNow: () => {
        if (h.subtitleDisplay && h.subtitleTrack >= 0) return h.subtitleTrack
        const n = caps().findIndex((t) => t.mode === 'showing')
        return n >= 0 ? 100 + n : -1
      }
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
    subs: () =>
      nativeSubs(v).map((t, id) => ({ id, name: t.label || t.language || `Subtitles ${id + 1}` })),
    sub: (i) => nativeSubs(v).forEach((t, n) => (t.mode = n === i ? 'showing' : 'disabled')),
    subNow: () => nativeSubs(v).findIndex((t) => t.mode === 'showing'),
    destroy: () => {
      v.removeEventListener('error', onErr)
      v.removeAttribute('src')
      v.load()
    }
  }
}

export const fmtT = (s: number): string => {
  if (!isFinite(s)) return '--:--'
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = Math.floor(s % 60)
  return `${h ? `${h}:` : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(sec).padStart(2, '0')}`
}
