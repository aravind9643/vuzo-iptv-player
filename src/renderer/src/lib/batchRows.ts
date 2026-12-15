import type { Detected, LinkResult } from '../../../shared/types'
import { catHits, daysOf, macOf, num, sval, termTest, why } from './format'
import type { SortKey } from './store'

/** Sorting and filtering of the rows of a check of many links (the batch view and its copy dialog). */
export interface Row {
  x: LinkResult | null
  i: number
  l: Detected
}

const KEY: Record<SortKey, (o: Row) => number | string> = {
  i: (o) => o.i,
  link: (o) => macOf(o.x) || o.l.mac || o.l.url,
  ok: (o) => (o.x ? (o.x.ok ? 1 : 0) : -1),
  days: (o) => (o.x ? (daysOf(o.x) ?? -9999) : -99999),
  live: (o) => num(sval(o.x, 'Live Channels')),
  vod: (o) => num(sval(o.x, 'VOD')),
  series: (o) => num(sval(o.x, 'Series')),
  cats: (o) => o.x?.categories?.Live?.length ?? 0,
  conn: (o) => num(sval(o.x, 'Max Connections')),
  s: (o) => (o.x ? (o.x.seconds ?? 0) : 1e9)
}
export const SORTS: { v: string; label: string }[] = [
  { v: 'i:1', label: 'Original order' },
  { v: 'ok:-1', label: 'Working first' },
  { v: 'ok:1', label: 'Not working first' },
  { v: 'days:-1', label: 'Most days left' },
  { v: 'days:1', label: 'Fewest days left' },
  { v: 'live:-1', label: 'Most live channels' },
  { v: 'vod:-1', label: 'Most movies' },
  { v: 'series:-1', label: 'Most series' },
  { v: 'cats:-1', label: 'Most live categories' },
  { v: 'conn:-1', label: 'Most connections' },
  { v: 's:1', label: 'Fastest check' },
  { v: 'link:1', label: 'Link / MAC (A–Z)' }
]

/** Rows for a tab, filter and sort. Links still being checked go last. */
export function ordered(
  results: (LinkResult | null)[],
  links: Detected[],
  tab: string,
  sort: { k: SortKey; d: number },
  gq: string
): Row[] {
  const t = termTest(gq)
  const match = (o: Row): boolean =>
    !gq ||
    (!!o.x &&
      (catHits(o.x.categories, gq) > 0 || t([macOf(o.x), o.x.url, o.l.line, why(o.x)].join(' '))))
  const keep = (x: LinkResult | null): boolean =>
    tab === 'all' || (!!x && (tab === 'ok' ? x.ok : !x.ok))
  const rows = results
    .map((x, i) => ({ x, i, l: links[i] }))
    .filter((o) => (o.x ? keep(o.x) : tab === 'all' && !gq) && match(o))
  const key = KEY[sort.k]
  return rows.sort((a, b) => {
    if (!a.x !== !b.x) return a.x ? -1 : 1
    const p = key(a)
    const q = key(b)
    return (
      (typeof p === 'string' ? p.localeCompare(String(q)) : p - (q as number)) * sort.d || a.i - b.i
    )
  })
}
