import { SEALED } from '../../../shared/sealed'

/** Saved values that hold logins: kept encrypted with the system key store. */
export const SECRET_KEYS = ['player.sources', 'settings']

/** The saved text, decrypted. Text saved before encryption is read as it is and encrypted now. */
export function readSecret(key: string): string | null {
  const v = localStorage.getItem(key)
  if (v === null) return null
  const text = window.api.secret.open(v)
  if (text === null) {
    console.warn(`[vault] ${key} could not be decrypted on this computer`)
    return null
  }
  if (!v.startsWith(SEALED)) writeSecret(key, text)
  return text
}

export function writeSecret(key: string, text: string): void {
  localStorage.setItem(key, window.api.secret.seal(text))
}
