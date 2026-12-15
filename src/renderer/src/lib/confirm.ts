import type { ReactNode } from 'react'
import { createStore } from './store'

/** A question for the user, answered in the app's own confirm dialog (see ConfirmHost). */
export interface Ask {
  id: number
  title: ReactNode
  body?: ReactNode
  /** the label of the button that says yes, e.g. "Delete 12 checks" */
  confirm: string
  cancel?: string
  /** a risky action: red button, Cancel focused first */
  danger?: boolean
  icon?: ReactNode
  /** a field to fill in first, e.g. the PIN; check returns an error to show, or '' */
  input?: {
    label: string
    type?: 'text' | 'password'
    numeric?: boolean
    check?: (v: string) => Promise<string>
  }
  onValue?: (v: string) => void
  resolve: (v: boolean) => void
}

export const confirmStore = createStore<{ cur: Ask | null }>({ cur: null })
let n = 0

/** Ask before doing something: resolves true when the user confirms. */
export function ask(q: Omit<Ask, 'id' | 'resolve'>): Promise<boolean> {
  // a new question replaces one still open, which counts as cancelled
  confirmStore.get().cur?.resolve(false)
  return new Promise((resolve) => confirmStore.set({ cur: { ...q, id: ++n, resolve } }))
}
