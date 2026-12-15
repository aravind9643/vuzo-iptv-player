import { motion } from 'motion/react'
import { Activity, AlertTriangle, Globe, Pencil, Play, Plus, RefreshCw, Trash2 } from 'lucide-react'
import clsx from 'clsx'
import { useEffect, useState } from 'react'
import { Button, Spinner } from '../components/ui'
import {
  cancelOpening,
  dismissOpening,
  removeSource,
  openSource,
  player,
  usePlayer,
  type Opening,
  type Saved
} from '../lib/player'
import { checkPlaylist, useHealth } from '../lib/health'
import { PlaylistHealthStat } from './Health'
import { ago, describeSource, kindLabel, kindOrSource, unit } from './kinds'
import { sourceHint } from '../../../shared/playlistName'
import { ADD_TYPES, isUrl, origin, withScheme, xtreamSource } from './addSources'
import { detect } from '../../../shared/detect'
import { go } from './nav'
import { Logo, PlaylistMark } from './Shell'
import { SAMPLE, SAMPLE_NAME } from './sample'

/** No playlist open: first-run welcome, or the saved playlists to pick from. */
export function Welcome(): React.JSX.Element {
  const sources = usePlayer((s) => s.sources)
  const loading = usePlayer((s) => s.loading)
  const error = usePlayer((s) => s.error)
  const opening = usePlayer((s) => !!s.opening)
  if (sources.length || opening) return <Playlists />
  return (
    <div className="page-in relative h-full overflow-y-auto">
      <div className="relative mx-auto max-w-[920px] px-8 pb-16 pt-[9vh]">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="text-center"
        >
          <div className="grad-accent mx-auto mb-7 grid h-[76px] w-[76px] place-items-center rounded-[24px]">
            <Logo size={34} />
          </div>
          <h1 className="display text-[clamp(32px,4vw,46px)] font-bold leading-[1.05]">
            Add a playlist
          </h1>
          <p className="mx-auto mt-4 max-w-[560px] text-[15px] leading-relaxed text-muted">
            An M3U link, an Xtream Codes login or a Stalker portal.
          </p>
        </motion.div>

        {loading && (
          <div className="mt-10 flex items-center justify-center gap-2 text-[13px] text-muted">
            <Spinner /> Opening playlist…
          </div>
        )}
        {error && !loading && <ErrorBox error={error} />}

        <LinkBox />
        <div className="mx-auto mt-6 flex max-w-[640px] flex-wrap items-center justify-center gap-2">
          <span className="mr-1 text-[12.5px] text-muted">Or add</span>
          {ADD_TYPES.filter((t) => t.step !== 'link').map((t, n) => (
            <motion.button
              key={t.step}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 + n * 0.04 }}
              title={t.sub}
              onClick={() =>
                player.set({
                  adding:
                    t.step === 'file' || t.step === 'text'
                      ? { kind: 'm3u', mode: t.step }
                      : { kind: t.step as Saved['kind'] }
                })
              }
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-line px-3 text-[13px] text-muted hover:border-[var(--line-2)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            >
              <t.icon size={15} /> {t.label}
            </motion.button>
          ))}
        </div>
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
          className="mx-auto mt-10 flex max-w-[640px] items-center gap-4 rounded-2xl border border-dashed border-[var(--line-2)] px-5 py-4"
        >
          <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-[var(--accent-soft)] text-accent">
            <Play size={17} fill="currentColor" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13.5px] font-semibold">No playlist yet?</span>
            <span className="block text-[12.5px] text-muted">
              Try the app with four free test streams, and remove them whenever you like.
            </span>
          </span>
          <Button onClick={() => void openSource(SAMPLE, false, SAMPLE_NAME)}>Try it</Button>
        </motion.div>
        <p className="mt-8 text-center text-[12px] text-faint">
          To test links without adding them, use the{' '}
          <button onClick={() => go('check')} className="text-accent hover:underline">
            link checker
          </button>
          .
        </p>
      </div>
    </div>
  )
}

/** The link box of the welcome page: a complete link is added at once, anything else opens the dialog. */
function LinkBox(): React.JSX.Element {
  const [link, setLink] = useState('')
  const add = (): void => {
    const url = withScheme(link)
    const d = isUrl(url) ? detect(url) : null
    const source = !d
      ? ''
      : d.kind === 'xtream'
        ? d.user && d.pass
          ? xtreamSource(origin(d.url), d.user, d.pass)
          : ''
        : d.kind === 'stalker'
          ? d.mac
            ? `${d.url} ${d.mac}`
            : ''
          : url
    if (source) void openSource(source)
    else player.set({ adding: { link } })
  }
  return (
    <motion.form
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.12, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      onSubmit={(e) => (e.preventDefault(), add())}
      className="field mx-auto mt-10 flex max-w-[640px] items-center gap-2 rounded-2xl p-1.5 pl-4"
    >
      <Globe size={17} className="flex-none text-faint" />
      <input
        value={link}
        onChange={(e) => setLink(e.target.value)}
        autoFocus
        spellCheck={false}
        placeholder="Paste a playlist link from your provider"
        className="h-11 min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-faint"
      />
      <Button type="submit" variant="primary" disabled={!link.trim()}>
        Add playlist
      </Button>
    </motion.form>
  )
}

function ErrorBox({ error }: { error: string }): React.JSX.Element {
  return (
    <div className="mx-auto mt-8 flex max-w-[620px] items-start gap-3 rounded-2xl bg-bad/10 px-4 py-3 text-[13px] text-bad ring-1 ring-bad/30">
      <AlertTriangle size={16} className="mt-0.5 flex-none" />
      <span className="min-w-0 break-words">{error}</span>
    </div>
  )
}

function PendingCard({ p }: { p: Opening }): React.JSX.Element {
  const { kind, name } = describeSource(p.source, p.title)
  const [secs, setSecs] = useState(0)
  useEffect(() => {
    if (p.error) return
    const t = setInterval(() => setSecs(Math.floor((Date.now() - p.at) / 1000)), 1000)
    return () => clearInterval(t)
  }, [p.at, p.error])
  const pct = p.progress?.pct ?? 0
  const step = p.progress?.steps.find((s) => s.state === 'run') ?? p.progress?.steps.at(-1)
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={clsx(
        'relative overflow-hidden rounded-2xl border bg-[var(--surface)] p-5',
        p.error ? 'border-bad/40' : 'border-[var(--accent-line)]'
      )}
    >
      <div className="relative flex items-start gap-3.5">
        <span
          className={clsx(
            'grid h-12 w-12 flex-none place-items-center rounded-xl',
            p.error ? 'bg-bad/10 text-bad' : 'text-accent bg-[var(--accent-soft)]'
          )}
        >
          {p.error ? <AlertTriangle size={19} /> : <RefreshCw size={19} className="animate-spin" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold">{name}</div>
          <div className="truncate text-[12px] text-faint">{kindLabel(kind)}</div>
        </div>
        <span
          className={clsx(
            'tnum rounded-full px-2 py-0.5 text-[10.5px] font-semibold',
            p.error ? 'bg-bad/10 text-bad' : 'text-accent bg-[var(--accent-soft)]'
          )}
        >
          {p.error ? 'Failed' : `${pct}%`}
        </span>
      </div>
      {p.error ? (
        <p className="relative mt-4 line-clamp-3 break-words text-[12.5px] leading-snug text-bad">
          {p.error}
        </p>
      ) : (
        <div className="relative mt-4">
          <div className="flex justify-between gap-3 text-[12.5px]">
            <span className="truncate text-muted">{step?.label ?? 'Starting'}…</span>
            <span className="tnum flex-none text-faint">{step?.detail ?? `${secs} s`}</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--surface-3)]">
            <div
              className="grad-accent h-full rounded-full transition-[width] duration-300"
              style={{ width: `${Math.max(3, pct)}%` }}
            />
          </div>
        </div>
      )}
      <div className="relative mt-5 flex items-center gap-1.5">
        {p.error ? (
          <>
            <Button
              size="sm"
              variant="primary"
              icon={<RefreshCw size={13} />}
              onClick={() => void openSource(p.source, false, p.title, true)}
            >
              Try again
            </Button>
            <Button size="sm" variant="ghost" onClick={dismissOpening}>
              Dismiss
            </Button>
          </>
        ) : (
          <>
            <Button size="sm" onClick={() => player.set({ opening: { ...p, popup: true } })}>
              Show progress
            </Button>
            <Button size="sm" variant="ghost" onClick={cancelOpening}>
              Cancel
            </Button>
          </>
        )}
      </div>
    </motion.div>
  )
}

/** Saved playlists as cards: open, reload, edit, remove. */
export function Playlists(): React.JSX.Element {
  const sources = usePlayer((s) => s.sources)
  const source = usePlayer((s) => s.source)
  const loading = usePlayer((s) => s.loading)
  const error = usePlayer((s) => s.error)
  const lib = usePlayer((s) => s.lib)
  const job = useHealth((s) => s.job)
  const opening = usePlayer((s) => s.opening)
  // a new playlist is only saved once it has loaded: until then it gets a card of its own
  const pending = opening && !sources.some((s) => s.source === opening.source) ? opening : null
  const sorted = [...sources].sort((a, b) => (b.opened ?? 0) - (a.opened ?? 0))
  return (
    <div className="page-in h-full overflow-y-auto">
      <div className="mx-auto max-w-[1100px] px-8 pb-14 pt-6">
        <div className="mb-7 flex flex-wrap items-end gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="display text-[28px] font-semibold leading-tight">Your playlists</h1>
            <p className="mt-0.5 text-[13px] text-muted">
              {lib
                ? 'Open, edit or remove your playlists, or add another one.'
                : 'Pick a playlist to open, or add another one.'}
            </p>
          </div>
          <Button
            variant="primary"
            icon={<Plus size={16} />}
            onClick={() => player.set({ adding: {} })}
          >
            Add playlist
          </Button>
        </div>
        {error && !loading && !pending && <ErrorBox error={error} />}
        <div className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4">
          {pending && <PendingCard key={pending.source} p={pending} />}
          {sorted.map((s, k) => {
            const on = s.source === source
            const busy = on && loading
            const prog = busy && opening?.source === s.source ? opening.progress : undefined
            const step = prog?.steps.find((x) => x.state === 'run')
            return (
              <motion.div
                key={s.source}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(k, 12) * 0.03 }}
                className={clsx(
                  'group relative overflow-hidden rounded-2xl border bg-[var(--surface)] p-5 transition-colors',
                  on && lib
                    ? 'border-[var(--accent-line)]'
                    : 'border-line hover:border-[var(--line-2)]'
                )}
              >
                <div className="relative flex items-start gap-3.5">
                  <PlaylistMark
                    title={s.title}
                    loading={busy}
                    className="h-12 w-12 rounded-xl text-[15px]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold">{s.title}</div>
                    <div
                      className="truncate text-[12px] text-faint"
                      title={`${kindLabel(s.kind)} · ${sourceHint(s.source)}`}
                    >
                      {kindOrSource(s, sorted)}
                      {s.fetched ? ` · updated ${ago(s.fetched)}` : ''}
                    </div>
                  </div>
                  {on && lib && (
                    <span className="text-accent rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-semibold">
                      Open
                    </span>
                  )}
                </div>
                <div className="relative mt-4 flex gap-6 text-[12px]">
                  <div>
                    <div className="tnum text-[17px] font-semibold">
                      {s.count?.toLocaleString() ?? '—'}
                    </div>
                    <div className="text-faint">{unit(s)}</div>
                  </div>
                  <div>
                    <div className="text-[13px] font-medium leading-[25px]">
                      {ago(s.opened) || '—'}
                    </div>
                    <div className="text-faint">last opened</div>
                  </div>
                  {on && lib && <PlaylistHealthStat />}
                </div>
                {busy && (
                  <div className="relative mt-3">
                    <div className="flex justify-between gap-3 text-[11.5px]">
                      <span className="truncate text-muted">
                        {step ? `${step.label}…` : 'Reloading from the server…'}
                      </span>
                      <span className="tnum flex-none text-faint">
                        {step?.detail ?? `${prog?.pct ?? 0}%`}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[var(--surface-3)]">
                      <div
                        className="grad-accent h-full rounded-full transition-[width] duration-300"
                        style={{ width: `${Math.max(3, prog?.pct ?? 0)}%` }}
                      />
                    </div>
                  </div>
                )}
                <div className="relative mt-5 flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant={on && lib ? 'secondary' : 'primary'}
                    icon={
                      on && lib ? <RefreshCw size={13} /> : <Play size={13} fill="currentColor" />
                    }
                    disabled={busy}
                    onClick={() => {
                      void openSource(s.source, false, undefined, !!(on && lib))
                      if (on && lib) return
                      go('dashboard')
                    }}
                  >
                    {on && lib ? 'Reload' : 'Open'}
                  </Button>
                  {on && lib && (
                    <Button
                      size="sm"
                      variant="primary"
                      icon={<Play size={13} fill="currentColor" />}
                      onClick={() => go('dashboard')}
                    >
                      Watch
                    </Button>
                  )}
                  <div className="flex-1" />
                  {s.kind !== 'stalker' && (
                    <button
                      title="Check which channels work"
                      disabled={busy || (on && !!job)}
                      onClick={() => void checkPlaylist(s.source)}
                      className="grid h-8 w-8 place-items-center rounded-lg text-faint hover:bg-[var(--surface-2)] hover:text-[var(--text)] disabled:opacity-40"
                    >
                      <Activity size={14} />
                    </button>
                  )}
                  <button
                    title="Edit"
                    onClick={() => player.set({ adding: { edit: s } })}
                    className="grid h-8 w-8 place-items-center rounded-lg text-faint hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    title="Remove"
                    onClick={() => void removeSource(s)}
                    className="grid h-8 w-8 place-items-center rounded-lg text-faint hover:bg-bad/10 hover:text-bad"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </motion.div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
