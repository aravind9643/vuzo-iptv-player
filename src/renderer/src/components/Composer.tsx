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
  ListChecks
} from 'lucide-react'
import clsx from 'clsx'
import { useRef, useState } from 'react'
import { runCheck, setText, testXtreamStreams } from '../lib/actions'
import { KNAME } from '../lib/format'
import { setState, toast, useStore } from '../lib/store'
import { Button, Kbd, Seg, Spinner, Switch, spring } from './ui'

const KINDS = [
  { k: 'm3u', label: 'M3U', icon: ListChecks },
  { k: 'xt', label: 'Xtream', icon: KeyRound },
  { k: 'st', label: 'Stalker', icon: Radio }
]
const KIND_OF: Record<string, string> = { m3u: 'm3u', xtream: 'xt', stalker: 'st' }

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

  const links = detected.links
  const on = (k: string): boolean =>
    mode === 'many' ? links.some((l) => KIND_OF[l.kind] === k) : mode === k
  let note = 'Waiting for input'
  if (mode === 'many') {
    const c: Record<string, number> = {}
    links.forEach((l) => (c[l.kind] = (c[l.kind] ?? 0) + 1))
    note =
      `${links.length} links — ` +
      Object.entries(c)
        .map(([k, n]) => `${n} ${KNAME[k]}`)
        .join(', ')
  } else if (detected.kind === 'xtream') note = 'Xtream account detected'
  else if (detected.kind === 'stalker')
    note = links[0]?.mac ? 'Stalker portal + MAC detected' : 'Stalker portal — add the MAC address'
  else if (detected.kind === 'm3u') note = 'M3U playlist link'
  else if (detected.kind === 'text')
    note = `Pasted playlist — ${(text.match(/^#EXTINF/gm) ?? []).length.toLocaleString()} entries`
  const goLabel = {
    m3u: 'Check streams',
    xt: 'Get account info',
    st: 'Check portal',
    many: `Check ${links.length} links`,
    '': 'Check'
  }[mode]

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
        'glass glow-border ring-focus relative rounded-[22px] p-1.5',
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
      <div className="px-5 pb-2 pt-4">
        <h1 className="text-[22px] font-semibold tracking-tight">
          What do you want to <span className="grad-text">check</span>?
        </h1>
        <p className="mt-1 text-[13px] text-muted">
          An M3U link, an Xtream link, a Stalker portal with MAC addresses, playlist text — or many
          of them, one per line.
        </p>
      </div>
      <div className="relative px-3">
        <textarea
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
            'http://example.com/get.php?username=…&password=…\nhttp://portal.example.com/c/\n00:1A:79:12:34:56'
          }
          className="field mono block max-h-[260px] min-h-[96px] w-full resize-y px-4 py-3 text-[13px] leading-relaxed placeholder:text-[var(--faint)]"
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
                  <span className="rounded-full bg-[var(--accent-soft)] px-1.5 text-[10px] font-bold uppercase text-[var(--accent)]">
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
            <div className="mx-3 mt-3 grid gap-5 rounded-2xl border border-line bg-panel2 p-4 sm:grid-cols-4">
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
        <div className="flex items-center gap-1.5">
          {KINDS.map(({ k, label, icon: Icon }) => (
            <motion.span
              key={k}
              animate={{ scale: on(k) ? 1 : 0.96 }}
              className={clsx(
                'inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-bold uppercase tracking-wide transition-colors',
                on(k)
                  ? 'border-transparent bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-line text-faint'
              )}
            >
              <Icon size={11} />
              {label}
            </motion.span>
          ))}
          <AnimatePresence mode="wait">
            <motion.span
              key={note}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0 }}
              className="ml-1.5 text-[12.5px] text-muted"
            >
              {note}
            </motion.span>
          </AnimatePresence>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <Button
            variant="ghost"
            icon={<SlidersHorizontal size={15} />}
            onClick={() => setShowOpts(!showOpts)}
            className={clsx(showOpts && 'bg-[var(--accent-soft)] text-[var(--accent)]')}
          >
            Options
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

function Range({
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
