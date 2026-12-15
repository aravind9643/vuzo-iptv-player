import { FileText, Link2, Server } from 'lucide-react'
import type { Saved } from '../lib/player'
import { detect } from '../../../shared/detect'
import {
  fileName,
  linkName,
  ownName,
  sourceHint,
  stalkerName,
  xtreamName
} from '../../../shared/playlistName'

export const KIND_ICON = { m3u: FileText, xtream: Server, stalker: Link2 } as const
export const kindLabel = (k: Saved['kind']): string =>
  ({ m3u: 'M3U playlist', xtream: 'Xtream Codes', stalker: 'Stalker portal' })[k]
/**
 * What to show under a playlist's name: its kind, or where it comes from when another playlist
 * has the same name, so the two can be told apart.
 */
export function kindOrSource(s: Saved, all: readonly Saved[]): string {
  const name = s.title.trim().toLowerCase()
  const twin = all.some((o) => o.source !== s.source && o.title.trim().toLowerCase() === name)
  return twin ? sourceHint(s.source) : kindLabel(s.kind)
}
export const unit = (s: Saved): string => (s.kind === 'm3u' ? 'channels' : 'items')

/** "3 days ago", "just now" */
export function ago(t?: number): string {
  if (!t) return ''
  const m = Math.round((Date.now() - t) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  return d === 1 ? 'yesterday' : d < 30 ? `${d} days ago` : new Date(t).toLocaleDateString()
}

/** What a playlist that is still opening is, and what to call it. */
export function describeSource(
  source: string,
  title?: string
): { kind: Saved['kind']; name: string } {
  const first = source.split(/\n/)[0].trim()
  const plain = /^https?:\/\/\S+#m3u$/i.test(first)
  const d = detect(plain ? first.slice(0, -4) : first)
  const text = source.includes('\n')
  const name =
    title ||
    (text
      ? ownName(source) || 'Pasted playlist'
      : !/^https?:/i.test(first)
        ? fileName(first).slice(0, 60)
        : !plain && d.kind === 'xtream' && d.user
          ? xtreamName(d.url, d.user)
          : d.kind === 'stalker' && d.mac
            ? stalkerName(d.url, d.mac)
            : linkName(d.url)) ||
    'New playlist'
  return { kind: plain || text ? 'm3u' : d.kind, name }
}
