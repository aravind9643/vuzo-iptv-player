import { createStore } from './store'

export interface Settings {
  /** what plays a stream when you pick it */
  defaultPlayer: 'builtin' | 'vlc' | 'mpv'
  /** reopen the last source when the app starts */
  resumeLast: boolean
  /** your own TMDB API key (v3) for film and series details */
  tmdbKey: string
  /** SHA-256 of the parental PIN; empty = no lock */
  pinHash: string
  /** categories whose name contains any of these words are locked */
  lockWords: string
  /** guide address or file per source (library key) */
  epgOverride: Record<string, string>
}
const DEFAULTS: Settings = {
  defaultPlayer: 'builtin',
  resumeLast: true,
  tmdbKey: '',
  pinHash: '',
  lockWords: 'adult, xxx, 18+, porn, erotic',
  epgOverride: {}
}
let saved: Partial<Settings> = {}
try {
  saved = JSON.parse(localStorage.getItem('settings') ?? '{}')
} catch {
  /* defaults */
}
if (localStorage.getItem('player.resume') === '0') saved.resumeLast = false

export const settings = createStore({ ...DEFAULTS, ...saved, unlocked: false })
export const useSettings = settings.use

export function setSettings(patch: Partial<Settings>): void {
  settings.set(patch)
  const { unlocked: _u, ...keep } = settings.get() // eslint-disable-line @typescript-eslint/no-unused-vars
  localStorage.setItem('settings', JSON.stringify(keep))
}

export async function hashPin(pin: string): Promise<string> {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`iptv-player:${pin}`))
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
}

export async function unlock(pin: string): Promise<boolean> {
  const ok = (await hashPin(pin)) === settings.get().pinHash
  if (ok) settings.set({ unlocked: true })
  return ok
}
export const relock = (): void => settings.set({ unlocked: false })

/** Is this category hidden by the parental lock right now? */
export function locked(group: string): boolean {
  const s = settings.get()
  if (!s.pinHash || s.unlocked) return false
  const g = group.toLowerCase()
  return s.lockWords
    .split(',')
    .map((w) => w.trim().toLowerCase())
    .some((w) => w && g.includes(w))
}
