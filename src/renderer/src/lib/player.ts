import type { PEpisode, PItem, PLibrary, PSection, PSeries } from '../../../shared/types'
import { createStore, setState, toast } from './store'

export interface Playing {
  item: PItem
  /** the URL actually played (fresh Stalker link, episode file…) */
  url: string
  section: PSection
  episode?: PEpisode
}
interface Saved {
  source: string
  title: string
  kind: PLibrary['kind']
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
  recent: [] as string[]
})
export const usePlayer = player.use
export const FAV = '\u0001fav'
export const RECENT = '\u0001recent'

const favKey = (lib: PLibrary): string => `player.fav.${lib.key}`
const recentKey = (lib: PLibrary): string => `player.recent.${lib.key}`

/** Open a source (M3U link or text, Xtream line, Stalker "portal MAC") in the player. */
export async function openSource(source: string, autoplay?: boolean): Promise<void> {
  source = source.trim()
  if (!source) return
  setState({ view: 'player' })
  player.set({
    source,
    loading: true,
    error: '',
    lib: null,
    playing: null,
    series: null,
    group: '',
    q: ''
  })
  const lib = await window.api.player.load(source, player.get().fmt)
  if (lib.error) {
    player.set({ loading: false, error: lib.error })
    return
  }
  const section =
    (['live', 'movies', 'series'] as PSection[]).find((k) => lib.sections[k]) ?? 'live'
  const sources = [
    { source, title: lib.title, kind: lib.kind },
    ...player.get().sources.filter((s) => s.source !== source)
  ].slice(0, 12)
  save('player.sources', sources)
  player.set({
    loading: false,
    lib,
    section,
    sources,
    favs: load(favKey(lib), []),
    recent: load(recentKey(lib), [])
  })
  if (autoplay) {
    const first = lib.sections[section]?.items[0]
    if (first) void play(first, section)
  }
}

export function forgetSource(source: string): void {
  const sources = player.get().sources.filter((s) => s.source !== source)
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
if (last && localStorage.getItem('player.resume') !== '0') void openSource(last.source)

/** Jump to a channel by its number. */
export function zap(n: number): void {
  const s = player.get()
  const live = s.lib?.sections.live?.items ?? []
  const it = live.find((x) => x.num === n) ?? live[n - 1]
  if (it) void play(it, 'live')
}
