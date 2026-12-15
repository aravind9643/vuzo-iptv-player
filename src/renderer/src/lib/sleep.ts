import { createStore, toast } from './store'

/** The sleep timer: when to stop playback (ms), or null when it is off. */
export const sleep = createStore<{ until: number | null }>({ until: null })
export const useSleep = sleep.use

export const SLEEP_CHOICES = [15, 30, 45, 60, 90, 120]

export function setSleep(minutes: number | null): void {
  sleep.set({ until: minutes ? Date.now() + minutes * 60_000 : null })
  toast(minutes ? `Playback stops in ${minutes} minutes` : 'Sleep timer off', 'info')
}

/** Minutes left, rounded up, or 0 when the timer is off. */
export const sleepLeft = (until: number | null, now = Date.now()): number =>
  until ? Math.max(1, Math.ceil((until - now) / 60_000)) : 0

setInterval(() => {
  const { until } = sleep.get()
  if (!until || Date.now() < until) return
  sleep.set({ until: null })
  document.querySelectorAll('video').forEach((v) => v.pause())
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
  toast('Sleep timer: playback stopped', 'info')
}, 5_000)
