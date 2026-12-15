import { AnimatePresence, motion } from 'motion/react'
import {
  AlertCircle,
  Eye,
  EyeOff,
  FileUp,
  Play,
  SlidersHorizontal,
  Square,
  Tv,
  KeyRound,
  Radio,
  ListChecks,
  Pencil,
  RotateCw
} from 'lucide-react'
import clsx from 'clsx'
import { useRef, useState } from 'react'
import { runCheck, setText, testXtreamStreams } from '../lib/actions'
import { KNAME } from '../lib/format'
import { setState, toast, useStore } from '../lib/store'
import { Button, Kbd, Seg, Spinner, Switch } from './ui'
import { spring } from '../lib/motion'
import { optsSummary, prettyLink, safeLink, whenText } from '../lib/check'

const KINDS = [
  { k: 'm3u', label: 'M3U', icon: ListChecks },
  { k: 'xt', label: 'Xtream', icon: KeyRound },
  { k: 'st', label: 'Stalker', icon: Radio }
]

export function Composer(): React.JSX.Element {
  const text = useStore((s) => s.text)
  const detected = useStore((s) => s.detected)
  const mode = useStore((s) => s.mode)
  const busy = useStore((s) => s.busy)
  const xt = useStore((s) => s.xt)
  const mac = useStore((s) => s.mac)
  const opts = useStore((s) => s.opts)
  const [showOpts, setShowOpts] = useState(false)
  const [showPw, setShowPw] = useState(false)
  const [drag, setDrag] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  // with a result on screen the box shrinks to one line; Edit (or a new check) opens it again
  const key = useStore((s) => {
    const r = s.result
    if (!r) return ''
    return r.type === 'account' ? (r.data.history ?? 'account') : (r.history ?? r.type)
  })
  const [open, setOpen] = useState(false)
  const [seen, setSeen] = useState(key)
  if (seen !== key) {
    setSeen(key)
    setOpen(false)
  }
  const compact = !!key && !open

  const links = detected.links
  const saved = useStore((s) => s.result?.saved?.time)
  let note = ''
  if (mode === 'many') {
    const c: Record<string, number> = {}
    links.forEach((l) => (c[l.kind] = (c[l.kind] ?? 0) + 1))
    note =
      `${links.length} links (` +
      Object.entries(c)
        .map(([k, n]) => `${n} ${KNAME[k]}`)
        .join(', ') +
      ')'
  } else if (detected.kind === 'xtream') note = 'Xtream account'
  else if (detected.kind === 'stalker')
    note = links[0]?.mac ? 'Stalker portal and MAC address' : 'Stalker portal, add the MAC address'
  else if (detected.kind === 'm3u') note = 'M3U playlist'
  else if (detected.kind === 'text')
    note = `Pasted playlist, ${(text.match(/^#EXTINF/gm) ?? []).length.toLocaleString()} entries`
  // the options only change how playlists are checked
  const streamy = mode === 'm3u' || mode === ''
  const goLabel = {
    m3u: 'Check streams',
    xt: 'Get account info',
    st: 'Check portal',
    many: `Check ${links.length} links`,
    '': 'Check'
  }[mode]

  const KindIcon = KINDS.find((k) => k.k === mode)?.icon ?? ListChecks
  const full =
    mode === 'xt'
      ? `${xt.server.replace(/\/$/, '')}/get.php?username=${xt.user}`
      : (text.trim().split('\n')[0] ?? '')
  const link =
    mode === 'many'
      ? { host: `${links.length} links`, rest: '' }
      : detected.kind === 'text'
        ? { host: 'Pasted playlist', rest: '' }
        : prettyLink(full)
  const edit = (): void => {
    setOpen(true)
    setTimeout(() => document.getElementById('check-input')?.focus(), 60)
  }

  const readFile = (f: File): void => {
    f.text().then((t) => {
      setText(t)
      toast(`Loaded ${f.name}`)
    })
  }

  return (
    <motion.section
      layout
      transition={spring}
      className={clsx(
        'glass glow-border ring-focus relative rounded-2xl p-1.5',
        busy && 'busy',
        drag && 'ring-2 ring-[var(--accent)]'
      )}
      onDragEnter={(e) => (e.preventDefault(), setDrag(true))}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDrag(false)
        const f = e.dataTransfer.files[0]
        if (f) readFile(f)
      }}
    >
      {compact ? (
        <motion.div
          key="compact"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex items-center gap-3 py-1 pl-2.5 pr-1"
        >
          <span className="text-accent grid h-10 w-10 flex-none place-items-center rounded-xl bg-[var(--accent-soft)]">
            <KindIcon size={17} />
          </span>
          <button
            onClick={edit}
            title={
              mode === 'many' || detected.kind === 'text' ? 'Edit what to check' : safeLink(full)
            }
            className="min-w-0 flex-1 text-left"
          >
            <div className="truncate text-[13.5px]">
              {link.host || 'Saved check'}
              {link.rest && <span className="text-muted"> · {link.rest}</span>}
            </div>
            <div className="truncate text-[12px] text-muted">
              {saved ? `Saved check · ${whenText(saved)}` : note}
            </div>
          </button>
          <Button variant="ghost" icon={<Pencil size={14} />} onClick={edit}>
            Edit
          </Button>
          <Button
            variant="primary"
            onClick={() => void runCheck()}
            disabled={busy || !mode}
            icon={
              busy ? <Spinner className="border-white/40 border-t-white" /> : <RotateCw size={15} />
            }
          >
            {busy ? 'Checking…' : 'Check again'}
          </Button>
        </motion.div>
      ) : (
        <>
          <div className="px-5 pb-2 pt-4">
            <h1 className="text-[22px] font-semibold tracking-tight">Check links</h1>
            <p className="mt-1 text-[13px] text-muted">
              M3U links, Xtream links, Stalker portals with MAC addresses, or playlist text. One per
              line.
            </p>
          </div>
          <div className="relative px-3">
            <textarea
              id="check-input"
              aria-label="Links to check"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault()
                  void runCheck()
                }
              }}
              spellCheck={false}
              rows={3}
              placeholder={
                'For example:\nhttp://example.com/get.php?username=…&password=…\nhttp://portal.example.com/c/  00:1A:79:12:34:56'
              }
              // the example reads as an example: plain type and lighter than anything typed
              className="field mono block max-h-[260px] min-h-[96px] w-full resize-y px-4 py-3 text-[13px] leading-relaxed placeholder:font-sans placeholder:text-[var(--faint)] placeholder:opacity-70"
            />
            <AnimatePresence>
              {drag && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="pointer-events-none absolute inset-0 mx-3 grid place-items-center rounded-xl border-2 border-dashed border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]"
                >
                  Drop your .m3u file
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* detected links */}
          <AnimatePresence initial={false}>
            {mode === 'many' && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <div className="flex flex-wrap gap-1.5 px-4 pt-3">
                  {links.slice(0, 8).map((l, i) => (
                    <motion.span
                      key={l.line + i}
                      initial={{ opacity: 0, scale: 0.85 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ ...spring, delay: i * 0.03 }}
                      className="inline-flex max-w-[300px] items-center gap-1.5 rounded-full border border-line bg-panel2 py-0.5 pl-1 pr-2.5 text-[11.5px]"
                    >
                      <span className="rounded-full bg-[var(--accent-soft)] px-1.5 text-[11px] font-semibold text-[var(--accent)]">
                        {KNAME[l.kind]}
                      </span>
                      <span className="mono truncate text-muted">
                        {l.mac || l.url.replace(l.pass ?? '\u0000', '•••')}
                      </span>
                    </motion.span>
                  ))}
                  {links.length > 8 && (
                    <span className="rounded-full border border-line px-2.5 py-0.5 text-[11.5px] text-muted">
                      +{links.length - 8} more
                    </span>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Xtream / Stalker fields */}
          <AnimatePresence initial={false}>
            {(mode === 'xt' || mode === 'st') && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <div className="grid gap-3 px-4 pt-3 sm:grid-cols-3">
                  {mode === 'xt' ? (
                    <>
                      <Field
                        label="Server"
                        value={xt.server}
                        onChange={(v) => setState({ xt: { ...xt, server: v } })}
                        placeholder="http://host:port"
                      />
                      <Field
                        label="Username"
                        value={xt.user}
                        onChange={(v) => setState({ xt: { ...xt, user: v } })}
                      />
                      <div className="relative">
                        <Field
                          label="Password"
                          value={xt.pass}
                          type={showPw ? 'text' : 'password'}
                          onChange={(v) => setState({ xt: { ...xt, pass: v } })}
                        />
                        <button
                          className="absolute bottom-2 right-2 grid h-7 w-7 place-items-center rounded-lg text-muted hover:text-[var(--text)]"
                          onClick={() => setShowPw(!showPw)}
                        >
                          {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>
                    </>
                  ) : (
                    <Field
                      label="MAC address"
                      value={mac}
                      onChange={(v) => setState({ mac: v })}
                      placeholder="00:1A:79:XX:XX:XX"
                      mono
                    />
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* options */}
          <AnimatePresence initial={false}>
            {showOpts && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <div className="mx-3 mt-3 grid gap-5 rounded-xl border border-line bg-panel2 p-4 sm:grid-cols-4">
                  <Range
                    label="Parallel checks"
                    value={opts.workers}
                    min={1}
                    max={64}
                    onChange={(v) => setState({ opts: { ...opts, workers: v } })}
                  />
                  <Range
                    label="Timeout per stream"
                    suffix="s"
                    value={opts.timeout}
                    min={2}
                    max={60}
                    onChange={(v) => setState({ opts: { ...opts, timeout: v } })}
                  />
                  <div>
                    <div className="mb-2 text-[12px] font-medium text-muted">Test at most</div>
                    <Seg
                      label="Test at most"
                      size="sm"
                      value={String(opts.limit)}
                      onChange={(v) => setState({ opts: { ...opts, limit: +v } })}
                      options={[
                        { v: '0', label: 'All' },
                        { v: '100', label: '100' },
                        { v: '500', label: '500' },
                        { v: '2000', label: '2k' }
                      ]}
                    />
                  </div>
                  <div>
                    <div className="mb-2 text-[12px] font-medium text-muted">Content</div>
                    <Switch
                      checked={opts.liveOnly}
                      onChange={(v) => setState({ opts: { ...opts, liveOnly: v } })}
                      label="Live TV only"
                    />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={note}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.12 }}
                className="flex min-w-0 items-center gap-1.5 text-[12.5px]"
              >
                {note ? (
                  <>
                    <KindIcon size={14} className="flex-none text-muted" />
                    <span className="text-muted">Detected:</span>
                    <span className="truncate font-medium">{note}</span>
                  </>
                ) : (
                  <span className="text-faint">Paste a link, or drop a playlist file</span>
                )}
              </motion.span>
            </AnimatePresence>
            <div className="ml-auto flex items-center gap-1.5">
              <Button
                variant="ghost"
                icon={<SlidersHorizontal size={15} />}
                onClick={() => setShowOpts(!showOpts)}
                aria-expanded={showOpts}
                title={streamy ? undefined : 'Options for checking playlists'}
                className={clsx(showOpts && 'bg-[var(--surface-2)]')}
              >
                Options
                {streamy && (
                  <span className="tnum hidden font-normal text-muted xl:inline">
                    {optsSummary(opts)}
                  </span>
                )}
              </Button>
              <Button
                variant="ghost"
                icon={<FileUp size={15} />}
                onClick={() => fileRef.current?.click()}
              >
                Open file
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept=".m3u,.m3u8,.txt"
                hidden
                onChange={(e) => e.target.files?.[0] && readFile(e.target.files[0])}
              />
              {mode === 'xt' && (
                <Button icon={<Tv size={15} />} onClick={testXtreamStreams} disabled={busy}>
                  Test live streams
                </Button>
              )}
              <Button
                variant="primary"
                onClick={() => void runCheck()}
                disabled={busy}
                icon={
                  busy ? (
                    <Spinner className="border-white/40 border-t-white" />
                  ) : (
                    <Play size={15} fill="white" />
                  )
                }
              >
                {goLabel}
                <Kbd>Ctrl ↵</Kbd>
              </Button>
            </div>
          </div>
        </>
      )}
    </motion.section>
  )
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  mono
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  type?: string
  mono?: boolean
}): React.JSX.Element {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12px] font-medium text-muted">{label}</span>
      <input
        value={value}
        type={type}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
        className={clsx('field h-10 w-full px-3 text-[13px]', mono && 'mono')}
      />
    </label>
  )
}

export function Range({
  label,
  value,
  min,
  max,
  suffix = '',
  onChange
}: {
  label: string
  value: number
  min: number
  max: number
  suffix?: string
  onChange: (v: number) => void
}): React.JSX.Element {
  return (
    <label className="block">
      <span className="mb-2 flex justify-between text-[12px] font-medium text-muted">
        {label}
        <b className="tnum text-[var(--text)]">
          {value}
          {suffix}
        </b>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(+e.target.value)}
        className="w-full accent-[var(--accent)]"
      />
    </label>
  )
}

/** Status line under the composer: progress, errors and a Stop button. */
export function StatusLine(): React.JSX.Element {
  const status = useStore((s) => s.status)
  return (
    <AnimatePresence>
      {status && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          className={clsx(
            'mt-4 flex items-center gap-3 px-2 text-[13px]',
            status.error ? 'text-bad' : 'text-muted'
          )}
        >
          {status.error ? <AlertCircle size={16} /> : <Spinner />}
          <span>{status.text}</span>
          {status.stop && (
            <Button size="sm" variant="ghost" icon={<Square size={12} />} onClick={status.stop}>
              Stop
            </Button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
