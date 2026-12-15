import { createStore, toast } from './store'

/** Whether this computer has a network connection (as the system reports it). */
export const net = createStore({ online: navigator.onLine })
export const useOnline = (): boolean => net.use((s) => s.online)

window.addEventListener('offline', () => net.set({ online: false }))
window.addEventListener('online', () => {
  net.set({ online: true })
  toast('Back online', 'ok')
})
