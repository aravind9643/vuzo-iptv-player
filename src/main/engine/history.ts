import fs from 'node:fs/promises'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import { PLAIN, type Codec } from '../../shared/sealed'
import type { HistoryKind, HistoryMeta } from '../../shared/types'

/** Finished checks, one JSON file each (+ a small .meta.json for the list), in the app's data folder. */
export class History {
  constructor(
    private dir: string,
    private codec: Codec = PLAIN
  ) {}

  async save(
    kind: HistoryKind,
    title: string,
    record: object,
    ok: number,
    bad: number
  ): Promise<string> {
    const now = new Date()
    const pad = (n: number): string => String(n).padStart(2, '0')
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
    const id = `${stamp}-${randomBytes(3).toString('hex')}`
    const meta: HistoryMeta = {
      id,
      kind,
      title: title.slice(0, 160),
      ok,
      bad,
      total: ok + bad,
      time: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
    }
    try {
      await fs.mkdir(this.dir, { recursive: true })
      await fs.writeFile(
        path.join(this.dir, `${id}.json`),
        this.codec.encode(JSON.stringify({ ...meta, ...record }))
      )
      await fs.writeFile(
        path.join(this.dir, `${id}.meta.json`),
        this.codec.encode(JSON.stringify(meta))
      )
    } catch (e) {
      console.error('Could not save history:', e)
    }
    return id
  }

  async list(): Promise<HistoryMeta[]> {
    let names: string[]
    try {
      names = (await fs.readdir(this.dir))
        .filter((n) => n.endsWith('.meta.json'))
        .sort()
        .reverse()
    } catch {
      return []
    }
    const out: HistoryMeta[] = []
    for (const n of names) {
      try {
        out.push(JSON.parse(this.codec.decode(await fs.readFile(path.join(this.dir, n), 'utf8'))))
      } catch {
        /* skip broken */
      }
    }
    return out
  }

  async get(id: string): Promise<(HistoryMeta & Record<string, unknown>) | null> {
    if (!/^[\w-]+$/.test(id)) return null
    try {
      return JSON.parse(
        this.codec.decode(await fs.readFile(path.join(this.dir, `${id}.json`), 'utf8'))
      )
    } catch {
      return null
    }
  }

  /** Update parts of a saved record (e.g. category counts added later). */
  async patch(id: string, change: (rec: Record<string, unknown>) => void): Promise<void> {
    const rec = await this.get(id)
    if (!rec) return
    change(rec)
    await fs.writeFile(path.join(this.dir, `${id}.json`), this.codec.encode(JSON.stringify(rec)))
  }

  async remove(id?: string): Promise<number> {
    const ids = id ? (/^[\w-]+$/.test(id) ? [id] : []) : (await this.list()).map((m) => m.id)
    for (const i of ids) {
      await fs.rm(path.join(this.dir, `${i}.json`), { force: true })
      await fs.rm(path.join(this.dir, `${i}.meta.json`), { force: true })
    }
    return ids.length
  }
}
