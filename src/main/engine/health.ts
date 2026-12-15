import { randomBytes } from 'node:crypto'
import type { HealthEvent, HealthRow } from '../../shared/types'
import { pool } from './http'
import { probe } from './probe'

/** Probe a playlist's channels for the player, a few at a time, reporting in small bundles. */
export class HealthJob {
  id = randomBytes(5).toString('hex')
  cancelled = false
  private done = 0
  private pending: HealthRow[] = []
  private timer: NodeJS.Timeout | null = null

  constructor(
    private items: [id: string, url: string][],
    private emit: (ev: HealthEvent) => void
  ) {}

  private flush(running: boolean): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    const rows = this.pending
    this.pending = []
    this.emit({ id: this.id, rows, done: this.done, total: this.items.length, running })
  }

  async run(workers: number, timeout: number): Promise<void> {
    await pool(
      this.items,
      Math.max(1, Math.min(workers, 32)),
      async ([id, url]) => {
        const r = await probe(url, timeout)
        this.done++
        this.pending.push({
          id,
          status: r.status,
          ms: typeof r.ms === 'number' ? r.ms : undefined,
          reason: r.reason,
          res: r.resolution.split(' / ')[0] || undefined
        })
        this.timer ??= setTimeout(() => this.flush(true), 300)
      },
      () => this.cancelled
    )
    this.flush(false)
  }
}
