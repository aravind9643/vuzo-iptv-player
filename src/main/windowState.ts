import { app, screen, type BrowserWindow, type Rectangle } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** Where and how big the window was, so it opens there again. */
interface Saved {
  x: number
  y: number
  width: number
  height: number
  maximized: boolean
}

const file = (): string => join(app.getPath('userData'), 'window.json')

/** The last size and place, if they still fit on a screen that is connected now. */
export function savedBounds(): Partial<Saved> {
  try {
    const s = JSON.parse(readFileSync(file(), 'utf8')) as Saved
    if (![s.x, s.y, s.width, s.height].every(Number.isFinite)) return {}
    const area = screen.getDisplayMatching(s as Rectangle).workArea
    // at least a good part of the title bar must be on that screen
    const visible =
      s.x + s.width - 100 > area.x &&
      s.x + 100 < area.x + area.width &&
      s.y >= area.y - 10 &&
      s.y + 40 < area.y + area.height
    if (!visible) return { width: s.width, height: s.height, maximized: s.maximized } // size only, centred
    return s
  } catch {
    return {}
  }
}

/** Write the window's place when it moves, resizes or closes. */
export function keepBounds(win: BrowserWindow): void {
  let t: ReturnType<typeof setTimeout> | undefined
  const write = (): void => {
    if (win.isDestroyed() || win.isMinimized() || win.isFullScreen()) return
    const b = win.isMaximized() ? win.getNormalBounds() : win.getBounds()
    try {
      writeFileSync(file(), JSON.stringify({ ...b, maximized: win.isMaximized() }))
    } catch {
      /* not worth bothering anyone about */
    }
  }
  const soon = (): void => {
    clearTimeout(t)
    t = setTimeout(write, 500)
  }
  win.on('resize', soon)
  win.on('move', soon)
  win.on('maximize', write)
  win.on('unmaximize', write)
  win.on('close', () => {
    clearTimeout(t)
    write()
  })
}
