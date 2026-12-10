import type { PDetails, PItem, PSection } from '../../../shared/types'
import { player } from './player'
import { settings } from './settings'

const cache = new Map<string, Promise<PDetails>>()
const IMG = 'https://image.tmdb.org/t/p/'

/** "EN - The Matrix (1999) [4K]" → { q: "The Matrix", year: "1999" } */
export function cleanTitle(name: string): { q: string; year?: string } {
  const year = name.match(/\b(19|20)\d{2}\b/)?.[0]
  const q = name
    .replace(/^\s*[A-Z]{2,4}\s*[|:-]\s*/, '')
    .replace(/[[(].*?[\])]/g, '')
    .replace(/\b(19|20)\d{2}\b/, '')
    .replace(/\b(4k|uhd|fhd|hd|sd|multi|sub|dub|vostfr|hevc)\b/gi, '')
    .replace(/[-_.|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return { q, year }
}

async function tmdb(key: string, kind: 'movie' | 'tv', name: string): Promise<PDetails> {
  const { q, year } = cleanTitle(name)
  const yp = year ? `&${kind === 'movie' ? 'year' : 'first_air_date_year'}=${year}` : ''
  const get = async (path: string): Promise<Record<string, unknown>> => {
    const r = await fetch(
      `https://api.themoviedb.org/3/${path}${path.includes('?') ? '&' : '?'}api_key=${encodeURIComponent(key)}`
    )
    if (r.status === 401) throw new Error('TMDB refused the API key')
    if (!r.ok) throw new Error(`TMDB answered HTTP ${r.status}`)
    return r.json()
  }
  const found = (await get(`search/${kind}?query=${encodeURIComponent(q)}${yp}`)) as {
    results?: { id: number }[]
  }
  const hit =
    found.results?.[0] ??
    ((await get(`search/${kind}?query=${encodeURIComponent(q)}`)) as { results?: { id: number }[] })
      .results?.[0]
  if (!hit) return { error: `TMDB has nothing for “${q}”` }
  type T = {
    title?: string
    name?: string
    overview?: string
    release_date?: string
    first_air_date?: string
    vote_average?: number
    genres?: { name: string }[]
    runtime?: number
    episode_run_time?: number[]
    poster_path?: string
    backdrop_path?: string
    credits?: {
      cast?: { name: string; character?: string; profile_path?: string }[]
      crew?: { job: string; name: string }[]
    }
    videos?: { results?: { site: string; type: string; key: string }[] }
  }
  const d = (await get(`${kind}/${hit.id}?append_to_response=credits,videos`)) as T
  const mins = d.runtime ?? d.episode_run_time?.[0]
  return {
    title: d.title ?? d.name,
    plot: d.overview || undefined,
    year: (d.release_date ?? d.first_air_date ?? '').slice(0, 4) || undefined,
    rating: d.vote_average ? d.vote_average.toFixed(1) : undefined,
    genre: d.genres?.map((g) => g.name).join(', ') || undefined,
    duration: mins
      ? `${Math.floor(mins / 60) ? `${Math.floor(mins / 60)}h ` : ''}${mins % 60}m`
      : undefined,
    director: d.credits?.crew?.find((c) => c.job === 'Director')?.name,
    cast: d.credits?.cast?.slice(0, 12).map((c) => ({
      name: c.name,
      role: c.character,
      photo: c.profile_path ? `${IMG}w185${c.profile_path}` : undefined
    })),
    poster: d.poster_path ? `${IMG}w342${d.poster_path}` : undefined,
    backdrop: d.backdrop_path ? `${IMG}w1280${d.backdrop_path}` : undefined,
    trailer: d.videos?.results?.find((v) => v.site === 'YouTube' && v.type === 'Trailer')?.key,
    source: 'tmdb'
  }
}

/** Details for a film or series: TMDB when a key is set, else what the server knows. */
export function details(item: PItem, section: PSection): Promise<PDetails> {
  const { tmdbKey } = settings.get()
  const k = `${tmdbKey ? 't' : 's'}:${section}:${item.id}:${item.name}`
  let p = cache.get(k)
  if (!p) {
    const { lib, source } = player.get()
    p = (async (): Promise<PDetails> => {
      if (tmdbKey) {
        try {
          return await tmdb(tmdbKey, section === 'series' ? 'tv' : 'movie', item.name)
        } catch (e) {
          if (!(lib?.kind === 'xtream' && section === 'movies'))
            return { error: (e as Error).message }
        }
      }
      if (lib?.kind === 'xtream' && section === 'movies' && item.ref)
        return window.api.player.vodInfo(source, item.ref)
      if (lib?.kind === 'xtream' && section === 'series' && item.ref) {
        const s = await window.api.player.series(source, item.ref)
        return { plot: s.plot, poster: s.cover, source: 'server' }
      }
      return {}
    })()
    cache.set(k, p)
    p.catch(() => cache.delete(k))
  }
  return p
}
