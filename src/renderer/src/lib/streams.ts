import {
  CircleCheck,
  CircleHelp,
  CircleX,
  ShieldAlert,
  TriangleAlert,
  type LucideIcon
} from 'lucide-react'
import type { StreamStatus } from '../../../shared/types'

/** How each stream status is named, coloured and drawn (the icon keeps it readable without colour). */
export const ST: Record<
  StreamStatus,
  {
    label: string
    tone: 'ok' | 'bad' | 'warn' | 'mute' | 'violet'
    color: string
    icon: LucideIcon
  }
> = {
  ok: { label: 'Working', tone: 'ok', color: 'var(--color-ok)', icon: CircleCheck },
  blocked: {
    label: 'Blocked',
    tone: 'violet',
    color: 'var(--color-violet)',

    icon: ShieldAlert
  },
  broken: {
    label: 'Broken',
    tone: 'warn',
    color: 'var(--color-warn)',

    icon: TriangleAlert
  },
  dead: { label: 'Dead', tone: 'bad', color: 'var(--color-bad)', icon: CircleX },
  unknown: {
    label: 'Unknown',
    tone: 'mute',
    color: 'var(--color-mute)',

    icon: CircleHelp
  }
}

/** "HTTP 404 - not found" → "Not found (404)" */
export function reasonText(r: string): string {
  const m = /^HTTP (\d{3})\s*[-–:]\s*(.+)$/i.exec(r.trim())
  if (!m) return r ? r[0].toUpperCase() + r.slice(1) : r
  return `${m[2][0].toUpperCase()}${m[2].slice(1)} (${m[1]})`
}
