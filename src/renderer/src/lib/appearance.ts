import { createStore } from './store'

export type Theme = 'dark' | 'light' | 'system'
export type PosterSize = 's' | 'm' | 'l'

/** Accent presets (the second colour is kept for old settings, but unused). Dark text reads well on all of them. */
export const ACCENTS = {
  violet: { label: 'Violet', a: '#8b7cff', b: '#d06bff' },
  ocean: { label: 'Ocean', a: '#4aa8ff', b: '#3ee0d0' },
  emerald: { label: 'Emerald', a: '#34d399', b: '#a3e635' },
  sunset: { label: 'Sunset', a: '#ff8a4c', b: '#ffc145' },
  rose: { label: 'Rose', a: '#ff6b9a', b: '#ff9e6b' },
  mono: { label: 'Mono', a: '#e6e6ee', b: '#9d9db0' }
} as const
export type Accent = keyof typeof ACCENTS

interface Appearance {
  theme: Theme
  accent: Accent
  /** sidebar shows icons only */
  rail: boolean
  /** poster width in grids */
  poster: PosterSize
  /** turn animations off */
  calm: boolean
  /** category pane in Live / Movies / Series */
  cats: boolean
  /** the category pane on Live TV in a narrow window, where the video needs the room */
  catsNarrow: boolean
  /** one-line channel rows */
  dense: boolean
}

const DEFAULTS: Appearance = {
  theme: 'dark',
  accent: 'violet',
  rail: true,
  poster: 'm',
  calm: false,
  cats: true,
  catsNarrow: false,
  dense: false
}
let saved: Partial<Appearance> = {}
try {
  saved = JSON.parse(localStorage.getItem('appearance') ?? '{}')
} catch {
  /* defaults */
}
// the theme used to live on its own key
const legacy = localStorage.getItem('theme')
if (!saved.theme && (legacy === 'light' || legacy === 'dark')) saved.theme = legacy
if (saved.accent && !(saved.accent in ACCENTS)) delete saved.accent
// v2: the sidebar became an icon rail by default (it can still be widened)
if (localStorage.getItem('appearance.v') !== '2') {
  delete saved.rail
  localStorage.setItem('appearance.v', '2')
}

export const appearance = createStore<Appearance>({ ...DEFAULTS, ...saved })
export const useAppearance = appearance.use

const dark = matchMedia('(prefers-color-scheme: dark)')
/** The theme actually shown, with "system" resolved. */
export const shownTheme = (t = appearance.get().theme): 'dark' | 'light' =>
  t === 'system' ? (dark.matches ? 'dark' : 'light') : t

function apply(): void {
  const a = appearance.get()
  const root = document.documentElement
  root.classList.toggle('light', shownTheme(a.theme) === 'light')
  root.classList.toggle('calm', a.calm)
  const c = ACCENTS[a.accent]
  root.style.setProperty('--accent-base', c.a)
  root.style.setProperty('--accent-2-base', c.b)
}
apply()
dark.addEventListener('change', apply)

export function setAppearance(patch: Partial<Appearance>): void {
  appearance.set(patch)
  localStorage.setItem('appearance', JSON.stringify(appearance.get()))
  apply()
}

/** Flip between dark and light (from "system" too). */
export const toggleTheme = (): void =>
  setAppearance({ theme: shownTheme() === 'dark' ? 'light' : 'dark' })

/** Poster card width in px for each size. */
export const POSTER_W: Record<PosterSize, number> = { s: 132, m: 164, l: 204 }
