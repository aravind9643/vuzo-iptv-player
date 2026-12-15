import { app } from 'electron'
import { existsSync } from 'fs'
import { join } from 'path'
import { OLD_NAME } from '../shared/brand'

/**
 * Saved playlists, settings and history live in a folder named after the app. It was renamed, so
 * a folder left by the old name is kept: without this the app would start with nothing saved.
 * Imported first in index.ts, before anything asks for the folder.
 */
if (!app.commandLine.hasSwitch('user-data-dir')) {
  const old = join(app.getPath('appData'), app.isPackaged ? OLD_NAME : 'iptv-checker-desktop')
  if (existsSync(old)) app.setPath('userData', old)
}
