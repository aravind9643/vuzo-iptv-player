import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import { join } from 'node:path'
import { PLAIN, type Codec } from '../../shared/sealed'
import type { PLibrary } from '../../shared/types'

/**
 * Loaded playlists kept on disk, so opening one is instant and does not ask the server again.
 * Only a manual reload fetches a fresh copy. One JSON file per source and stream format
 * (Xtream stream links depend on the format).
 */
export class LibCache {
  constructor(
    private dir: string,
    private codec: Codec = PLAIN
  ) {}

  private file(source: string, fmt = 'ts'): string {
    const h = createHash('sha1').update(`${fmt}|${source.trim()}`).digest('hex').slice(0, 20)
    return join(this.dir, `${h}.json`)
  }

  async get(source: string, fmt?: string): Promise<PLibrary | null> {
    try {
      const lib = JSON.parse(
        this.codec.decode(await fs.readFile(this.file(source, fmt), 'utf8'))
      ) as PLibrary
      return lib && lib.sections && !lib.error ? lib : null
    } catch {
      return null
    }
  }

  async put(source: string, fmt: string | undefined, lib: PLibrary): Promise<void> {
    if (lib.error) return
    const f = this.file(source, fmt)
    try {
      await fs.mkdir(this.dir, { recursive: true })
      // write then rename, so a crash never leaves half a file behind
      await fs.writeFile(`${f}.tmp`, this.codec.encode(JSON.stringify(lib)))
      await fs.rename(`${f}.tmp`, f)
    } catch {
      /* the cache is only a speed-up */
    }
  }

  async remove(source: string): Promise<void> {
    await Promise.all(
      ['ts', 'm3u8'].map((fmt) => fs.rm(this.file(source, fmt), { force: true }).catch(() => {}))
    )
  }
}
