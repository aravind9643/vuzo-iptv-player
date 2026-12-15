import type {
  LoadProgress,
  PEpg,
  PEpisode,
  PItem,
  PLibrary,
  PSection,
  PSeries
} from '../../../shared/types'
import { ask } from './confirm'
import { createStore, getState, setState, toast } from './store'
import { locked, settings } from './settings'
import { readSecret, SECRET_KEYS, writeSecret } from './vault'
import { uniqueName } from '../../../shared/playlistName'

export interface Playing {
  item: PItem
  /** the URL actually played (fresh Stalker link, episode file…) */
  url: string
  section: PSection
  episode?: PEpisode
  /** a past programme replayed from the archive */
  catchup?: PEpg
}
export interface Progress {
  id: string
  section: PSection
  episode?: PEpisode
  pos: number
  dur: number
  at: number
}
/** A saved playlist: what to load, and what to call it. */
export interface Saved {
  source: string
  title: string
  kind: PLibrary['kind']
  /** items in the last load */
  count?: number
  added?: number
  opened?: number
  /** when it was last loaded from the server */
  fetched?: number
  /** the library's key, once loaded: its own guide and favourites are kept under it */
  key?: string
}

export interface Opening {
  source: string
  title?: string
  at: number
  error?: string
  /** steps and percentage reported while it loads */
  progress?: Omit<LoadProgress, 'source'>
  /** the progress popup: shown for a new playlist or a manual reload until it is hidden */
  popup: boolean
  /** a saved playlist loaded again from the server */
  reload?: boolean
}

// saved playlists hold logins, so they go through the vault (encrypted)
const load = <T>(k: string, d: T): T => {
  try {
    return JSON.parse(
      (SECRET_KEYS.includes(k) ? readSecret(k) : localStorage.getItem(k)) ?? ''
    ) as T
  } catch {
    return d
  }
}
const save = (k: string, v: unknown): void =>
  SECRET_KEYS.includes(k)
    ? writeSecret(k, JSON.stringify(v))
    : localStorage.setItem(k, JSON.stringify(v))

export const player = createStore({
  source: '',
  lib: null as PLibrary | null,
  loading: false,
  error: '',
  section: 'live' as PSection,
  /** '' = all, '\u0001fav' = favourites, '\u0001recent' = recently watched, else a category */
  group: '',
  q: '',
  playing: null as Playing | null,
  series: null as null | { item: PItem; data: PSeries | null },
  fmt: (localStorage.getItem('player.fmt') as 'ts' | 'm3u8') || 'ts',
  sources: load<Saved[]>('player.sources', []),
  favs: [] as string[],
  recent: [] as string[],
  /** films and episodes part-watched, newest first */
  progress: [] as Progress[],
  /** browse the list, or the programme guide */
  mode: 'browse' as 'browse' | 'guide',
  /** movies and series as posters or a list */
  layout: (localStorage.getItem('player.layout') as 'grid' | 'list') || 'grid',
  palette: false,
  /** the Add / Edit playlist dialog, optionally opened on one kind */
  adding: null as null | {
    edit?: Saved
    kind?: Saved['kind']
    mode?: 'url' | 'file' | 'text'
    /** a link to start from, e.g. typed on the welcome page */
    link?: string
    /** open the edit form on this field */
    focus?: 'guide'
    /** a playlist file to add (dropped on the window or opened from the system) */
    path?: string
  },
  /** the keyboard shortcuts sheet */
  help: false,
  /** a playlist being opened (or that failed to open): a popup while it loads, a card until saved */
  opening: null as null | Opening,
  /** the film or series whose details are open */
  details: null as null | { item: PItem; section: PSection; season?: string },
  externals: [] as ('vlc' | 'mpv')[]
})
void window.api.player.externals().then((externals) => player.set({ externals }))
window.api.player.onLoad(({ source, steps, pct }) => {
  const o = player.get().opening
  if (o?.source === source && !o.error) player.set({ opening: { ...o, progress: { steps, pct } } })
})
export const usePlayer = player.use
export const FAV = '\u0001fav'
export const RECENT = '\u0001recent'

const favKey = (lib: PLibrary): string => `player.fav.${lib.key}`
const recentKey = (lib: PLibrary): string => `player.recent.${lib.key}`
const progKey = (lib: PLibrary): string => `player.progress.${lib.key}`

/**
 * Open a source (M3U link or text, Xtream line, Stalker "portal MAC") in the player.
 * A playlist opened before comes from the copy on disk; fresh loads it again from the server.
 */
export async function openSource(
  source: string,
  autoplay?: boolean,
  title?: string,
  fresh = false
): Promise<void> {
  source = source.trim()
  if (!source) return
  if (
    ![
      'dashboard',
      'live',
      'movies',
      'series',
      'guide',
      'favorites',
      'recent',
      'search',
      'playlists'
    ].includes(getState().view)
  )
    setState({ view: 'dashboard' })
  const known = player.get().sources.find((s) => s.source === source)
  const opening: Opening = {
    source,
    title: title || known?.title,
    at: Date.now(),
    popup: !known || fresh,
    reload: !!known && fresh
  }
  player.set({
    opening,
    source,
    loading: true,
    error: '',
    lib: null,
    playing: null,
    series: null,
    details: null,
    group: '',
    q: '',
    mode: 'browse'
  })
  const lib = await window.api.player.load(source, player.get().fmt, fresh)
  if (player.get().source !== source) return // another playlist was opened meanwhile
  if (lib.error) {
    player.set({
      loading: false,
      error: lib.error,
      opening: { ...(player.get().opening ?? opening), error: lib.error }
    })
    return
  }
  const own = settings.get().epgOverride[lib.key]
  if (own) lib.epgUrl = own
  const section =
    (['live', 'movies', 'series'] as PSection[]).find((k) => lib.sections[k]) ?? 'live'
  const old = player.get().sources.find((s) => s.source === source)
  const count = Object.values(lib.sections).reduce((n, x) => n + (x?.items.length ?? 0), 0)
  const entry: Saved = {
    source,
    title:
      title ||
      old?.title ||
      uniqueName(
        lib.title,
        player.get().sources.map((s) => s.title)
      ),
    kind: lib.kind,
    count,
    added: old?.added ?? Date.now(),
    opened: Date.now(),
    fetched: lib.fetched ?? old?.fetched,
    key: lib.key
  }
  const sources = [entry, ...player.get().sources.filter((s) => s.source !== source)].slice(0, 50)
  save('player.sources', sources)
  if (!old) toast(`Added “${entry.title}” · ${count.toLocaleString()} items`, 'ok')
  else if (fresh) toast(`Reloaded “${entry.title}” · ${count.toLocaleString()} items`, 'ok')
  player.set({
    loading: false,
    opening: null,
    lib,
    section,
    sources,
    favs: load(favKey(lib), []),
    recent: load(recentKey(lib), []),
    progress: load(progKey(lib), [])
  })
  if (autoplay) {
    const first = lib.sections[section]?.items[0]
    if (first) void play(first, section)
  }
}

/** Stop opening a playlist: whatever it returns later is ignored. */
export function cancelOpening(): void {
  player.set({ source: '', loading: false, opening: null, error: '' })
}

/** Forget a playlist that failed to open (it was never saved). */
export function dismissOpening(): void {
  player.set({ opening: null, error: '' })
}

export function forgetSource(source: string): void {
  void window.api.player.forget(source)
  const sources = player.get().sources.filter((s) => s.source !== source)
  save('player.sources', sources)
  player.set({
    sources,
    ...(player.get().source === source ? { lib: null, source: '', playing: null } : {})
  })
}

/** A saved playlist given a new address or login: the old copy is dropped and the new one loaded. */
export function replaceSource(old: string, next: string, title: string): void {
  void window.api.player.forget(old)
  const sources = player
    .get()
    .sources.map((s) =>
      s.source === old ? { ...s, source: next, title, fetched: undefined, count: undefined } : s
    )
  save('player.sources', sources)
  player.set({ sources })
  if (player.get().source === old) void openSource(next, false, title, true)
  else toast(`Saved “${title}”. It loads from the new address next time you open it`, 'ok')
}

/** Ask, then remove a saved playlist. Resolves true when it was removed. */
export async function removeSource(s: Saved): Promise<boolean> {
  const ok = await ask({
    title: `Remove “${s.title}”?`,
    body: `It is taken off this computer${
      s.count ? ` with its ${s.count.toLocaleString()} items` : ''
    }. The playlist on your provider’s server is not touched, so you can add it again later.`,
    confirm: 'Remove playlist',
    danger: true
  })
  if (ok) {
    forgetSource(s.source)
    toast(`Removed “${s.title}”`, 'ok')
  }
  return ok
}

export function renameSource(source: string, title: string): void {
  const sources = player.get().sources.map((s) => (s.source === source ? { ...s, title } : s))
  save('player.sources', sources)
  player.set({ sources })
}

export function setFmt(fmt: 'ts' | 'm3u8'): void {
  localStorage.setItem('player.fmt', fmt)
  player.set({ fmt })
  const { source, lib } = player.get()
  if (lib?.kind === 'xtream') void openSource(source)
}

export function toggleFav(item: PItem): void {
  const { lib, favs } = player.get()
  if (!lib) return
  const next = favs.includes(item.id) ? favs.filter((f) => f !== item.id) : [item.id, ...favs]
  save(favKey(lib), next)
  player.set({ favs: next })
}

function remember(item: PItem): void {
  const { lib, recent } = player.get()
  if (!lib) return
  const next = [item.id, ...recent.filter((r) => r !== item.id)].slice(0, 40)
  save(recentKey(lib), next)
  player.set({ recent: next })
}

/** Play an item: series open their episode list, Stalker channels get a fresh link first. */
export async function play(item: PItem, section: PSection, episode?: PEpisode): Promise<void> {
  const { source, lib } = player.get()
  if (!lib) return
  if (section === 'series' && !item.url && !episode) return openSeries(item)
  let url = episode?.url ?? item.url
  if (item.cmd) {
    player.set({ playing: { item, url: '', section } })
    const r = await window.api.player.link(source, item.cmd)
    if (!r.url) {
      toast(r.error ?? 'No link for this channel', 'bad')
      return
    }
    url = r.url
  }
  const ext = settings.get().defaultPlayer
  if (ext !== 'builtin') {
    remember(item)
    const r = await window.api.player.external(ext, url, episode?.title || item.name)
    if (!r.error) {
      if (item.cmd) player.set({ playing: null })
      toast(`Playing in ${ext.toUpperCase()}`, 'ok')
      return
    }
    toast(`${r.error}. Playing here instead`, 'bad')
  }
  player.set({ playing: { item, url, section, episode } })
  remember(item)
}

/* Seasons and episodes fetched from the server, kept for the session (a failed fetch isn't kept). */
const seriesCache = new Map<string, Promise<PSeries>>()
/** A series' seasons and episodes: M3U shows have them already, Xtream ones are fetched once. */
export function seriesInfo(item: PItem): Promise<PSeries> {
  const { lib, source } = player.get()
  // an M3U show was grouped when the playlist loaded: its episodes are already here
  const own = lib?.shows?.[item.id]
  if (own) return Promise.resolve(own)
  const k = `${source}\n${item.ref ?? ''}`
  let p = seriesCache.get(k)
  if (!p) {
    p = window.api.player
      .series(source, item.ref ?? '')
      .catch((e): PSeries => ({ error: String(e), seasons: [], episodes: [] }))
    void p.then((d) => d.error && seriesCache.delete(k))
    seriesCache.set(k, p)
    if (seriesCache.size > 300) seriesCache.delete(seriesCache.keys().next().value!)
  }
  return p
}

export async function openSeries(item: PItem): Promise<void> {
  const own = player.get().lib?.shows?.[item.id]
  if (own) return player.set({ series: { item, data: own } })
  player.set({ series: { item, data: null } })
  const data = await seriesInfo(item)
  if (player.get().series?.item.id === item.id) player.set({ series: { item, data } })
}

/* Lower-case names, worked out once per item rather than on every keystroke. */
const lower = new WeakMap<PItem, string>()
export function lname(i: PItem): string {
  let v = lower.get(i)
  if (v === undefined) lower.set(i, (v = i.name.toLowerCase()))
  return v
}

/** An extra filter on live channels (offline ones hidden), set by the channel checks. */
let liveFilter: ((i: PItem) => boolean) | null = null
export const setLiveFilter = (f: typeof liveFilter): void => void (liveFilter = f)

/** Items of the current section after the group and search filters. */
export function visible(
  lib: PLibrary | null,
  section: PSection,
  group: string,
  q: string,
  favs: string[],
  recent: string[]
): PItem[] {
  const items = lib?.sections[section]?.items ?? []
  let out: PItem[]
  if (group === FAV) {
    const m = new Map(items.map((i) => [i.id, i]))
    out = favs.map((f) => m.get(f)).filter(Boolean) as PItem[]
  } else if (group === RECENT) {
    const m = new Map(items.map((i) => [i.id, i]))
    out = recent.map((f) => m.get(f)).filter(Boolean) as PItem[]
  } else out = group ? items.filter((i) => i.group === group) : items
  if (settings.get().pinHash && !settings.get().unlocked) out = out.filter((i) => !locked(i.group))
  if (section === 'live' && liveFilter) out = out.filter(liveFilter)
  const t = q.trim().toLowerCase()
  if (!t) return out
  const groupHit = new Map<string, boolean>()
  const inGroup = (g: string): boolean => {
    let v = groupHit.get(g)
    if (v === undefined) groupHit.set(g, (v = g.toLowerCase().includes(t)))
    return v
  }
  return out.filter((i) => lname(i).includes(t) || (!group && inGroup(i.group)))
}

/** The episode before or after the one playing, in season order. */
export function siblingEpisode(d: 1 | -1): PEpisode | undefined {
  const { playing, series } = player.get()
  if (!playing?.episode || series?.item.id !== playing.item.id || !series.data) return undefined
  const eps = [...series.data.episodes].sort(
    (a, b) => Number(a.season) - Number(b.season) || a.num - b.num
  )
  const i = eps.findIndex((e) => e.id === playing.episode!.id)
  return i < 0 ? undefined : eps[i + d]
}

/** Next / previous channel in the list on screen, or episode of the series. */
export function step(d: 1 | -1): void {
  const s = player.get()
  if (!s.playing) return
  if (s.playing.episode) {
    const e = siblingEpisode(d)
    if (e) void play(s.playing.item, 'series', e)
    return
  }
  const list = visible(s.lib, s.playing.section, s.group, s.q, s.favs, s.recent)
  const i = list.findIndex((x) => x.id === s.playing!.item.id)
  const next = list[(i + d + list.length) % list.length]
  if (next && next.id !== s.playing.item.id) void play(next, s.playing.section)
}

/** Reopen the last source on start, like a TV that remembers its input. */
const last = player.get().sources[0]
if (last && settings.get().resumeLast) void openSource(last.source)

/** Jump to a channel by its number. */
export function zap(n: number): void {
  const s = player.get()
  const live = s.lib?.sections.live?.items ?? []
  const it = live.find((x) => x.num === n) ?? live[n - 1]
  if (it && !locked(it.group)) void play(it, 'live')
}

/** Remember how far a film or episode got, for "Continue watching". */
export function saveProgress(pos: number, dur: number): void {
  const { lib, playing, progress } = player.get()
  if (!lib || !playing || playing.section === 'live' || !isFinite(dur) || dur < 120) return
  const id = playing.episode ? `${playing.item.id}:${playing.episode.id}` : playing.item.id
  const rest = progress.filter(
    (p) => p.id !== id && !(playing.episode && p.id.startsWith(`${playing.item.id}:`))
  )
  // finished: drop it
  const next =
    dur - pos < 90
      ? rest
      : [
          { id, section: playing.section, episode: playing.episode, pos, dur, at: Date.now() },
          ...rest
        ].slice(0, 30)
  save(progKey(lib), next)
  player.set({ progress: next })
}

export function resume(p: Progress): void {
  const { lib } = player.get()
  const item = lib?.sections[p.section]?.items.find((i) => i.id === p.id.split(':')[0])
  if (item) void play(item, p.section, p.episode)
}

/** Replay a past programme from the server's archive (Xtream catch-up). */
export function playCatchup(item: PItem, prog: PEpg): void {
  const { lib } = player.get()
  if (!lib?.timeshift || !item.ref) return
  const d = new Date(prog.start)
  const z = (n: number): string => String(n).padStart(2, '0')
  const start = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}:${z(d.getHours())}-${z(d.getMinutes())}`
  const mins = Math.max(1, Math.round((prog.end - prog.start) / 60000))
  player.set({
    playing: {
      item,
      url: `${lib.timeshift}/${mins}/${start}/${item.ref}.ts`,
      section: 'live',
      catchup: prog
    }
  })
}

export function setLayout(layout: 'grid' | 'list'): void {
  localStorage.setItem('player.layout', layout)
  player.set({ layout })
}

/** Everything in the library whose name matches, for the command palette. */
export function searchAll(q: string, limit = 40): { item: PItem; section: PSection }[] {
  const lib = player.get().lib
  const t = q.trim().toLowerCase()
  if (!lib || !t) return []
  const out: { item: PItem; section: PSection }[] = []
  for (const section of ['live', 'movies', 'series'] as PSection[])
    for (const item of lib.sections[section]?.items ?? []) {
      if (lname(item).includes(t) && !locked(item.group)) out.push({ item, section })
      if (out.length >= limit * 3) break
    }
  // names that start with the query first
  return out
    .sort((a, b) => Number(!lname(a.item).startsWith(t)) - Number(!lname(b.item).startsWith(t)))
    .slice(0, limit)
}

/** Download a film or episode to the Downloads folder. */
export async function download(item: PItem, episode?: PEpisode): Promise<void> {
  const name = episode
    ? `${item.name} S${episode.season}E${String(episode.num).padStart(2, '0')}${episode.title ? ` ${episode.title}` : ''}`
    : item.name
  const r = await window.api.downloads.add(episode?.url ?? item.url, name)
  toast(r.error ?? `Downloading ${name}`, r.error ? 'bad' : 'ok')
}
