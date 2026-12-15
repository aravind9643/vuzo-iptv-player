import { AnimatePresence, motion } from 'motion/react'
import { Copy, Hash, Search } from 'lucide-react'
import clsx from 'clsx'
import { useState } from 'react'
import type { CatKind, Categories as Cats, LinkResult } from '../../../shared/types'
import { CAT_LABEL, catKinds, fmt, termTest } from '../lib/format'
import { copy, getState, setState, toast } from '../lib/store'
import { Button, Hl, Seg, Spinner } from './ui'
import { useDebounced } from '../lib/hooks'

const counting = new Set<string>()

/** Write counts into the result on screen (and the saved check), so copies include them. */
function applyCounts(
  target: { index?: number },
  kind: CatKind,
  counts: Record<string, number>
): void {
  const r = getState().result
  const upd = (x: LinkResult): LinkResult => ({
    ...x,
    categories: {
      ...x.categories,
      [kind]: x.categories?.[kind]?.map(([n, c]) => [n, counts[n] ?? c] as [string, number | null])
    }
  })
  if (r?.type === 'batch' && target.index !== undefined) {
    const results = r.results.slice()
    results[target.index] = upd(results[target.index]!)
    setState({ result: { ...r, results } })
  } else if (r?.type === 'account') setState({ result: { ...r, acct: upd(r.acct) } })
}

export function CategoryPanel({
  cats,
  line,
  kind,
  historyId,
  index,
  globalQ = '',
  compact,
  title = true
}: {
  cats: Cats
  line?: string
  kind?: string
  historyId?: string | null
  index?: number
  globalQ?: string
  compact?: boolean
  title?: boolean
}): React.JSX.Element | null {
  const kinds = catKinds(cats)
  const firstHit = globalQ
    ? kinds.find((k) => cats[k]!.some(([n]) => termTest(globalQ)(n)))
    : undefined
  const [tab, setTab] = useState<CatKind>(firstHit ?? kinds[0] ?? 'Live')
  const [q, setQ] = useState('')
  const [, force] = useState(0)
  const dq = useDebounced(q)
  const filter = (dq || globalQ).trim()
  const cur = kinds.includes(tab) ? tab : kinds[0]
  // counts are filled into these lists as they arrive (then force re-renders), so filter on every render
  const match = termTest(filter)
  const list = (cats[cur] ?? []).filter(([n]) => match(n))
  if (!kinds.length) return null

  const missing =
    kind === 'stalker' && line && cur !== 'Live' ? list.filter((c) => c[1] === null) : []
  const ck = `${line}|${cur}`
  const busy = counting.has(ck)
  const count = async (): Promise<void> => {
    counting.add(ck)
    force((n) => n + 1)
    const r = await window.api.countCategories({
      line: line!,
      kind: cur as 'VOD' | 'Series',
      only: filter ? missing.map((c) => c[0]) : null,
      history: historyId,
      index
    })
    counting.delete(ck)
    if (r.counts && Object.keys(r.counts).length) applyCounts({ index }, cur, r.counts)
    else toast(r.error ?? 'The portal did not report item counts', 'bad')
    force((n) => n + 1)
  }

  return (
    <div className={clsx(!compact && 'glass rounded-2xl p-4')}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {title && <h3 className="mr-1 text-[14px] font-semibold">Categories</h3>}
        <Seg
          label="Category type"
          size="sm"
          value={cur}
          onChange={setTab}
          options={kinds.map((k) => ({
            v: k,
            label: (
              <>
                {CAT_LABEL[k]} <span className="ml-1 text-muted tnum">{cats[k]!.length}</span>
              </>
            )
          }))}
        />
        <div className="flex-1" />
        <div className="field flex h-8 w-56 items-center gap-2 px-2.5">
          <Search size={13} className="text-faint" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter categories"
            aria-label="Filter categories"
            className="w-full bg-transparent text-[12.5px] outline-none"
          />
        </div>
        <Button
          size="sm"
          variant="ghost"
          icon={<Copy size={13} />}
          onClick={() =>
            copy(
              list.map(([n, c]) => (c !== null ? `${n} (${c})` : n)).join('\n'),
              'Categories copied'
            )
          }
        >
          Copy
        </Button>
      </div>
      {missing.length > 0 && (
        <div className="mb-2.5 flex items-center gap-3 rounded-xl border border-line bg-panel2 px-3 py-2 text-[12.5px] text-muted">
          {busy ? <Spinner /> : <Hash size={14} />}
          {busy ? (
            <span>Counting items… this can take a while on big portals</span>
          ) : (
            <>
              <Button size="sm" onClick={count}>
                Count items
              </Button>
              <span>
                {filter
                  ? `in ${missing.length} matching categor${missing.length === 1 ? 'y' : 'ies'}`
                  : `in all ${missing.length} categories`}{' '}
                · about {Math.max(2, Math.round((missing.length / 4) * 0.4))}s
              </span>
            </>
          )}
        </div>
      )}
      <div
        className={clsx(
          'flex flex-wrap content-start gap-1.5 overflow-auto pr-1',
          compact ? 'max-h-[220px]' : 'max-h-[340px]'
        )}
      >
        <AnimatePresence initial={false} mode="popLayout">
          {list.slice(0, 600).map(([n, c], i) => (
            <motion.span
              key={cur + n}
              layout
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: c === 0 ? 0.5 : 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.18, delay: Math.min(i, 30) * 0.006 }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel2 px-2.5 py-1 text-[12.5px]"
            >
              <Hl text={n} q={filter} />
              {c !== null && <b className="tnum text-[11px] font-semibold text-muted">{fmt(c)}</b>}
            </motion.span>
          ))}
        </AnimatePresence>
        {!list.length && <span className="py-2 text-[12.5px] text-muted">No matches</span>}
        {list.length > 600 && (
          <span className="py-1 text-[12px] text-muted">
            +{(list.length - 600).toLocaleString()} more. Use the filter to narrow the list.
          </span>
        )}
      </div>
    </div>
  )
}
