/**
 * Local movie ratings / "seen" markers for collection progress.
 * Stored in localStorage and read in the browser only.
 * Rating scale: 1–10. Having a score counts as "seen" for collection completeness.
 *
 * @module composables/useMovieRatings
 */

/** Older versions also kept ratings in a cookie. It is read once, then removed. */
const COOKIE_NAME = 'orbitra_movie_ratings'
const STORAGE_KEY = 'orbitra_movie_ratings'

/** Per-movie entry: score 1–10, ISO timestamp when set. */
export interface MovieRatingEntry {
  score: number
  updatedAt: string
}

export type MovieRatingsMap = Record<string, MovieRatingEntry>

/** Shared across useMovieRatings() calls in one app instance (client). */
const ratingsState = ref<MovieRatingsMap>({})
let hydrated = false

function clampScore(n: number): number | null {
  if (!Number.isFinite(n)) return null
  const s = Math.round(n)
  if (s < 1 || s > 10) return null
  return s
}

function movieKey(id: string | number): string {
  return String(id)
}

/**
 * Parse stored JSON into a ratings map (invalid entries dropped).
 */
export function parseRatingsMap(raw: unknown): MovieRatingsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: MovieRatingsMap = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d+$/.test(k)) continue
    if (!v || typeof v !== 'object') continue
    const score = clampScore(Number((v as MovieRatingEntry).score))
    if (score == null) continue
    const updatedAt
      = typeof (v as MovieRatingEntry).updatedAt === 'string'
        ? (v as MovieRatingEntry).updatedAt
        : new Date().toISOString()
    out[k] = { score, updatedAt }
  }
  return out
}

function readLocalStorage(): MovieRatingsMap {
  if (!import.meta.client) return {}
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    return parseRatingsMap(JSON.parse(raw))
  }
  catch {
    return {}
  }
}

function parseOldCookie(raw: unknown): MovieRatingsMap {
  try {
    return parseRatingsMap(typeof raw === 'string' ? JSON.parse(raw) : raw)
  }
  catch {
    return {}
  }
}

function writeLocalStorage(map: MovieRatingsMap) {
  if (!import.meta.client) return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map))
  }
  catch {
    /* quota / private mode */
  }
}

/**
 * Composable for user ratings keyed by TMDB movie id.
 * Prefer reading `ratings` (reactive map) in templates; `getRating` also tracks it.
 */
export function useMovieRatings() {
  const oldCookie = useCookie<unknown>(COOKIE_NAME, { default: () => null })

  function persist(map: MovieRatingsMap) {
    ratingsState.value = map
    writeLocalStorage(map)
  }

  function hydrateOnce() {
    if (hydrated) return
    hydrated = true
    ratingsState.value = { ...parseOldCookie(oldCookie.value), ...readLocalStorage() }
    writeLocalStorage(ratingsState.value)
    oldCookie.value = null
  }

  // Never on the server: this state is shared by every visitor there. Waiting for mount also
  // keeps the first client render equal to the server's HTML.
  onMounted(hydrateOnce)

  const ratings = computed(() => ratingsState.value)

  function getRating(movieId: string | number): MovieRatingEntry | null {
    return ratingsState.value[movieKey(movieId)] || null
  }

  /** String score for <select> binding (options are always strings). */
  function getRatingScoreString(movieId: string | number): string {
    const e = getRating(movieId)
    return e ? String(e.score) : ''
  }

  function hasRated(movieId: string | number): boolean {
    return !!getRating(movieId)
  }

  /**
   * Set or update a rating (1–10). Returns false if score is out of range.
   */
  function rateMovie(movieId: string | number, score: number): boolean {
    const s = clampScore(score)
    if (s == null) return false
    const next = {
      ...ratingsState.value,
      [movieKey(movieId)]: {
        score: s,
        updatedAt: new Date().toISOString(),
      },
    }
    persist(next)
    return true
  }

  function clearRating(movieId: string | number) {
    const key = movieKey(movieId)
    const next = { ...ratingsState.value }
    const { [key]: _removed, ...rest } = next
    persist(rest)
  }

  /**
   * Progress across a list of TMDB movie ids (collection parts).
   */
  function progressForIds(ids: Array<string | number>): {
    total: number
    rated: number
    complete: boolean
    percent: number
    scores: Array<{ id: number, score: number | null }>
  } {
    const list = ids.map(id => Number(id)).filter(n => Number.isFinite(n) && n > 0)
    let rated = 0
    const map = ratingsState.value
    const scores = list.map((id) => {
      const entry = map[movieKey(id)]
      if (entry) rated += 1
      return { id, score: entry?.score ?? null }
    })
    const total = list.length
    return {
      total,
      rated,
      complete: total > 0 && rated === total,
      percent: total ? Math.round((rated / total) * 100) : 0,
      scores,
    }
  }

  return {
    ratings,
    getRating,
    getRatingScoreString,
    hasRated,
    rateMovie,
    clearRating,
    progressForIds,
  }
}
