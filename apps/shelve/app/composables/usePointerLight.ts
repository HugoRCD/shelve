/** Lights the grid's slots around the pointer. Bind it to `pointermove` on the element that holds them. */
export function usePointerLight() {
  return ({ currentTarget, clientX, clientY }: PointerEvent) => {
    for (const slot of (currentTarget as HTMLElement).children as Iterable<HTMLElement>) {
      const { left, top } = slot.getBoundingClientRect()
      slot.style.setProperty('--x', `${clientX - left}px`)
      slot.style.setProperty('--y', `${clientY - top}px`)
    }
  }
}
