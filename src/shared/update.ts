/** Where releases are published, and so where updates come from. */
export const RELEASES_REPO = 'aravind9643/vuzo-iptv-player'
export const RELEASES_PAGE = `https://github.com/${RELEASES_REPO}/releases/latest`

export type UpdateStatus =
  /** not an installed copy (running from source): nothing is checked */
  | 'off'
  | 'idle'
  | 'checking'
  /** this is the newest version */
  | 'none'
  /** a newer version is out, to download by hand (this copy can't install it itself) */
  | 'available'
  | 'downloading'
  /** downloaded: restarting installs it */
  | 'ready'
  | 'error'

export interface UpdateState {
  status: UpdateStatus
  /** the version running now */
  current: string
  /** the newer version, once one is found */
  version?: string
  /** download progress, 0–100 */
  percent?: number
  error?: string
  /** this copy downloads and installs updates itself (the Windows installer and the Linux AppImage) */
  canInstall: boolean
  /** the release page with the new version's files and notes */
  page: string
  /** when the last check finished (ms) */
  checked?: number
}

/** Whether version `a` is newer than `b`. Takes "1.2.3", "v1.2.3" and "1.2.3-beta.1" (a pre-release is older than its release). */
export function isNewer(a: string, b: string): boolean {
  const parse = (v: string): { nums: number[]; pre: string } => {
    const [main, pre = ''] = v.trim().replace(/^v/i, '').split('-', 2)
    return { nums: main.split('.').map((n) => parseInt(n, 10) || 0), pre }
  }
  const x = parse(a)
  const y = parse(b)
  for (let i = 0; i < Math.max(x.nums.length, y.nums.length); i++) {
    const d = (x.nums[i] ?? 0) - (y.nums[i] ?? 0)
    if (d) return d > 0
  }
  if (x.pre === y.pre) return false
  if (!x.pre) return true
  if (!y.pre) return false
  return x.pre.localeCompare(y.pre, undefined, { numeric: true }) > 0
}
