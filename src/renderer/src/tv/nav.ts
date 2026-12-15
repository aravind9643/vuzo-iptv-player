import type { PSection } from '../../../shared/types'
import { player } from '../lib/player'
import { getState, setState, type View } from '../lib/store'

/** Views that belong to the open playlist. */
export const PLAYLIST_VIEWS: View[] = [
  'dashboard',
  'live',
  'movies',
  'series',
  'guide',
  'search',
  'favorites',
  'recent'
]
export const SECTION_OF: Partial<Record<View, PSection>> = {
  live: 'live',
  movies: 'movies',
  series: 'series',
  guide: 'live'
}
export const TITLES: Record<View, string> = {
  dashboard: 'Home',
  live: 'Live TV',
  movies: 'Movies',
  series: 'Series',
  guide: 'TV Guide',
  search: 'Search',
  favorites: 'All favourites',
  recent: 'Watch history',
  playlists: 'Playlists',
  player: 'Player',
  check: 'Link checker',
  history: 'Link checker',
  downloads: 'Downloads',
  settings: 'Settings'
}

const back: View[] = []
/** Go to a view, remembering where we came from for the Back button. */
export function go(view: View): void {
  const cur = getState().view
  if (cur === view) {
    // a second click on the current section closes what covers it
    if (player.get().details) player.set({ details: null })
    return
  }
  back.push(cur)
  if (back.length > 30) back.shift()
  const sec = SECTION_OF[view]
  player.set({
    details: null,
    ...(sec
      ? {
          section: sec,
          group: '',
          q: '',
          series: null,
          mode: view === 'guide' ? 'guide' : 'browse'
        }
      : { q: '' })
  })
  // films and episodes stop when you leave their section; live TV keeps playing in the corner
  const p = player.get().playing
  if (p && p.section !== 'live' && SECTION_OF[view] !== p.section) player.set({ playing: null })
  setState({ view })
}

export function goBack(): void {
  // a film playing from its page goes back to the page, then the page closes
  if (player.get().playing && player.get().playing!.section !== 'live')
    return player.set({ playing: null })
  if (player.get().details) return player.set({ details: null })
  const v = back.pop()
  if (v) {
    const sec = SECTION_OF[v]
    player.set(sec ? { section: sec, mode: v === 'guide' ? 'guide' : 'browse' } : {})
    setState({ view: v })
  }
}
export const canGoBack = (): boolean => back.length > 0 || !!player.get().details
