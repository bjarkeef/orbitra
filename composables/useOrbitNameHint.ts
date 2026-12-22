/** Name of the person an orbit is being opened for, known from the node that was clicked. */
export function useOrbitNameHint() {
  return useState<{ id: string, name: string } | null>('orbit-name-hint', () => null)
}
