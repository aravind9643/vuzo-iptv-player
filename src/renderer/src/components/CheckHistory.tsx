import clsx from 'clsx'
import { AnimatePresence, motion } from 'motion/react'
import {
  ChevronRight,
  FolderOpen,
  History as HistoryIcon,
  KeyRound,
  ListChecks,
  ListVideo,
  PanelLeftClose,
  Plus,
  Radio,
  Trash2,
  type LucideIcon
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { HistoryKind, HistoryMeta } from '../../../shared/types'
import { openSaved, setText } from '../lib/actions'
import { ask } from '../lib/confirm'
import { changeText, okBadText, parseTime, prettyLink, safeLink, whenText } from '../lib/check'
import { termTest } from '../lib/format'
import { useDebounced } from '../lib/hooks'
import { getState, setState, toast, useStore } from '../lib/store'
import { Spinner } from './ui'

/** what was checked, in words */
const KL: Record<HistoryKind, { label: string; icon: LucideIcon }> = {
  batch: { label: 'Links', icon: ListChecks },
  streams: { label: 'Playlist', icon: ListVideo },
  xtream: { label: 'Xtream account', icon: KeyRound },
  stalker: { label: 'Stalker portal', icon: Radio }
}

const day = (t: string): string => {
  const d = parseTime(t)
  if (isNaN(d.getTime())) return 'Earlier'
  const days = Math.floor((new Date().setHours(24, 0, 0, 0) - d.getTime()) / 864e5)
  return days < 1
    ? 'Today'
    : days < 2
      ? 'Yesterday'
      : days < 7
        ? 'This week'
        : d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

/** "Xtream · user @ host" and links read better split in two */
function titleParts(h: HistoryMeta): { host: string; rest: string } {
  const m = /^(?:Xtream|Stalker) · (.+) @ (.+)$/.exec(h.title)
  if (m) return { host: m[2], rest: h.kind === 'xtream' ? `user ${m[1]}` : m[1] }
  return prettyLink(h.title)
}

/** Runs of the same source, newest first: the latest run and the ones before it. */
interface Entry {
  key: string
  runs: HistoryMeta[]
}

/** The saved check shown on the right, if the result came from (or was saved as) one. */
function useOpenId(): string | null {
  return useStore((s) => {
    const r = s.result
    if (!r) return null
    return r.type === 'account' ? (r.data.history ?? null) : r.history
  })
}

/** Every check is saved on this PC: browse, reopen and delete them beside the checker. */
export function CheckHistory({ onHide }: { onHide: () => void }): React.JSX.Element {
  const [items, setItems] = useState<HistoryMeta[] | null>(null)
  const [kind, setKind] = useState<'all' | HistoryKind>('all')
  const openId = useOpenId()
  // the top search looks through saved checks while no result is open
  const gq = useDebounced(useStore((s) => (s.result ? '' : s.gq))).trim()
  const busy = useStore((s) => s.busy)
  const load = useCallback(() => void window.api.history.list().then(setItems), [])
  // a check that just finished is saved under a new id: show it
  useEffect(load, [load, openId])

  const entries = useMemo(() => {
    const t = termTest(gq)
    const by = new Map<string, Entry>()
    for (const h of items ?? []) {
      if (kind !== 'all' && h.kind !== kind) continue
      if (gq && !t(`${h.title} ${h.time} ${whenText(h.time)}`)) continue
      const key = `${h.kind}|${h.title}`
      const e = by.get(key)
      if (e) e.runs.push(h)
      else by.set(key, { key, runs: [h] })
    }
    return [...by.values()]
  }, [items, kind, gq])
  const groups = useMemo(() => {
    const out: [string, Entry[]][] = []
    for (const e of entries) {
      const g = day(e.runs[0].time)
      const last = out[out.length - 1]
      if (last?.[0] === g) last[1].push(e)
      else out.push([g, [e]])
    }
    return out
  }, [entries])
  const kinds = useMemo(() => new Set((items ?? []).map((h) => h.kind)), [items])

  const remove = async (ids?: string[]): Promise<void> => {
    if (
      !ids &&
      !(await ask({
        title: 'Delete every saved check?',
        body: `All ${(items?.length ?? 0).toLocaleString()} saved checks are deleted from this computer. This can’t be undone.`,
        confirm: 'Delete all',
        danger: true
      }))
    )
      return
    let n = 0
    if (ids) for (const id of ids) n += await window.api.history.remove(id)
    else n = await window.api.history.remove()
    toast(`Deleted ${n} saved check${n === 1 ? '' : 's'}`, 'ok')
    if (!ids || (openId && ids.includes(openId))) setState({ result: null })
    load()
  }
  const fresh = (): void => {
    if (getState().busy) return
    setState({ result: null, status: null, gq: '' })
    setText('')
    requestAnimationFrame(() => document.getElementById('check-input')?.focus())
  }

  return (
    <aside className="flex w-[320px] flex-none flex-col border-r border-line">
      <div className="flex h-12 flex-none items-center gap-2 pl-5 pr-2">
        <span className="eyebrow flex-1">Saved checks</span>
        <button
          title="Hide saved checks"
          onClick={onHide}
          className="grid h-7 w-7 place-items-center rounded-lg text-faint hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
        >
          <PanelLeftClose size={15} />
        </button>
      </div>

      <div className="flex-none space-y-2 px-3 pb-3">
        <button
          onClick={fresh}
          disabled={busy}
          className="press flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-line text-[13px] font-medium hover:border-[var(--line-2)] hover:bg-[var(--surface-2)] disabled:opacity-40"
        >
          <Plus size={15} /> New check
        </button>
        {kinds.size > 1 && (
          <div className="flex flex-wrap gap-1">
            {(
              ['all', ...(Object.keys(KL) as HistoryKind[]).filter((k) => kinds.has(k))] as const
            ).map((k) => (
              <button
                key={k}
                onClick={() => setKind(k)}
                className={clsx(
                  'h-7 rounded-lg px-2.5 text-[12px] font-medium',
                  kind === k
                    ? 'bg-[var(--surface-3)] text-[var(--text)]'
                    : 'text-muted hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
                )}
              >
                {k === 'all' ? 'All' : KL[k].label}
              </button>
            ))}
          </div>
        )}
        {gq && (
          <div className="flex items-center gap-2 px-1 text-[12px] text-muted">
            <span className="min-w-0 flex-1 truncate">
              {entries.length} {entries.length === 1 ? 'match' : 'matches'} for “{gq}”
            </span>
            <button
              onClick={() => setState({ gq: '' })}
              className="text-accent font-medium hover:underline"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {items === null ? (
          <div className="grid place-items-center py-14">
            <Spinner />
          </div>
        ) : !entries.length ? (
          <div className="px-5 py-12 text-center">
            <HistoryIcon size={22} className="mx-auto mb-2 text-faint" />
            <div className="text-[13px] font-medium">
              {items.length ? 'No saved check matches' : 'No saved checks yet'}
            </div>
            <div className="mt-1 text-[12px] text-faint">
              {items.length
                ? 'Try another search.'
                : 'Every check you run is saved here, so you can open its results again.'}
            </div>
          </div>
        ) : (
          groups.map(([g, es]) => (
            <div key={g} className="mb-2">
              <div className="px-3 pb-1 pt-2 text-[12px] font-semibold text-faint">{g}</div>
              {es.map((e) => (
                <SavedEntry key={e.key} e={e} openId={openId} onRemove={remove} />
              ))}
            </div>
          ))
        )}
      </div>

      <div className="flex flex-none items-center gap-1 border-t border-line px-2 py-2">
        <button
          onClick={() => window.api.history.folder()}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] text-muted hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
        >
          <FolderOpen size={14} /> Open folder
        </button>
        <span className="flex-1" />
        <button
          onClick={() => void remove()}
          disabled={!items?.length}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] text-muted hover:bg-bad/10 hover:text-bad disabled:opacity-40 disabled:hover:bg-transparent"
        >
          <Trash2 size={14} /> Clear all
        </button>
      </div>
    </aside>
  )
}

/** One source: its latest run, how it changed, and the earlier runs folded away. */
function SavedEntry({
  e,
  openId,
  onRemove
}: {
  e: Entry
  openId: string | null
  onRemove: (ids: string[]) => Promise<void>
}): React.JSX.Element {
  const [h, prev] = e.runs
  const older = e.runs.slice(1)
  const olderOpen = older.some((r) => r.id === openId)
  const [expanded, setExpanded] = useState(false)
  const showOlder = expanded || olderOpen
  const current = h.id === openId
  const { host, rest } = titleParts(h)
  const K = KL[h.kind]
  const open = (id: string): void => void openSaved(id)

  return (
    <div
      className={clsx(
        'group relative rounded-xl transition-colors',
        current ? 'bg-[var(--surface-2)]' : 'hover:bg-[var(--surface-2)]'
      )}
    >
      {current && (
        <span className="absolute inset-y-2.5 left-0 w-[3px] rounded-full bg-[var(--accent)]" />
      )}
      <div
        role="button"
        tabIndex={0}
        aria-current={current || undefined}
        title={safeLink(h.title)}
        onClick={() => open(h.id)}
        onKeyDown={(ev) => {
          if (ev.target === ev.currentTarget && (ev.key === 'Enter' || ev.key === ' ')) {
            ev.preventDefault()
            open(h.id)
          }
        }}
        className="cursor-default rounded-xl px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        <div className="flex items-center gap-1.5 text-[11.5px] text-faint">
          <K.icon size={12} className="flex-none" />
          <span>{K.label}</span>
          <span>·</span>
          <span className="tnum">{whenText(h.time)}</span>
          <span className="flex-1" />
          <button
            title={older.length ? `Delete all ${e.runs.length} runs` : 'Delete'}
            onClick={(ev) => {
              ev.stopPropagation()
              void onRemove(e.runs.map((r) => r.id))
            }}
            className="-my-1 grid h-6 w-6 place-items-center rounded-md opacity-0 hover:bg-bad/10 hover:text-bad focus-visible:opacity-100 group-hover:opacity-100"
          >
            <Trash2 size={13} />
          </button>
        </div>
        <div className="mt-1 truncate text-[13px]">
          <span className={current ? 'font-semibold' : 'font-medium'}>{host}</span>
          {rest && <span className="text-muted"> · {rest}</span>}
        </div>
        <div className="tnum mt-1 text-[12px] text-muted">
          <Counts ok={h.ok} bad={h.bad} kind={h.kind} />
          {prev && (
            <span className="text-faint">
              {' · '}
              {h.kind === 'xtream' || h.kind === 'stalker'
                ? h.ok === prev.ok
                  ? 'no change'
                  : h.ok
                    ? 'working again'
                    : 'stopped working'
                : changeText(h.ok, h.total, prev.ok, prev.total)}
            </span>
          )}
        </div>
      </div>

      {older.length > 0 && (
        <div className="px-1.5 pb-1.5">
          <button
            onClick={() => setExpanded(!showOlder)}
            aria-expanded={showOlder}
            className="flex h-7 w-full items-center gap-1 rounded-lg px-1.5 text-[11.5px] text-muted hover:bg-[var(--surface-3)] hover:text-[var(--text)]"
          >
            <motion.span animate={{ rotate: showOlder ? 90 : 0 }} className="grid">
              <ChevronRight size={13} />
            </motion.span>
            {older.length} earlier {older.length === 1 ? 'run' : 'runs'}
          </button>
          <AnimatePresence initial={false}>
            {showOlder && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                {older.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => open(r.id)}
                    aria-current={r.id === openId || undefined}
                    className={clsx(
                      'tnum flex h-7 w-full items-center gap-2 rounded-lg pl-6 pr-2 text-left text-[11.5px]',
                      r.id === openId
                        ? 'bg-[var(--surface-3)] font-medium text-[var(--text)]'
                        : 'text-muted hover:bg-[var(--surface-3)] hover:text-[var(--text)]'
                    )}
                  >
                    <span className="flex-1 truncate">{whenText(r.time)}</span>
                    <span className="text-faint">
                      <Counts ok={r.ok} bad={r.bad} kind={r.kind} />
                    </span>
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}

/** "39 working · 16 failed", or for an account just whether it works */
function Counts({
  ok,
  bad,
  kind
}: {
  ok: number
  bad: number
  kind: HistoryKind
}): React.ReactNode {
  if (kind === 'xtream' || kind === 'stalker') return ok ? 'Working' : 'Not working'
  return okBadText(ok, bad)
}
