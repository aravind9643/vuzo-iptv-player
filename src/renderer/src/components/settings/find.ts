import { createContext } from 'react'

/** what the top search box asks for; a section whose title matches shows all its rows */
export const Find = createContext('')

/** lets a section show "Saved" beside the setting that just changed */
export interface Flash {
  flash: (k: string) => void
  flashKey: string
}
