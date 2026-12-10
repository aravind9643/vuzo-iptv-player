import { useEffect, useState } from 'react'
import type { PEpg, PItem, PLibrary } from '../../../shared/types'

/** Programmes already fetched, per library and channel. Cleared when the library changes. */
let cacheKey = ''
const cache = new Map<string, PEpg[]>()
const inflight = new Map<string, Promise<void>>()
let listeners = new Set<() => void>()

/** Fetch the guide for these channels (once each); resolves when cached. */
export function want(
  lib: PLibrary,
  source: string,
  items: PItem[],
  from: number,
  to: number
): Promise<void> {
  if (cacheKey !== lib.key) {
    cacheKey = lib.key
    cache.clear()
    inflight.clear()
  }
  const missing = items.filter((i) => !cache.has(i.id) && !inflight.has(i.id))
  if (!missing.length) return Promise.all(items.map((i) => inflight.get(i.id))).then(() => {})
  const p = (async (): Promise<void> => {
    if (lib.epgUrl) {
      const r = await window.api.player.guide({
        url: lib.epgUrl,
        channels: missing.map((i) => [i.epg ?? '', i.name]),
        from,
        to
      })
      missing.forEach((i, n) => cache.set(i.id, r.rows[n] ?? []))
      if (r.error) lastError = r.error
    } else if (lib.kind !== 'm3u') {
      // no XMLTV: ask the server channel by channel (Stalker)
      await Promise.all(
        missing.map(async (i) =>
          cache.set(i.id, i.ref ? await window.api.player.epg(source, lib.kind, i.ref) : [])
        )
      )
    } else missing.forEach((i) => cache.set(i.id, []))
    missing.forEach((i) => inflight.delete(i.id))
    listeners.forEach((f) => f())
  })()
  missing.forEach((i) => inflight.set(i.id, p))
  return p
}
/** One window for every fetch: the cache keeps a channel's first answer. */
export const span = (): [number, number] => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return [d.getTime() - 7 * 86400_000, d.getTime() + 4 * 86400_000]
}
export let lastError = ''
export const programmes = (id: string): PEpg[] | undefined => cache.get(id)

/** Re-render when guide data arrives. */
export function useGuideVersion(): number {
  const [n, setN] = useState(0)
  useEffect(() => {
    const f = (): void => setN((x) => x + 1)
    listeners.add(f)
    return () => {
      listeners = new Set([...listeners].filter((x) => x !== f))
    }
  }, [])
  return n
}
