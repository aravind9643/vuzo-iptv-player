import { RELEASES_PAGE, type UpdateState } from '../../../shared/update'
import { ask } from './confirm'
import { settings } from './settings'
import { createStore, toast } from './store'

/** What the updater in the main process is doing; it tells us each time that changes. */
export const update = createStore<UpdateState>({
  status: 'off',
  current: '',
  canInstall: false,
  page: RELEASES_PAGE
})
export const useUpdate = update.use

// say it once per version, not every time the state is sent again
let told = ''
function take(s: UpdateState): void {
  update.set(s)
  const key = `${s.status}:${s.version}`
  if ((s.status === 'ready' || s.status === 'available') && s.version && told !== key) {
    told = key
    toast(
      s.status === 'ready'
        ? `Version ${s.version} is ready: restart to update`
        : `Version ${s.version} is out`,
      'ok'
    )
  }
}
void window.api.update.get().then(take)
window.api.update.onState(take)

// automatic checks follow the setting
let auto: boolean | null = null
function follow(): void {
  const on = settings.get().autoUpdate
  if (on === auto) return
  auto = on
  void window.api.update.setAuto(on)
}
follow()
settings.subscribe(follow)

/** Check now, and say what was found when there is nothing else to show for it. */
export async function checkNow(): Promise<void> {
  const s = await window.api.update.check()
  if (s.status === 'none') toast('You have the latest version', 'ok')
  else if (s.status === 'error') toast(`Couldn’t check for updates: ${s.error}`, 'bad')
}

/** Restart into the downloaded version, asking first when downloads would be cut off. */
export async function restartToUpdate(downloads: number): Promise<void> {
  if (
    downloads > 0 &&
    !(await ask({
      title: `Restart to update to version ${update.get().version}?`,
      body: `${downloads === 1 ? 'A download is' : `${downloads} downloads are`} still running and will stop.`,
      confirm: 'Restart and update'
    }))
  )
    return
  await window.api.update.install()
}
