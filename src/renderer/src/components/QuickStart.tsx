import { motion } from 'motion/react'
import { ArrowRight, KeyRound, ListVideo, Radio, RotateCw, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { HistoryMeta } from '../../../shared/types'
import { checkText, rerunSaved } from '../lib/actions'
import { prettyLink, safeLink, whenText } from '../lib/check'
import { usePlayer, type Saved } from '../lib/player'
import { useStore } from '../lib/store'

const ICON: Record<Saved['kind'], LucideIcon> = {
  m3u: ListVideo,
  xtream: KeyRound,
  stalker: Radio
}

interface Start {
  key: string
  icon: LucideIcon
  title: string
  sub: string
  tip: string
  go: () => void
}

const linkText = (s: string): string => {
  const { host, rest } = prettyLink(s)
  return rest ? `${host} · ${rest}` : host
}

/** A playlist's own name, unless it is only its server's address */
const nameOf = (s: Saved): string => {
  let host = ''
  try {
    host = new URL(s.source).host
  } catch {
    /* not a link */
  }
  return s.title && s.title !== host && s.title !== host.split(':')[0] ? s.title : ''
}

/** One-click starts under an empty checker: the open playlist, the last check, saved playlists. */
export function QuickStart(): React.JSX.Element | null {
  const source = usePlayer((s) => s.source)
  const sources = usePlayer((s) => s.sources)
  const busy = useStore((s) => s.busy)
  const [last, setLast] = useState<HistoryMeta | null>(null)
  useEffect(() => {
    void window.api.history.list().then((l) => setLast(l[0] ?? null))
  }, [])

  const open = sources.find((s) => s.source === source)
  const starts: Start[] = []
  if (open)
    starts.push({
      key: 'open',
      icon: ICON[open.kind],
      title: 'Check the open playlist',
      sub: [nameOf(open), linkText(open.source)].filter(Boolean).join(' · '),
      tip: safeLink(open.source),
      go: () => void checkText(open.source)
    })
  if (last)
    starts.push({
      key: 'last',
      icon: RotateCw,
      title: 'Check the last one again',
      sub: `${linkText(last.title)} · ${whenText(last.time)}`,
      tip: safeLink(last.title),
      go: () => void rerunSaved(last.id)
    })
  for (const s of sources.filter((s) => s !== open).slice(0, 4 - starts.length))
    starts.push({
      key: s.source,
      icon: ICON[s.kind],
      title: nameOf(s) || linkText(s.source),
      sub: nameOf(s) ? linkText(s.source) : 'Saved playlist',
      tip: safeLink(s.source),
      go: () => void checkText(s.source)
    })
  if (!starts.length) return null

  return (
    <div className="mt-8">
      <div className="eyebrow mb-2 px-1">Or start from</div>
      <div className="grid gap-2 sm:grid-cols-2">
        {starts.map((s, i) => (
          <motion.button
            key={s.key}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.04 * i }}
            disabled={busy}
            title={s.tip}
            onClick={s.go}
            className="press group flex min-w-0 items-center gap-3 rounded-xl border border-line px-3.5 py-3 text-left transition-colors hover:border-[var(--line-2)] hover:bg-[var(--surface-2)] disabled:opacity-50"
          >
            <span className="grid h-9 w-9 flex-none place-items-center rounded-lg bg-[var(--surface-2)] text-muted group-hover:text-[var(--text)]">
              <s.icon size={16} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-medium">{s.title}</span>
              <span className="block truncate text-[12px] text-muted">{s.sub}</span>
            </span>
            <ArrowRight
              size={15}
              className="flex-none text-faint opacity-0 transition-opacity group-hover:opacity-100"
            />
          </motion.button>
        ))}
      </div>
    </div>
  )
}
