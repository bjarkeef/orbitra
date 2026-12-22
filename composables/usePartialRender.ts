/**
 * Lets a page render without optional data while keeping that render out of the CDN.
 *
 * Pages under a caching `routeRules` entry often tolerate a failed secondary request (watch
 * providers, season cast). Swallowing the error hides it from `no-cache-on-error.server.ts`,
 * so the incomplete HTML would be cached as if it were good.
 *
 * @module composables/usePartialRender
 */
export function usePartialRender() {
  const event = useRequestEvent()

  /**
   * Error handler that returns `fallback` and marks this server render as incomplete.
   * A 404 is TMDB's real answer rather than an outage, so it stays cacheable.
   *
   * @example getMovieProviders(id).catch(fallbackTo(null))
   */
  function fallbackTo<T>(fallback: T) {
    return (err: unknown): T => {
      if (event && (err as { statusCode?: number } | null)?.statusCode !== 404) {
        event.context.partialRender = true
      }
      return fallback
    }
  }

  return { fallbackTo }
}
