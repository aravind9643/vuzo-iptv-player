import { AnimatePresence, motion } from 'motion/react'
import { FolderOpen, History as HistoryIcon, Search, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { HistoryKind, HistoryMeta } from '../../../shared/types'
import { termTest } from '../lib/format'
import { openSaved } from '../lib/actions'
import { toast } from '../lib/store'
import { Button, Dot, IconButton, Pill, Seg, Spinner, spring, useDebounced } from './ui'

const KL: Record<HistoryKind, string> = {
  batch: 'Links',
  streams: 'Streams',
  xtream: 'Xtream',
  stalker: 'Stalker'
}

const when = (t: string): string => {
  const d = new Date(t.replace(' ', 'T'))
  const days = Math.floor((Date.now() - d.getTime()) / 864e5)
  if (isNaN(days)) return t
  return days < 1
    ? `Today ${t.slice(11, 16)}`
    : days < 2
      ? `Yesterday ${t.slice(11, 16)}`
      : days < 7
        ? `${days} days ago`
        : t.slice(0, 10)
}

export function HistoryView(): React.JSX.Element {
  const [items, setItems] = useState<HistoryMeta[] | null>(null)
  const [kind, setKind] = useState<'all' | HistoryKind>('all')
  const [q0, setQ] = useState('')
  const q = useDebounced(q0)
  const load = (): void => void window.api.history.list().then(setItems)
  useEffect(load, [])

  const list = useMemo(() => {
    const t = termTest(q)
    return (items ?? []).filter(
      (h) => (kind === 'all' || h.kind === kind) && (!q || t(`${h.title} ${h.time}`))
    )
  }, [items, kind, q])
  const remove = async (id?: string): Promise<void> => {
    if (!id && !confirm('Delete every saved check?')) return
    const n = await window.api.history.remove(id)
    toast(`Deleted ${n} saved check${n === 1 ? '' : 's'}`, 'ok')
    load()
  }

  return (
    <div className="mx-auto max-w-[1100px] px-8 py-8">
      <div className="mb-6 flex flex-wrap items-end gap-3">
        <div className="flex-1">
          <h1 className="grad-text text-[28px] font-semibold tracking-tight">History</h1>
          <p className="text-[13px] text-muted">
            Every check is saved on this PC. Open one to see its results again.
          </p>
        </div>
        <Button
          variant="ghost"
          icon={<FolderOpen size={15} />}
          onClick={() => window.api.history.folder()}
        >
          Open folder
        </Button>
        <Button
          variant="danger"
          icon={<Trash2 size={15} />}
          disabled={!items?.length}
          onClick={() => remove()}
        >
          Clear all
        </Button>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="field flex h-10 min-w-[240px] flex-1 items-center gap-2 px-3 sm:max-w-[340px]">
          <Search size={15} className="text-faint" />
          <input
            value={q0}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search saved checks"
            className="w-full bg-transparent text-[13px] outline-none"
          />
        </div>
        <Seg
          value={kind}
          onChange={setKind}
          options={[
            { v: 'all', label: 'All' },
            ...(Object.keys(KL) as HistoryKind[]).map((k) => ({ v: k, label: KL[k] }))
          ]}
        />
      </div>

      {items === null ? (
        <div className="grid place-items-center py-20">
          <Spinner />
        </div>
      ) : !list.length ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="glass grid place-items-center gap-2 rounded-3xl py-20 text-center"
        >
          <HistoryIcon size={36} className="text-faint" />
          <div className="font-medium">
            {items.length ? 'No saved check matches' : 'No saved checks yet'}
          </div>
          <div className="text-[13px] text-muted">
            {items.length ? 'Try another search.' : 'Checks you run appear here.'}
          </div>
        </motion.div>
      ) : (
        <div className="space-y-2">
          <AnimatePresence initial={false}>
            {list.map((h, n) => (
              <motion.div
                key={h.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: 40, transition: { duration: 0.2 } }}
                transition={{ ...spring, delay: Math.min(n, 15) * 0.02 }}
                onClick={() => openSaved(h.id)}
                className="glass group flex cursor-pointer items-center gap-4 rounded-2xl px-5 py-3.5 transition-colors hover:border-[var(--line-2)]"
              >
                <Pill>{KL[h.kind]}</Pill>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13.5px] font-medium">{h.title}</div>
                  <div className="text-[12px] text-faint">{when(h.time)}</div>
                </div>
                <div className="flex items-center gap-4 text-[12.5px]">
                  {h.ok > 0 && (
                    <span className="inline-flex items-center gap-1.5">
                      <Dot tone="ok" />
                      {h.ok.toLocaleString()}
                    </span>
                  )}
                  {h.bad > 0 && (
                    <span className="inline-flex items-center gap-1.5">
                      <Dot tone="bad" />
                      {h.bad.toLocaleString()}
                    </span>
                  )}
                  <span className="tnum w-16 text-right text-faint">
                    {h.total.toLocaleString()} total
                  </span>
                </div>
                <IconButton
                  title="Delete"
                  className="opacity-0 group-hover:opacity-100"
                  onClick={(e) => {
                    e.stopPropagation()
                    void remove(h.id)
                  }}
                >
                  <Trash2 size={15} />
                </IconButton>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}
