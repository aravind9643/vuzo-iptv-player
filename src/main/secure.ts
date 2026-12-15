import { ipcMain, safeStorage } from 'electron'
import fs from 'node:fs/promises'
import { join } from 'node:path'
import { SEALED } from '../shared/sealed'

/**
 * Logins (Xtream user and password, Stalker MACs, playlist links with keys in them) are kept encrypted
 * with the system's own key store: Windows DPAPI, the macOS Keychain, or the Linux secret service. Text
 * saved before this, or on a system without a key store, is read as it is, and sealed the next time
 * it is written.
 */
const ready = (): boolean => {
  try {
    return safeStorage.isEncryptionAvailable()
  } catch {
    return false
  }
}

export function seal(text: string): string {
  if (!ready()) return text
  return SEALED + safeStorage.encryptString(text).toString('base64')
}

/** The text again; throws when it was sealed on another computer or with a key that is gone. */
export function unseal(text: string): string {
  if (!text.startsWith(SEALED)) return text
  return safeStorage.decryptString(Buffer.from(text.slice(SEALED.length), 'base64'))
}

/** The window asks synchronously: settings and playlists are read before its first paint. */
export function registerSecure(): void {
  ipcMain.on('secret:seal', (e, text: string) => {
    try {
      e.returnValue = seal(String(text))
    } catch (err) {
      console.warn('[secure] seal', err)
      e.returnValue = String(text)
    }
  })
  ipcMain.on('secret:open', (e, text: string) => {
    try {
      e.returnValue = unseal(String(text))
    } catch (err) {
      console.warn('[secure] open', err)
      e.returnValue = null
    }
  })
}

/**
 * Encrypt files written before encryption came in: cached playlists, saved checks and the downloads
 * list. Runs once in the background; files already encrypted are left alone.
 */
export async function sealOldFiles(dirs: string[], files: string[]): Promise<number> {
  if (!ready()) return 0
  const all = [...files]
  for (const d of dirs) {
    const names = await fs.readdir(d).catch(() => [] as string[])
    all.push(...names.filter((n) => n.endsWith('.json')).map((n) => join(d, n)))
  }
  let n = 0
  for (const f of all) {
    try {
      const text = await fs.readFile(f, 'utf8')
      if (!text || text.startsWith(SEALED)) continue
      await fs.writeFile(`${f}.tmp`, seal(text))
      await fs.rename(`${f}.tmp`, f)
      n++
    } catch {
      /* gone or in use: it is sealed when next written */
    }
  }
  return n
}
