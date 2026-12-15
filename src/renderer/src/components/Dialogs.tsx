import { motion } from 'motion/react'
import { Copy, Download, Link2, ListMusic } from 'lucide-react'
import clsx from 'clsx'
import { useMemo, useState } from 'react'
import type { CatKind, LinkResult, PlaylistResult } from '../../../shared/types'
import {
  CAT_KINDS,
  CAT_LABEL,
  PRESETS,
  catKinds,
  copyText,
  fmt,
  termTest,
  type CopyFilter,
  type CopyOptions
} from '../lib/format'
import { copy, getState, setState, toast, useStore } from '../lib/store'
import { ordered, SORTS } from '../lib/batchRows'
import { Button, Check, Modal, ModalHeader, Seg, Spinner } from './ui'
import { useDebounced } from '../lib/hooks'

const OPT_LABEL: [keyof CopyOptions, string][] = [
  ['header', 'Heading with date and totals'],
  ['status', 'Status'],
  ['link', 'Link'],
  ['mac', 'MAC address'],
  ['expiry', 'Expiry and days left'],
  ['counts', 'Channel / movie / series counts'],
  ['conn', 'Connections'],
  ['details', 'Other details'],
  ['catsum', 'Category totals'],
  ['catnames', 'Category names'],
  ['catcounts', 'Item count per category']
]

/** Copy dialog: preset, what to include, category filter and sort, live preview. */
export function CopyDialog(): React.JSX.Element {
  const d = useStore((s) => s.dialog)
  const r = useStore((s) => s.result)
  const open = d?.type === 'copy'
  const close = (): void => setState({ dialog: null })
  const [preset, setPreset] = useState(localStorage.getItem('copyPreset') ?? 'full')
  const [o, setO] = useState<CopyOptions>(PRESETS[preset]?.o ?? PRESETS.full.o)
  const [f, setF] = useState<CopyFilter>({
    q: '',
    kinds: { Live: true, VOD: true, Series: true },
    onlyHits: true,
    catsort: 'server'
  })
  const [sort, setSort] = useState('')
  const fq = useDebounced(f.q)

  // each time it opens, start from the search and sort on screen
  const [wasOpen, setWasOpen] = useState(false)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setF((p) => ({ ...p, q: getState().gq }))
      setSort(`${getState().sort.k}:${getState().sort.d}`)
    }
  }

  const list: LinkResult[] = useMemo(() => {
    if (!open) return []
    if (d.list !== 'batch') return d.list
    if (r?.type !== 'batch') return []
    const [k, dd] = sort.split(':')
    return ordered(r.results, r.links, getState().tab, { k: k as never, d: +dd }, '')
      .map((x) => x.x)
      .filter(Boolean) as LinkResult[]
  }, [open, d, r, sort])
  const scope =
    open && d.list === 'batch'
      ? { all: '', ok: 'working only', bad: 'not working only' }[getState().tab]
      : ''
  const out = useMemo(() => copyText(list, o, { ...f, q: fq }, scope), [list, o, f, fq, scope])
  const hasCats = list.some((x) => catKinds(x.categories).length)
  const pick = (k: string): void => {
    setPreset(k)
    setO(PRESETS[k].o)
    localStorage.setItem('copyPreset', k)
  }

  return (
    <Modal open={open} onClose={close} width={1060}>
      {open && (
        <>
          <ModalHeader
            title={d.title}
            sub={`${out.count} account${out.count === 1 ? '' : 's'} · ${fmt(out.text.length)} characters`}
            onClose={close}
          />
          <div className="grid min-h-0 flex-1 grid-cols-[340px_1fr] overflow-hidden">
            <div className="space-y-5 overflow-auto border-r border-line px-5 py-4">
              <div>
                <Label>Format</Label>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(PRESETS).map(([k, p]) => (
                    <button
                      key={k}
                      onClick={() => pick(k)}
                      className={clsx(
                        'rounded-lg border px-2.5 py-1.5 text-[12.5px] font-medium transition-colors',
                        preset === k
                          ? 'border-[var(--accent)]/60 bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-line hover:border-[var(--line-2)]'
                      )}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <Label>Layout</Label>
                <Seg
                  label="Layout"
                  full
                  size="sm"
                  value={o.layout}
                  onChange={(v) => setO({ ...o, layout: v })}
                  options={[
                    { v: 'block', label: 'Blocks' },
                    { v: 'line', label: 'One line' },
                    { v: 'md', label: 'Table' }
                  ]}
                />
              </div>
              <div>
                <Label>Include</Label>
                <div className="space-y-0.5">
                  {OPT_LABEL.filter(([k]) => hasCats || !k.startsWith('cat')).map(([k, label]) => (
                    <Check
                      key={k}
                      checked={!!o[k]}
                      onChange={(v) => setO({ ...o, [k]: v })}
                      label={label}
                    />
                  ))}
                </div>
              </div>
              {d.list === 'batch' && (
                <div>
                  <Label>Order</Label>
                  <select
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                    className="field h-9 w-full cursor-pointer px-3 text-[13px]"
                  >
                    {SORTS.map((s) => (
                      <option key={s.v} value={s.v}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {hasCats && (
                <div className="space-y-2">
                  <Label>Categories</Label>
                  <input
                    value={f.q}
                    onChange={(e) => setF({ ...f, q: e.target.value })}
                    placeholder="Keywords: nba, us|, -adult"
                    className="field h-9 w-full px-3 text-[13px]"
                  />
                  <div className="flex gap-1.5">
                    {CAT_KINDS.map((k) => (
                      <button
                        key={k}
                        onClick={() => setF({ ...f, kinds: { ...f.kinds, [k]: !f.kinds[k] } })}
                        className={clsx(
                          'flex-1 rounded-lg border px-2 py-1.5 text-[12px] font-medium',
                          f.kinds[k]
                            ? 'border-[var(--accent)]/60 bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-line text-faint'
                        )}
                      >
                        {CAT_LABEL[k]}
                      </button>
                    ))}
                  </div>
                  <Seg
                    label="Category order"
                    full
                    size="sm"
                    value={f.catsort}
                    onChange={(v) => setF({ ...f, catsort: v })}
                    options={[
                      { v: 'server', label: 'Server order' },
                      { v: 'az', label: 'A–Z' },
                      { v: 'items', label: 'Most items' }
                    ]}
                  />
                  {f.q.trim() && (
                    <Check
                      checked={f.onlyHits}
                      onChange={(v) => setF({ ...f, onlyHits: v })}
                      label="Only accounts with a match"
                    />
                  )}
                </div>
              )}
            </div>
            <div className="flex min-h-0 flex-col p-4">
              <pre className="mono min-h-0 flex-1 overflow-auto whitespace-pre-wrap rounded-xl border border-line bg-panel2 p-4 text-[12px] leading-relaxed">
                {out.text || 'Nothing to copy with these settings.'}
              </pre>
              <div className="mt-3 flex items-center justify-end gap-2">
                <Button
                  variant="ghost"
                  icon={<Download size={14} />}
                  disabled={!out.text}
                  onClick={async () => {
                    const s = await window.api.saveFile(
                      `iptv-check.${o.layout === 'md' ? 'md' : 'txt'}`,
                      out.text
                    )
                    if (s.saved) toast(`Saved ${s.saved}`, 'ok')
                  }}
                >
                  Save as file
                </Button>
                <Button
                  variant="primary"
                  icon={<Copy size={14} />}
                  disabled={!out.text}
                  onClick={() =>
                    copy(out.text, `Copied ${out.count} account${out.count === 1 ? '' : 's'}`).then(
                      close
                    )
                  }
                >
                  Copy
                </Button>
              </div>
            </div>
          </div>
        </>
      )}
    </Modal>
  )
}

const Label = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <div className="mb-2 text-[12px] font-semibold text-faint">{children}</div>
)

/** Choose categories from an Xtream or Stalker account and build an .m3u from them. */
export function PlaylistDialog(): React.JSX.Element {
  const d = useStore((s) => s.dialog)
  const open = d?.type === 'playlist'
  const acct = open ? d.acct : null
  const close = (): void => setState({ dialog: null })
  const kinds = catKinds(acct?.categories)
  const [kind, setKind] = useState<CatKind>('Live')
  const [sel, setSel] = useState<Partial<Record<CatKind, Set<string>>>>({})
  const [q0, setQ] = useState('')
  const q = useDebounced(q0)
  const [fmtT, setFmt] = useState<'ts' | 'm3u8'>('ts')
  const [mode, setMode] = useState<'proxy' | 'direct'>('direct')
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<PlaylistResult | null>(null)

  // a new account starts with a fresh choice
  const [seen, setSeen] = useState<typeof acct>(null)
  if (acct !== seen) {
    setSeen(acct)
    if (acct) {
      const all: Partial<Record<CatKind, Set<string>>> = {}
      // live channels selected by default; movies and series opt-in
      for (const k of catKinds(acct.categories))
        all[k] = new Set(k === 'Live' ? acct.categories![k]!.map((c) => c[0]) : [])
      setSel(all)
      setKind(catKinds(acct.categories)[0] ?? 'Live')
      setRes(null)
      setQ('')
    }
  }

  const cur = kinds.includes(kind) ? kind : kinds[0]
  const match = termTest(q)
  const shown = (acct?.categories?.[cur] ?? []).filter(([n]) => match(n))
  const set = sel[cur] ?? new Set<string>()
  const toggle = (names: string[], on: boolean): void => {
    const n = new Set(set)
    names.forEach((x) => (on ? n.add(x) : n.delete(x)))
    setSel({ ...sel, [cur]: n })
  }
  const total = kinds.reduce((n, k) => n + (sel[k]?.size ?? 0), 0)
  const items = kinds.reduce(
    (n, k) =>
      n +
      acct!.categories![k]!.filter(([c]) => sel[k]?.has(c)).reduce((m, [, c]) => m + (c ?? 0), 0),
    0
  )

  const build = async (): Promise<void> => {
    if (!acct) return
    setBusy(true)
    setRes(null)
    const picked = kinds.filter((k) => sel[k]?.size)
    const categories: Partial<Record<CatKind, string[] | null>> = {}
    for (const k of picked)
      categories[k] = sel[k]!.size === acct.categories![k]!.length ? null : [...sel[k]!]
    const out = await window.api.playlist.build({
      line: acct.line,
      kinds: picked,
      categories,
      fmt: fmtT,
      mode
    })
    setBusy(false)
    if (out.error) toast(out.error, 'bad')
    setRes(out)
  }

  return (
    <Modal open={open} onClose={close} width={860}>
      {acct && (
        <>
          <ModalHeader
            title={
              <span className="inline-flex items-center gap-2">
                <ListMusic size={18} className="text-[var(--accent)]" /> Build a playlist
              </span>
            }
            sub={acct.url}
            onClose={close}
          />
          {!kinds.length ? (
            <div className="p-10 text-center text-muted">This account reported no categories.</div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden px-6 py-5">
              <div className="flex flex-wrap items-center gap-2">
                <Seg
                  label="Category type"
                  value={cur}
                  onChange={setKind}
                  options={kinds.map((k) => ({
                    v: k,
                    label: `${CAT_LABEL[k]} ${sel[k]?.size ?? 0}/${acct.categories![k]!.length}`
                  }))}
                />
                <div className="flex-1" />
                <input
                  value={q0}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Filter categories"
                  aria-label="Filter categories"
                  className="field h-9 w-[220px] px-3 text-[13px]"
                />
                <Button
                  size="sm"
                  onClick={() =>
                    toggle(
                      shown.map((c) => c[0]),
                      true
                    )
                  }
                >
                  Select {q ? 'shown' : 'all'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    toggle(
                      shown.map((c) => c[0]),
                      false
                    )
                  }
                >
                  Clear
                </Button>
              </div>
              <div className="grid min-h-[200px] flex-1 auto-rows-min grid-cols-2 gap-1 overflow-auto rounded-xl border border-line bg-panel2 p-2 md:grid-cols-3">
                {shown.map(([n, c]) => (
                  <label
                    key={n}
                    className={clsx(
                      'flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] transition-colors',
                      set.has(n) ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--line)]'
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={set.has(n)}
                      onChange={(e) => toggle([n], e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    <span className="min-w-0 flex-1 truncate">{n}</span>
                    {c !== null && <span className="tnum text-[11px] text-faint">{fmt(c)}</span>}
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Seg
                  label="Stream format"
                  size="sm"
                  value={fmtT}
                  onChange={setFmt}
                  options={[
                    { v: 'ts', label: 'MPEG-TS' },
                    { v: 'm3u8', label: 'HLS' }
                  ]}
                />
                {acct.kind === 'stalker' && (
                  <Seg
                    label="Stalker links"
                    size="sm"
                    value={mode}
                    onChange={setMode}
                    options={[
                      {
                        v: 'direct',
                        label: 'Direct links',
                        title: 'Links from the portal; may expire'
                      },
                      {
                        v: 'proxy',
                        label: 'Through this PC',
                        title: 'Always-fresh links while the app is open'
                      }
                    ]}
                  />
                )}
                <div className="flex-1 text-right text-[12.5px] text-muted">
                  {total} categor{total === 1 ? 'y' : 'ies'}
                  {items ? ` · about ${fmt(items)} items` : ''}
                </div>
                <Button
                  variant="primary"
                  disabled={!total || busy}
                  icon={busy ? <Spinner /> : <ListMusic size={15} />}
                  onClick={build}
                >
                  {busy ? 'Building…' : 'Build'}
                </Button>
              </div>
              {res && !res.error && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-xl border border-ok/30 bg-ok/8 p-4"
                >
                  <div className="text-[13.5px] font-semibold">
                    Playlist ready · {fmt(res.count)} streams
                  </div>
                  {res.note && <div className="mt-1 text-[12.5px] text-muted">{res.note}</div>}
                  <div className="mono mt-2 truncate text-[12px] text-muted">{res.url}</div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      icon={<Link2 size={13} />}
                      onClick={() =>
                        copy(res.url!, 'Playlist link copied. It works while the app is open')
                      }
                    >
                      Copy link
                    </Button>
                    {res.text && (
                      <Button
                        size="sm"
                        icon={<Copy size={13} />}
                        onClick={() => copy(res.text!, 'Playlist copied')}
                      >
                        Copy playlist
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="primary"
                      icon={<Download size={13} />}
                      onClick={async () => {
                        const text = res.text || (await fetch(res.url!).then((x) => x.text()))
                        const s = await window.api.saveFile(
                          res.filename ?? 'playlist.m3u',
                          text ?? ''
                        )
                        if (s.saved) toast(`Saved ${s.saved}`, 'ok')
                      }}
                    >
                      Save .m3u
                    </Button>
                  </div>
                </motion.div>
              )}
            </div>
          )}
        </>
      )}
    </Modal>
  )
}
