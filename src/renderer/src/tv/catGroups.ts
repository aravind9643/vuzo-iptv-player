/**
 * Category names such as "UK | News" and "UK | Sports" share a prefix: shown under one
 * heading ("UK") with the rest of the name ("News", "Sports").
 */

export type CatRow = { name: string; label: string; n: number }
export type CatEntry =
  { kind: 'cat'; row: CatRow } | { kind: 'group'; key: string; n: number; rows: CatRow[] }

// "UK | News", "|UK| News", "UK: News", "UK - News", "[UK] News"
const SPLIT =
  /^\s*(?:\|([^|]{1,16})\|\s*|\[([^\]]{1,16})\]\s*|([^|:\-–[\]]{1,16}?)\s*(?:\||:|\s[-–]\s)\s*)(\S.*)$/

/** The prefix and the rest of a category name, or null when it has none. */
export function splitCat(name: string): { key: string; rest: string } | null {
  const m = SPLIT.exec(name)
  if (!m) return null
  const key = (m[1] ?? m[2] ?? m[3] ?? '').trim()
  const rest = m[4].trim()
  if (!key || !rest) return null
  return { key, rest }
}

/**
 * Categories in playlist order, those sharing a prefix gathered under one heading at the place
 * of the first. A prefix used once stays a plain category. Nothing is grouped when it would
 * make a single heading holding everything.
 */
export function groupCats(cats: readonly (readonly [string, number])[]): CatEntry[] {
  const parts = cats.map(([name]) => splitCat(name))
  const uses = new Map<string, number>()
  for (const p of parts)
    if (p) uses.set(p.key.toLowerCase(), (uses.get(p.key.toLowerCase()) ?? 0) + 1)
  const keys = [...uses.entries()].filter(([, n]) => n >= 2)
  const grouped = keys.reduce((a, [, n]) => a + n, 0)
  if (!keys.length || (keys.length === 1 && grouped === cats.length))
    return cats.map(([name, n]) => ({ kind: 'cat', row: { name, label: name, n } }))

  const out: CatEntry[] = []
  const heads = new Map<string, Extract<CatEntry, { kind: 'group' }>>()
  cats.forEach(([name, n], i) => {
    const p = parts[i]
    const k = p?.key.toLowerCase()
    if (!p || !k || (uses.get(k) ?? 0) < 2) {
      out.push({ kind: 'cat', row: { name, label: name, n } })
      return
    }
    let g = heads.get(k)
    if (!g) {
      g = { kind: 'group', key: p.key, n: 0, rows: [] }
      heads.set(k, g)
      out.push(g)
    }
    g.n += n
    g.rows.push({ name, label: p.rest, n })
  })
  return out
}
