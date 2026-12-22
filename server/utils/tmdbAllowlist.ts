/**
 * TMDB paths the public proxy (`/api/tmdb/**`) is allowed to forward.
 *
 * Only the resources Orbitra's UI actually requests are listed, so the demo cannot be used
 * as a free general-purpose TMDB API (every forwarded call costs a function invocation and
 * spends the server's TMDB quota). Add a pattern here when the app starts using a new
 * endpoint.
 *
 * @module server/utils/tmdbAllowlist
 */

const ID = '\\d{1,9}'
const SMALL = '\\d{1,4}'

const ALLOWED_PATTERNS: RegExp[] = [
  // Feeds and charts
  /^trending\/(all|movie|tv|person)\/(day|week)$/,
  /^(movie|tv)\/(now_playing|upcoming|popular|top_rated|on_the_air|airing_today)$/,
  /^discover\/(movie|tv)$/,
  /^search\/(multi|movie|tv|person)$/,
  /^genre\/(movie|tv)\/list$/,
  /^watch\/providers\/(movie|tv)$/,

  // Detail payloads (+ sub-resources)
  new RegExp(`^(movie|tv)/${ID}$`),
  new RegExp(`^(movie|tv)/${ID}/(credits|aggregate_credits|watch/providers|videos|images|external_ids|recommendations|similar)$`),
  new RegExp(`^tv/${ID}/season/${SMALL}(/credits)?$`),
  new RegExp(`^tv/${ID}/season/${SMALL}/episode/${SMALL}$`),
  new RegExp(`^person/${ID}(/(combined_credits|images|external_ids))?$`),
  new RegExp(`^collection/${ID}$`),
]

/**
 * Whether a normalized TMDB resource path (no leading slash, no query) may be proxied.
 *
 * @param resourcePath - e.g. `movie/550` or `tv/1399/season/1`
 */
export function isAllowedTmdbPath(resourcePath: string): boolean {
  return ALLOWED_PATTERNS.some(re => re.test(resourcePath))
}

const DISCOVER_PARAMS = [
  'page',
  'sort_by',
  'vote_count.gte',
  'vote_average.gte',
  'with_genres',
  'with_watch_providers',
  'with_watch_monetization_types',
  'watch_region',
  'certification',
  'certification.gte',
  'certification.lte',
  'certification_country',
  'primary_release_year',
  'primary_release_date.gte',
  'primary_release_date.lte',
  'first_air_date_year',
  'first_air_date.gte',
  'first_air_date.lte',
  'with_runtime.gte',
  'with_runtime.lte',
]

/** Query params forwarded per resource; the first matching pattern wins. */
const ALLOWED_PARAMS: Array<[RegExp, string[]]> = [
  [/^discover\//, DISCOVER_PARAMS],
  [/^search\//, ['query', 'page']],
  [/^trending\//, ['page']],
  [/^(movie|tv)\/[a-z_]+$/, ['page']],
  [/^(movie|tv)\/\d+\/(recommendations|similar)$/, ['page']],
  [/^watch\/providers\//, ['watch_region']],
  [/^(movie|tv|person)\/\d+$/, ['append_to_response']],
]

/** Sub-resources the detail pages bundle (see `*_APPEND` in `composables/useTmdb.ts`). */
const ALLOWED_APPENDS = new Set([
  'credits',
  'images',
  'videos',
  'recommendations',
  'similar',
  'external_ids',
  'combined_credits',
])

/**
 * Reduce a client query to the params Orbitra uses for this resource.
 *
 * Unknown params are dropped rather than rejected, so `?utm_source=…` or `?junk=1` resolves
 * to the same cache entry as the plain URL instead of causing another TMDB call.
 *
 * @param resourcePath - Allowed TMDB path, e.g. `movie/550`
 * @param query - Raw incoming query
 */
export function pickAllowedTmdbQuery(
  resourcePath: string,
  query: Record<string, unknown>,
): Record<string, string> {
  const allowed = ALLOWED_PARAMS.find(([re]) => re.test(resourcePath))?.[1] ?? []
  const out: Record<string, string> = {}
  for (const key of allowed) {
    const raw = query[key]
    const value = Array.isArray(raw) ? raw[0] : raw
    if (value === undefined || value === null || value === '') continue
    out[key] = String(value)
  }
  if (out.append_to_response) {
    const appends = new Set(out.append_to_response.split(',').filter(a => ALLOWED_APPENDS.has(a)))
    if (appends.size) out.append_to_response = [...appends].sort().join(',')
    else delete out.append_to_response
  }
  return out
}

/** TMDB never returns more than 500 pages; anything above is a crawler walking the API. */
export const TMDB_MAX_PAGE = 500
