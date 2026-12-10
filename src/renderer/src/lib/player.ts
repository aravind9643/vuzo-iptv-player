import type { PEpg, PEpisode, PItem, PLibrary, PSection, PSeries } from '../../../shared/types'
import { createStore, getState, setState, toast } from './store'
import { locked, settings } from './settings'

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
}

const load = <T>(k: string, d: T): T => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? '') as T
  } catch {
    return d
  }
}
const save = (k: string, v: unknown): void => localStorage.setItem(k, JSON.stringify(v))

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
  /** the Add / Edit playlist dialog */
  adding: null as null | { edit?: Saved },
  /** the film or series whose details are open */
  details: null as null | { item: PItem; section: PSection },
  externals: [] as ('vlc' | 'mpv')[]
})
void window.api.player.externals().then((externals) => player.set({ externals }))
export const usePlayer = player.use
export const FAV = '\u0001fav'
export const RECENT = '\u0001recent'

const favKey = (lib: PLibrary): string => `player.fav.${lib.key}`
const recentKey = (lib: PLibrary): string => `player.recent.${lib.key}`
const progKey = (lib: PLibrary): string => `player.progress.${lib.key}`

/** Open a source (M3U link or text, Xtream line, Stalker "portal MAC") in the player. */
export async function openSource(source: string, autoplay?: boolean, title?: string): Promise<void> {
  source = source.trim()
  if (!source) return
  if (!['player', 'dashboard', 'live', 'movies', 'series', 'guide', 'favorites', 'recent', 'search'].includes(getState().view))
    setState({ view: 'dashboard' })
  player.set({ source, loading: true, error: '', lib: null, playing: null, series: null, details: null, group: '', q: '', mode: 'browse' })
  const lib = await window.api.player.load(source, player.get().fmt)
  if (player.get().source !== source) return // another playlist was opened meanwhile
  if (lib.error) {
    player.set({ loading: false, error: lib.error })
    return
  }
  const own = settings.get().epgOverride[lib.key]
  if (own) lib.epgUrl = own
  const section = (['live', 'movies', 'series'] as PSection[]).find((k) => lib.sections[k]) ?? 'live'
  const old = player.get().sources.find((s) => s.source === source)
  const count = Object.values(lib.sections).reduce((n, x) => n + (x?.items.length ?? 0), 0)
  const entry: Saved = { source, title: title || old?.title || lib.title, kind: lib.kind, count, added: old?.added ?? Date.now(), opened: Date.now() }
  const sources = [entry, ...player.get().sources.filter((s) => s.source !== source)].slice(0, 50)
  save('player.sources', sources)
  player.set({
    loading: false,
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

export function forgetSource(source: string): void {
  const sources = player.get().sources.filter((s) => s.source !== source)
  save('player.sources', sources)
  player.set({ sources, ...(player.get().source === source ? { lib: null, source: '', playing: null } : {}) })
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
    toast(`${r.error} — playing here instead`, 'bad')
  }
  player.set({ playing: { item, url, section, episode } })
  remember(item)
}

export async function openSeries(item: PItem): Promise<void> {
  player.set({ series: { item, data: null } })
  const data = await window.api.player.series(player.get().source, item.ref ?? '')
  if (player.get().series?.item.id === item.id) player.set({ series: { item, data } })
}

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
  out = out.filter((i) => !locked(i.group))
  const t = q.trim().toLowerCase()
  return t
    ? out.filter(
        (i) => i.name.toLowerCase().includes(t) || (!group && i.group.toLowerCase().includes(t))
      )
    : out
}

/** Next / previous channel in the list on screen. */
export function step(d: 1 | -1): void {
  const s = player.get()
  if (!s.playing || s.playing.episode) return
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
      if (item.name.toLowerCase().includes(t) && !locked(item.group)) out.push({ item, section })
      if (out.length >= limit * 3) break
    }
  // names that start with the query first
  return out
    .sort(
      (a, b) =>
        Number(!a.item.name.toLowerCase().startsWith(t)) -
        Number(!b.item.name.toLowerCase().startsWith(t))
    )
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
