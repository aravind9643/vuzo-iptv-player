import { createContext } from 'react'

/** The id of the text that names the controls inside, for those without a label of their own. */
export const LabelledBy = createContext<string | undefined>(undefined)
