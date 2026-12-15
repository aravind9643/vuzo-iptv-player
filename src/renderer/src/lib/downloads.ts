import { useEffect, useState } from 'react'
import type { Download } from '../../../shared/types'

// the latest list, so a screen opened later starts with it instead of empty
let cached: Download[] = []
window.api.downloads.onProgress((l) => (cached = l))
void window.api.downloads.list().then((l) => (cached = l))

export const downloadsNow = (): Download[] => cached

/** Number of downloads in progress, for the sidebar badge. */
export function useActiveDownloads(): number {
  const [n, setN] = useState(() => cached.filter((d) => d.state === 'running').length)
  useEffect(
    () =>
      window.api.downloads.onProgress((l) => setN(l.filter((d) => d.state === 'running').length)),
    []
  )
  return n
}
