import { useSyncExternalStore } from 'react'
import type {
  AccountInfo,
  Detected,
  LinkResult,
  StreamJobStart,
  StreamRow
} from '../../../shared/types'

/* A tiny store: components subscribe to the slice they read, so live updates only redraw what changed. */
export function createStore<T extends object>(init: T) {
  let state = init
  const subs = new Set<() => void>()
  const get = (): T => state
  const set = (patch: Partial<T> | ((s: T) => Partial<T>)): void => {
    state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }
    subs.forEach((f) => f())
  }
  const subscribe = (f: () => void): (() => void) => {
    subs.add(f)
    return () => subs.delete(f)
  }
  function use<S>(sel: (s: T) => S): S {
    return useSyncExternalStore(subscribe, () => sel(state))
  }
  return { get, set, use }
}

export type View =
  | 'dashboard'
  | 'live'
  | 'movies'
  | 'series'
  | 'guide'
  | 'search'
  | 'favorites'
  | 'recent'
  | 'player'
  | 'check'
  | 'history'
  | 'downloads'
  | 'settings'
export type Mode = 'm3u' | 'xt' | 'st' | 'many' | ''
export type SortKey =
  'i' | 'link' | 'ok' | 'days' | 'live' | 'vod' | 'series' | 'cats' | 'conn' | 's'
export interface Saved {
  time: string
}

export type Result =
  | {
      type: 'batch'
      id: string | null
      links: Detected[]
      results: (LinkResult | null)[]
      done: boolean
      history: string | null
      saved?: Saved
    }
  | {
      type: 'account'
      kind: 'xtream' | 'stalker'
      data: AccountInfo
      acct: LinkResult
      saved?: Saved
    }
  | {
      type: 'streams'
      start: StreamJobStart
      rows: StreamRow[]
      done: number
      total: number
      running: boolean
      seconds: number
      history: string | null
      source: string
      saved?: Saved
    }
  | null

export interface Toast {
  id: number
  text: string
  tone?: 'ok' | 'bad' | 'info'
}

export const store = createStore({
  theme: (localStorage.getItem('theme') as 'dark' | 'light') || 'dark',
  view: 'dashboard' as View,
  text: '',
  detected: { kind: '', links: [] as Detected[] },
  mode: '' as Mode,
  xt: { server: '', user: '', pass: '' },
  mac: '',
  opts: { workers: 20, timeout: 10, limit: 0, liveOnly: true },
  busy: false,
  status: null as null | { text: string; error?: boolean; stop?: () => void },
  result: null as Result,
  // links view
  tab: 'all' as 'all' | 'ok' | 'bad',
  layout: 'table' as 'table' | 'cards',
  sort: { k: 'i' as SortKey, d: 1 },
  gq: '',
  toasts: [] as Toast[],
  dialog: null as
    | null
    | { type: 'copy'; list: LinkResult[] | 'batch'; title: string }
    | { type: 'playlist'; acct: LinkResult }
    | { type: 'stream'; row: StreamRow }
})

export const useStore = store.use
export const setState = store.set
export const getState = store.get

let toastId = 0
export function toast(text: string, tone: Toast['tone'] = 'info'): void {
  const id = ++toastId
  store.set((s) => ({ toasts: [...s.toasts, { id, text, tone }] }))
  setTimeout(() => store.set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 2600)
}

export function setTheme(t: 'dark' | 'light'): void {
  localStorage.setItem('theme', t)
  document.documentElement.classList.toggle('light', t === 'light')
  store.set({ theme: t })
}
document.documentElement.classList.toggle('light', store.get().theme === 'light')

export const copy = (text: string, msg = 'Copied'): Promise<void> =>
  navigator.clipboard.writeText(text).then(() => toast(msg, 'ok'))
