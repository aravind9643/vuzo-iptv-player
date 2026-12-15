import { useEffect, useState } from 'react'
import type { PItem, PSeries } from '../../../shared/types'
import { seriesInfo } from './player'

/**
 * A series' seasons and episodes, asked for once `on` turns true (a hover or focus) and kept after.
 * Null until they arrive, or when the server has none.
 */
export function useSeriesInfo(item: PItem | null, on: boolean): PSeries | null {
  const [got, setGot] = useState<{ id: string; data: PSeries } | null>(null)
  useEffect(() => {
    if (!on || !item || got?.id === item.id) return
    let alive = true
    void seriesInfo(item).then((data) => alive && setGot({ id: item.id, data }))
    return () => void (alive = false)
  }, [item, on, got?.id])
  return got && item && got.id === item.id && !got.data.error && got.data.episodes.length
    ? got.data
    : null
}

/** Seasons in order ("1", "2", …, then any that aren't numbers). */
export const seasonsOf = (d: PSeries): string[] =>
  [...new Set(d.seasons.length ? d.seasons : d.episodes.map((e) => e.season))].sort(
    (a, b) => Number(a) - Number(b) || a.localeCompare(b)
  )
