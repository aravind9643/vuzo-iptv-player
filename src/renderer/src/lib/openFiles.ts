import { player } from './player'
import { toast } from './store'

/** Playlist files the app is given: opened from the system, or dropped anywhere on the window. */
const add = (path: string): void => player.set({ adding: { path } })

void window.api.app.startFile().then((p) => p && add(p))
window.api.app.onOpenFile(add)

const hasFiles = (e: DragEvent): boolean => !!e.dataTransfer?.types.includes('Files')

// let files be dropped anywhere; places with their own drop (the Add dialog, the link checker) come first
window.addEventListener('dragover', (e) => {
  if (!hasFiles(e)) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
})
window.addEventListener('drop', (e) => {
  if (!hasFiles(e)) return
  const handled = e.defaultPrevented
  e.preventDefault() // never let a dropped file replace the app page
  if (handled) return
  const f = e.dataTransfer?.files[0]
  if (!f) return
  const path = window.api.player.pathOf(f)
  if (/\.m3u8?$/i.test(path)) add(path)
  else toast('Drop an .m3u or .m3u8 playlist file to add it', 'info')
})
