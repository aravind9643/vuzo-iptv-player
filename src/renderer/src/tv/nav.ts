import type { PSection } from '../../../shared/types'
import { player } from '../lib/player'
import { getState, setState, type View } from '../lib/store'

/** Views that belong to the open playlist. */
export const PLAYLIST_VIEWS: View[] = ['dashboard', 'live', 'movies', 'series', 'guide', 'search', 'favorites', 'recent']
export const SECTION_OF: Partial<Record<View, PSection>> = { live: 'live', movies: 'movies', series: 'series', guide: 'live' }

const back: View[] = []
/** Go to a view, remembering where we came from for the Back button. */
export function go(view: View): void {
  const cur = getState().view
  if (cur === view) return
  back.push(cur)
  if (back.length > 30) back.shift()
  const sec = SECTION_OF[view]
  player.set({ details: null, ...(sec ? { section: sec, group: '', q: '', series: null, mode: view === 'guide' ? 'guide' : 'browse' } : { q: '' }) })
  setState({ view })
}
export function goBack(): void {
  if (player.get().details) return player.set({ details: null })
  if (player.get().playing && player.get().playing!.section !== 'live') return player.set({ playing: null })
  const v = back.pop()
  if (v) {
    const sec = SECTION_OF[v]
    player.set(sec ? { section: sec, mode: v === 'guide' ? 'guide' : 'browse' } : {})
    setState({ view: v })
  }
}
export const canGoBack = (): boolean => back.length > 0 || !!player.get().details
