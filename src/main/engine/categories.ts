import type { Category, Entry } from '../../shared/types'

/** [[name, items], ...] in the server's own order; categories that are empty keep a count of 0. */
export function categoryCounts(names: Map<string, string>, ids: Iterable<string>): Category[] {
  const n = new Map<string, number>()
  for (const k of names.keys()) n.set(k, 0)
  for (const i of ids) n.set(i, (n.get(i) ?? 0) + 1)
  const out: Category[] = []
  for (const [k, c] of n) {
    const name = names.get(k)
    if (name || c) out.push([name || `Category ${k}`, c])
  }
  return out
}

/** Playlist groups as categories. */
export function groups(entries: Entry[]): Category[] {
  const n = new Map<string, number>()
  for (const e of entries) {
    const g = e.group || '(no group)'
    n.set(g, (n.get(g) ?? 0) + 1)
  }
  return [...n]
}
