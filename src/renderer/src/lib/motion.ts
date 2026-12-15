/** The app's one spring: quick, with a little settle. */
export const spring = { type: 'spring', stiffness: 420, damping: 34, mass: 0.8 } as const
/** Softer spring for big surfaces (sheets, overlays). */
export const glide = { type: 'spring', stiffness: 260, damping: 32 } as const
export const easeOut = [0.16, 1, 0.3, 1] as const
