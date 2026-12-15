import type { HealthRow, PItem, StreamStatus } from '../../../shared/types'
import { useMemo } from 'react'
import { openSource, player, setLiveFilter, usePlayer } from './player'
import { createStore, toast } from './store'

/** What we know about one channel: from a check, or from trying to play it. */
export interface Health {
  s: StreamStatus
  ms?: number
  why: string
  res?: string
  at: number
  by: 'check' | 'play'
}

const WEEK = 7 * 86400_000
const keyOf = (lib: string): string => `health.${lib}`

export const health = createStore({
  /** the library the results belong to */
  lib: '',
  map: {} as Record<string, Health>,
  /** a check running now */
  job: null as null | { id: string; done: number; total: number; label: string },
  /** hide channels known to be offline from the lists */
  hideOff: localStorage.getItem('health.hide') === '1'
})
export const useHealth = health.use

/** Offline: the server said the stream is gone, or it would not play. */
export const isOff = (h?: Health): boolean => !!h && (h.s === 'dead' || h.s === 'broken')
/** Answered, but not like a stream (refused, timed out, odd reply): may still play. */
export const isIffy = (h?: Health): boolean => !!h && (h.s === 'blocked' || h.s === 'unknown')

export function healthLabel(h?: Health): string {
  if (!h) return 'Not checked'
  const when = h.by === 'play' ? 'when played' : 'checked'
  const ago = Math.round((Date.now() - h.at) / 60000)
  const t = ago < 1 ? 'just now' : ago < 60 ? `${ago} min ago` : `${Math.round(ago / 60)} h ago`
  const head = h.s === 'ok' ? 'Working' : isOff(h) ? 'Offline' : 'May not play'
  const extra = [h.res, h.ms !== undefined ? `${h.ms} ms` : ''].filter(Boolean).join(' · ')
  return `${head}${extra ? ` · ${extra}` : ''}${h.why && h.s !== 'ok' ? ` · ${h.why}` : ''} (${when} ${t})`
}

let saveTimer: ReturnType<typeof setTimeout> | null = null
function persist(): void {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    const { lib, map } = health.get()
    if (!lib) return
    try {
      localStorage.setItem(keyOf(lib), JSON.stringify(map))
    } catch {
      /* storage full: keep the results for this session only */
    }
  }, 800)
}

// load the results that belong to the playlist that is open
function follow(): void {
  const key = player.get().lib?.key ?? ''
  if (key === health.get().lib) return
  let map: Record<string, Health> = {}
  try {
    const raw = JSON.parse(localStorage.getItem(keyOf(key)) ?? '{}') as Record<string, Health>
    const old = Date.now() - WEEK
    for (const [id, h] of Object.entries(raw)) if (h.at > old) map[id] = h
  } catch {
    map = {}
  }
  const { job } = health.get()
  if (job) void window.api.health.stop(job.id)
  health.set({ lib: key, map, job: null })
}
player.subscribe(follow)
follow()

// hide offline channels from the lists (and from channel up / down) when asked
// (while a check runs the lists stay put, and change once when it ends)
let shown: unknown = null
health.subscribe(() => {
  const { hideOff, map, job } = health.get()
  if (job && hideOff) return
  const want = hideOff ? map : null
  if (want === shown) return
  shown = want
  setLiveFilter(want ? (i) => !isOff(want[i.id]) : null)
})
/** Changes when the hidden channels change: add it to the deps of a memo that calls visible(). */
export const useOffKey = (): unknown => health.use((s) => (s.hideOff && !s.job ? s.map : null))

window.api.health.onProgress((ev) => {
  const { job, map } = health.get()
  if (!job || ev.id !== job.id) return
  const next = { ...map }
  const at = Date.now()
  for (const r of ev.rows) next[r.id] = fromRow(r, at)
  if (ev.running) {
    health.set({ map: next, job: { ...job, done: ev.done } })
  } else {
    health.set({ map: next, job: null })
    const ids = Object.keys(next)
    const ok = ids.filter((id) => next[id].s === 'ok').length
    const off = ids.filter((id) => isOff(next[id])).length
    toast(
      `${job.label}: ${ev.done.toLocaleString()} checked · ${ok.toLocaleString()} working · ${off.toLocaleString()} offline`,
      'ok'
    )
  }
  persist()
})

const fromRow = (r: HealthRow, at: number): Health => ({
  s: r.status,
  ms: r.ms,
  why: r.reason,
  res: r.res,
  at,
  by: 'check'
})

/** Check channels' streams in the background. Stalker channels have no fixed link to test. */
export async function checkChannels(items: PItem[], label: string): Promise<void> {
  const lib = player.get().lib
  if (!lib) return
  const list = items.filter((i) => i.url && !i.cmd).map((i): [string, string] => [i.id, i.url])
  if (!list.length) {
    toast(
      lib.kind === 'stalker'
        ? 'Stalker channels get a new link each time, so they can only be tested by playing them'
        : 'Nothing to check here',
      'bad'
    )
    return
  }
  // Xtream lines often allow one or two connections: go gently
  const workers = lib.kind === 'xtream' ? 2 : 12
  const r = await window.api.health.start({ items: list, workers, timeout: 8 })
  health.set({ job: { id: r.id, done: 0, total: r.total, label } })
}

export function stopCheck(): void {
  const { job } = health.get()
  if (job) void window.api.health.stop(job.id)
}

/** What happened when a live channel was played counts too. */
export function recordPlay(item: PItem, ok: boolean, why = ''): void {
  if (!health.get().lib) return
  const prev = health.get().map[item.id]
  // one failed play does not overrule a recent successful check
  if (!ok && prev?.s === 'ok' && prev.by === 'check' && Date.now() - prev.at < 3600_000) return
  health.set((s) => ({
    map: {
      ...s.map,
      [item.id]: { s: ok ? 'ok' : 'broken', why, at: Date.now(), by: 'play', res: prev?.res }
    }
  }))
  persist()
}

export function setHideOff(hideOff: boolean): void {
  localStorage.setItem('health.hide', hideOff ? '1' : '0')
  health.set({ hideOff })
}

export function forgetHealth(): void {
  const { lib } = health.get()
  if (lib) localStorage.removeItem(keyOf(lib))
  health.set({ map: {} })
}

/** Working / offline counts over the whole live section of the open playlist. */
export function useHealthCounts(): { ok: number; off: number; iffy: number; total: number } {
  const lib = usePlayer((s) => s.lib)
  const map = useHealth((s) => s.map)
  return useMemo(() => {
    const live = lib?.sections.live?.items ?? []
    let ok = 0
    let off = 0
    let iffy = 0
    for (const i of live) {
      const h = map[i.id]
      if (!h) continue
      if (h.s === 'ok') ok++
      else if (isOff(h)) off++
      else if (isIffy(h)) iffy++
    }
    return { ok, off, iffy, total: live.length }
  }, [lib, map])
}

/** Open a playlist if needed, then check all its live channels. */
export async function checkPlaylist(source: string): Promise<void> {
  if (player.get().source !== source || !player.get().lib) await openSource(source)
  const live = player.get().lib?.sections.live?.items ?? []
  if (player.get().source === source) await checkChannels(live, 'All channels')
}
