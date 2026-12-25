/**
 * Filters that live in the page address, so Back, reload and shared links all bring them back.
 *
 * Values equal to their default are left out to keep addresses short. Anything can be typed
 * into an address: check a value against the known options before using it.
 *
 * @param defaults - Query key → value used when the key is missing
 */
export function useRouteFilters<K extends string>(defaults: Record<K, string>) {
  const route = useRoute()
  const router = useRouter()
  const keys = Object.keys(defaults) as K[]

  const filters = computed(() => {
    const out = {} as Record<K, string>
    for (const key of keys) {
      const value = route.query[key]
      out[key] = typeof value === 'string' && value ? value : defaults[key]
    }
    return out
  })

  /** Change several at once in one call; separate calls in the same tick overwrite each other. */
  function setFilters(patch: Partial<Record<K, string>>) {
    const next = { ...filters.value, ...patch }
    const ours = Object.fromEntries(
      keys.map(key => [key, next[key] === defaults[key] ? undefined : next[key]]),
    )
    return router.replace({ query: { ...route.query, ...ours } })
  }

  return { filters, setFilters }
}

/**
 * How many result pages were loaded, kept on the browser's history entry. Back can then
 * rebuild the same long list, while a new visit or a changed filter starts from page one.
 */
export function useLoadedPages() {
  function savedPages(): number {
    if (!import.meta.client) return 1
    const n = Number(window.history.state?.loadedPages)
    return Number.isInteger(n) && n > 1 ? Math.min(n, 10) : 1
  }

  function savePages(count: number) {
    window.history.replaceState({ ...window.history.state, loadedPages: count }, '')
  }

  return { savedPages, savePages }
}
