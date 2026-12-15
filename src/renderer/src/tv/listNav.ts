/** Keyboard movement in the side lists: ↑ ↓ within a column, ← → between columns. */

export type Col = 'cats' | 'items'

/** Focus the chosen (or first) entry of a column. False when the column has nothing to focus. */
export function focusCol(col: Col): boolean {
  const box = document.querySelector<HTMLElement>(`[data-col="${col}"]`)
  const el =
    box?.querySelector<HTMLElement>('[data-nav][data-on]') ??
    box?.querySelector<HTMLElement>('[data-nav][tabindex="0"]') ??
    box?.querySelector<HTMLElement>('[data-nav]')
  if (!el) return false
  el.focus()
  return true
}

/** ↑ ↓ Home End between the [data-nav] entries of a list that draws all of them. */
export function stepFocus(box: HTMLElement, key: string): boolean {
  const all = [...box.querySelectorAll<HTMLElement>('[data-nav]')].filter((e) => e.offsetParent)
  if (!all.length) return false
  const i = all.indexOf(document.activeElement as HTMLElement)
  const next =
    key === 'ArrowDown'
      ? Math.min(all.length - 1, i + 1)
      : key === 'ArrowUp'
        ? Math.max(0, i < 0 ? 0 : i - 1)
        : key === 'Home'
          ? 0
          : key === 'End'
            ? all.length - 1
            : -1
  if (next < 0) return false
  all[next].focus()
  all[next].scrollIntoView({ block: 'nearest' })
  return true
}
