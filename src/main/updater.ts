import { app, BrowserWindow, ipcMain, shell } from 'electron'
import { autoUpdater } from 'electron-updater'
import { isNewer, RELEASES_PAGE, RELEASES_REPO, type UpdateState } from '../shared/update'

/**
 * Updates come from the GitHub releases. The Windows installer and the Linux AppImage download the new
 * version in the background and install it on restart (electron-updater). The Mac .dmg and the Linux
 * .deb can't replace themselves (a Mac app needs a paid Apple signature for that), so for them the
 * latest release is only looked up and the app offers its download page.
 */
const canInstall =
  app.isPackaged &&
  (process.platform === 'win32' || (process.platform === 'linux' && !!process.env.APPIMAGE))

const EVERY = 6 * 60 * 60_000
const FIRST = 10_000

let state: UpdateState = {
  status: app.isPackaged ? 'idle' : 'off',
  current: app.getVersion(),
  canInstall,
  page: RELEASES_PAGE
}

function set(patch: Partial<UpdateState>): void {
  state = { ...state, ...patch }
  for (const w of BrowserWindow.getAllWindows())
    if (!w.isDestroyed()) w.webContents.send('update:state', state)
}

const short = (e: unknown): string => {
  const m = e instanceof Error ? e.message : String(e)
  if (
    /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ETIMEDOUT|ERR_INTERNET_DISCONNECTED|network|timed? ?out/i.test(
      m
    )
  )
    return 'No connection to GitHub'
  return m.split('\n')[0].slice(0, 160)
}

if (canInstall) {
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.logger = null
  autoUpdater.on('checking-for-update', () => set({ status: 'checking', error: undefined }))
  autoUpdater.on('update-available', (i) =>
    set({ status: 'downloading', version: i.version, percent: 0 })
  )
  autoUpdater.on('update-not-available', () => set({ status: 'none', checked: Date.now() }))
  autoUpdater.on('download-progress', (p) => set({ status: 'downloading', percent: p.percent }))
  autoUpdater.on('update-downloaded', (i) =>
    set({ status: 'ready', version: i.version, percent: 100, checked: Date.now() })
  )
  autoUpdater.on('error', (e) => {
    console.warn('[update]', e)
    if (state.status !== 'ready') set({ status: 'error', error: short(e) })
  })
}

/** Ask GitHub for the newest release, for copies that can't install it themselves. */
async function lookUp(): Promise<void> {
  set({ status: 'checking', error: undefined })
  try {
    const r = await fetch(`https://api.github.com/repos/${RELEASES_REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Vuzo-IPTV-Player' },
      signal: AbortSignal.timeout(20_000)
    })
    if (!r.ok)
      throw new Error(r.status === 404 ? 'No release found' : `GitHub answered ${r.status}`)
    const j = (await r.json()) as { tag_name?: string; html_url?: string }
    const v = (j.tag_name ?? '').replace(/^v/i, '')
    if (v && isNewer(v, state.current))
      set({
        status: 'available',
        version: v,
        page: j.html_url || RELEASES_PAGE,
        checked: Date.now()
      })
    else set({ status: 'none', checked: Date.now() })
  } catch (e) {
    console.warn('[update]', e)
    set({ status: 'error', error: short(e) })
  }
}

async function check(): Promise<UpdateState> {
  if (!app.isPackaged) return state
  if (['checking', 'downloading', 'ready'].includes(state.status)) return state
  if (!canInstall) {
    await lookUp()
    return state
  }
  try {
    await autoUpdater.checkForUpdates()
  } catch (e) {
    // the error event has usually said so already
    if (state.status !== 'error' && state.status !== 'ready')
      set({ status: 'error', error: short(e) })
  }
  return state
}

let first: ReturnType<typeof setTimeout> | null = null
let every: ReturnType<typeof setInterval> | null = null

/** Check shortly after start and then every few hours, or stop doing so. */
function setAuto(on: boolean): void {
  if (!app.isPackaged) return
  if (on && !every) {
    first = setTimeout(() => void check(), FIRST)
    every = setInterval(() => void check(), EVERY)
  } else if (!on && every) {
    if (first) clearTimeout(first)
    clearInterval(every)
    first = every = null
  }
}

export function registerUpdater(): void {
  ipcMain.handle('update:get', () => state)
  ipcMain.handle('update:check', () => check())
  ipcMain.handle('update:auto', (_e, on: boolean) => setAuto(!!on))
  ipcMain.handle('update:install', () => {
    if (state.status !== 'ready') return
    // quiet install, then start the new version
    setImmediate(() => autoUpdater.quitAndInstall(true, true))
  })
  ipcMain.handle('update:page', () => shell.openExternal(state.page))
}
