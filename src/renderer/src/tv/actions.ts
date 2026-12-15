import { useMemo } from 'react'
import type { PEpisode, PItem, PSection } from '../../../shared/types'
import { play, player, resume, usePlayer, type Progress } from '../lib/player'
import { locked } from '../lib/settings'
import { getState } from '../lib/store'
import { go } from './nav'

/** Open anything: channels play in Live TV, films and series open their page (a series at a season). */
export function openItem(item: PItem, section: PSection, season?: string): void {
  if (section === 'live') {
    // in the guide a channel plays in the preview; elsewhere Live TV takes over
    if (getState().view !== 'guide') go('live')
    void play(item, 'live')
  } else {
    go(section)
    player.set({ details: { item, section, season } })
  }
}

/** Play a film or episode full-size in its section. */
export function watch(item: PItem, section: PSection, episode?: PEpisode): void {
  go(section)
  void play(item, section, episode)
}

/** Pick up a film or episode where it was left. */
export function resumeItem(p: Progress): void {
  go(p.section)
  resume(p)
}

export type Entry = { item: PItem; section: PSection }

/** Find items by id across sections, skipping locked categories. */
export function useLookup(): (id: string, sections?: PSection[]) => Entry | undefined {
  const lib = usePlayer((s) => s.lib)
  const maps = useMemo(() => {
    const m = {} as Record<PSection, Map<string, PItem>>
    for (const s of ['live', 'movies', 'series'] as PSection[])
      m[s] = new Map((lib?.sections[s]?.items ?? []).map((i) => [i.id, i]))
    return m
  }, [lib])
  return (id, sections = ['movies', 'series', 'live']) => {
    for (const s of sections) {
      const item = maps[s].get(id)
      if (item && !locked(item.group)) return { item, section: s }
    }
    return undefined
  }
}
