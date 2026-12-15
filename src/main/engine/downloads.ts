import fs from 'node:fs'
import path from 'node:path'
import { request } from 'undici'
import { PLAIN, type Codec } from '../../shared/sealed'
import type { Download } from '../../shared/types'
import { agent, UA } from './http'

/**
 * Downloads films and episodes straight to disk. A paused or failed download keeps its partial file and resumes
 * with a Range request. HLS (.m3u8) is not a file and is refused.
 */
export class Downloads {
  private list = new Map<string, Download>()
  private ctl = new Map<string, AbortController>()
  constructor(
    private dir: () => string,
    private emit: (d: Download[]) => void,
    private store: string,
    private codec: Codec = PLAIN
  ) {
    try {
      for (const d of JSON.parse(codec.decode(fs.readFileSync(store, 'utf8'))) as Download[]) {
        if (d.state === 'running' || d.state === 'queued') d.state = 'paused'
        this.list.set(d.id, { ...d, speed: 0 })
      }
    } catch {
      /* first run */
    }
  }

  /** Whether the app downloaded this file, so it may be opened or shown. */
  owns(file: string): boolean {
    return [...this.list.values()].some((d) => d.file === file)
  }

  all(): Download[] {
    return [...this.list.values()].sort((a, b) => b.at - a.at)
  }

  private changed(): void {
    const all = this.all()
    this.emit(all)
    fs.promises.writeFile(this.store, this.codec.encode(JSON.stringify(all))).catch(() => {})
  }

  add(url: string, name: string): { error?: string; id?: string } {
    if (/\.m3u8?(\?|$)/i.test(url))
      return { error: 'This item is an HLS stream, not a file, so it cannot be downloaded.' }
    const ext = (
      url.match(/\.(mp4|mkv|avi|mov|m4v|webm|ts|flv|wmv|mpg|mpeg)(\?|$)/i)?.[1] ?? 'mp4'
    ).toLowerCase()
    const safe =
      name
        .replace(/[\\/:*?"<>|]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 120) || 'video'
    fs.mkdirSync(this.dir(), { recursive: true })
    let file = path.join(this.dir(), `${safe}.${ext}`)
    for (
      let n = 2;
      [...this.list.values()].some((d) => d.file === file) || fs.existsSync(file);
      n++
    )
      file = path.join(this.dir(), `${safe} (${n}).${ext}`)
    const id = Math.random().toString(36).slice(2, 10)
    this.list.set(id, {
      id,
      name,
      url,
      file,
      got: 0,
      size: 0,
      state: 'queued',
      speed: 0,
      at: Date.now()
    })
    this.changed()
    void this.run(id)
    return { id }
  }

  private async run(id: string): Promise<void> {
    const d = this.list.get(id)
    if (!d || d.state === 'running') return
    const ac = new AbortController()
    this.ctl.set(id, ac)
    d.state = 'running'
    d.error = undefined
    const part = `${d.file}.part`
    d.got = fs.existsSync(part) ? fs.statSync(part).size : 0
    this.changed()
    try {
      let url = d.url
      let res
      for (let hop = 0; hop < 6; hop++) {
        res = await request(url, {
          dispatcher: agent,
          signal: ac.signal,
          headers: { 'user-agent': UA, ...(d.got ? { range: `bytes=${d.got}-` } : {}) }
        })
        const loc = res.headers.location
        if (res.statusCode >= 300 && res.statusCode < 400 && loc) {
          await res.body.dump()
          url = new URL(String(loc), url).toString()
          continue
        }
        break
      }
      if (!res || res.statusCode >= 400) throw new Error(`Server answered HTTP ${res?.statusCode}`)
      if (d.got && res.statusCode !== 206) d.got = 0 // server ignored the range: start over
      const len = Number(res.headers['content-length'] ?? 0)
      d.size = len ? d.got + len : 0
      const out = fs.createWriteStream(part, { flags: d.got ? 'a' : 'w' })
      let last = Date.now()
      let lastGot = d.got
      for await (const chunk of res.body) {
        if (!out.write(chunk)) await new Promise<void>((r) => out.once('drain', () => r()))
        d.got += (chunk as Buffer).length
        const now = Date.now()
        if (now - last > 500) {
          d.speed = ((d.got - lastGot) * 1000) / (now - last)
          last = now
          lastGot = d.got
          this.emit(this.all())
        }
      }
      await new Promise<void>((r) => out.end(() => r()))
      fs.renameSync(part, d.file)
      d.state = 'done'
      d.size = d.got
    } catch (e) {
      if (d.state === 'running') {
        d.state = ac.signal.aborted ? 'paused' : 'error'
        if (!ac.signal.aborted) d.error = (e as Error).message
      }
    } finally {
      d.speed = 0
      this.ctl.delete(id)
      this.changed()
    }
  }

  pause(id: string): void {
    const d = this.list.get(id)
    if (d?.state === 'running') {
      d.state = 'paused'
      this.ctl.get(id)?.abort()
    }
    this.changed()
  }

  resume(id: string): void {
    void this.run(id)
  }

  remove(id: string, deleteFile: boolean): void {
    const d = this.list.get(id)
    if (!d) return
    this.ctl.get(id)?.abort()
    this.list.delete(id)
    setTimeout(() => {
      fs.rmSync(`${d.file}.part`, { force: true })
      if (deleteFile) fs.rmSync(d.file, { force: true })
    }, 300)
    this.changed()
  }
}
