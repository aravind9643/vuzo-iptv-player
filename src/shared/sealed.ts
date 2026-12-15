/** Starts text encrypted with the system key store (see src/main/secure.ts). */
export const SEALED = 'vuzo-sealed:1:'

/** How a store turns its text into what goes on disk and back; the main process passes one that encrypts. */
export interface Codec {
  encode: (text: string) => string
  decode: (text: string) => string
}
export const PLAIN: Codec = { encode: (t) => t, decode: (t) => t }
