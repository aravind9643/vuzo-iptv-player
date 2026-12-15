import { createHash } from 'node:crypto'
import type { PEpisode, PItem, PSeries } from '../../shared/types'

export interface EpisodeName {
  show: string
  season: number
  num: number
  title: string
}

const EDGES = /^[\s\-–—:|._,([]+|[\s\-–—:|._,([]+$/g
// "Show S01E02", "Show - S1 E2 - Title", "Show.S01.E02"
const SXE = /^(.*?)[\s._\-–([]*\bS(\d{1,2})[\s._-]*E(\d{1,4})(?!\d)(.*)$/i
// "Show Season 1 Episode 2"
const WORDS =
  /^(.*?)[\s._\-–]*\bSeason[\s._-]*(\d{1,2})[\s._,\-–]*Episode[\s._-]*(\d{1,4})(?!\d)(.*)$/i
// "Show 1x02"
const NXM = /^(.*?)[\s._\-–]+(\d{1,2})x(\d{2,3})(?!\d)(.*)$/i

/** Split an episode's name into show, season, episode and title; null if it is not one. */
export function episodeName(name: string, loose = true): EpisodeName | null {
  const m = SXE.exec(name) ?? WORDS.exec(name) ?? (loose ? NXM.exec(name) : null)
  if (!m) return null
  let show = m[1].replace(EDGES, '').replace(/\s+/g, ' ')
  // "The.Precinct" from file-style names
  if (!show.includes(' ')) show = show.replace(/[._]+/g, ' ').trim()
  if (!show) return null
  return {
    show,
    season: Number(m[2]),
    num: Number(m[3]),
    title: m[4].replace(EDGES, '').replace(/\s+/g, ' ')
  }
}

/** Does a film's name look like a series episode ("… S01E02")? Stricter than episodeName. */
export const looksLikeEpisode = (name: string): boolean => episodeName(name, false) !== null

const keyOf = (show: string): string =>
  show
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/**
 * Group single-file M3U episodes into one item per show, with its seasons and episodes.
 * Items whose names carry no season / episode stay as they were, playable on their own.
 */
export function groupShows(items: PItem[]): { items: PItem[]; shows: Record<string, PSeries> } {
  const out: PItem[] = []
  const shows: Record<string, PSeries> = {}
  const byKey = new Map<string, { item: PItem; seen: Set<string>; episodes: PEpisode[] }>()
  for (const it of items) {
    const e = episodeName(it.name)
    if (!e) {
      out.push(it)
      continue
    }
    const key = keyOf(e.show)
    let g = byKey.get(key)
    if (!g) {
      const id = `h${createHash('sha1').update(key).digest('hex').slice(0, 10)}`
      g = {
        item: { id, name: e.show, logo: it.logo, group: it.group, url: '', ref: id },
        seen: new Set(),
        episodes: []
      }
      byKey.set(key, g)
      out.push(g.item)
    }
    if (!g.item.logo && it.logo) g.item.logo = it.logo
    // the same episode listed twice (mirrors, qualities): keep the first
    const dup = `${e.season}:${e.num}:${e.title.toLowerCase()}`
    if (g.seen.has(dup)) continue
    g.seen.add(dup)
    g.episodes.push({
      id: it.id,
      season: String(e.season),
      num: e.num,
      title: e.title || `Episode ${e.num}`,
      url: it.url
    })
  }
  for (const g of byKey.values()) {
    const episodes = g.episodes.sort((a, b) => Number(a.season) - Number(b.season) || a.num - b.num)
    shows[g.item.id] = {
      seasons: [...new Set(episodes.map((e) => e.season))],
      episodes
    }
  }
  return { items: out, shows }
}
