<template>
  <div class="search-page pb-16">
    <!-- Hero search band -->
    <header class="relative overflow-hidden border-b border-slate-800/80">
      <div class="absolute inset-0 bg-gradient-to-b from-indigo-950/40 via-slate-950 to-slate-900" />
      <div class="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-500/15 via-transparent to-transparent" />

      <div class="relative page-shell !pb-10 !pt-10 sm:!pt-14">
        <h1 class="text-3xl sm:text-5xl font-black tracking-tight text-white text-center sm:text-left max-w-2xl">
          Find movies, shows &amp; people
        </h1>
        <p class="mt-3 text-sm sm:text-base text-slate-400 max-w-xl text-center sm:text-left leading-relaxed">
          Filter to what’s streaming in
          <NuxtLink to="/settings" class="text-indigo-300 hover:text-indigo-200 underline-offset-2 hover:underline">{{ watchRegionLabel }}</NuxtLink>,
          or browse
          <NuxtLink to="/discover" class="text-indigo-300 hover:text-indigo-200 underline-offset-2 hover:underline">Discover</NuxtLink>
          and
          <NuxtLink to="/collections" class="text-indigo-300 hover:text-indigo-200 underline-offset-2 hover:underline">Collections</NuxtLink>.
        </p>

        <div class="mt-8 max-w-2xl mx-auto sm:mx-0">
          <label class="sr-only" for="orbitra-search-input">Search query</label>
          <div
            class="flex items-center gap-3 rounded-2xl bg-slate-900/90 ring-1 ring-slate-700/80 focus-within:ring-2 focus-within:ring-indigo-400/60 shadow-xl shadow-black/30 px-4 py-3 sm:px-5 sm:py-3.5 transition-shadow"
          >
            <span class="text-slate-500 shrink-0 text-lg" aria-hidden="true">⌕</span>
            <input
              id="orbitra-search-input"
              ref="inputEl"
              v-model="query"
              type="search"
              autocomplete="off"
              autocorrect="off"
              spellcheck="false"
              class="flex-1 min-w-0 bg-transparent text-base sm:text-lg text-slate-100 placeholder:text-slate-500 focus:outline-none"
              placeholder="Try Inception, Breaking Bad, Nolan…"
            />
            <button
              v-if="query"
              type="button"
              class="text-xs font-semibold text-slate-400 hover:text-white shrink-0 px-2 py-1 rounded-md hover:bg-slate-800"
              @click="clearQuery"
            >
              Clear
            </button>
          </div>
          <p class="mt-2 text-xs text-slate-500">
            Type at least 3 characters.
          </p>
        </div>

        <!-- Filters -->
        <div class="mt-6 flex flex-col sm:flex-row flex-wrap gap-4 sm:items-center">
          <div class="flex flex-wrap gap-2" role="group" aria-label="Result type">
            <button
              v-for="t in typeFilters"
              :key="t.id"
              type="button"
              class="rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ring-1"
              :class="mediaFilter === t.id
                ? 'bg-indigo-500 text-white ring-indigo-400/50'
                : 'bg-slate-900/60 text-slate-400 ring-slate-700/80 hover:text-slate-200 hover:ring-slate-600'"
              @click="setFilters({ type: t.id })"
            >
              {{ t.label }}
            </button>
          </div>

          <div class="hidden sm:block h-6 w-px bg-slate-700/80" aria-hidden="true" />

          <label class="inline-flex items-center gap-2.5 cursor-pointer select-none text-sm text-slate-300">
            <button
              type="button"
              role="switch"
              :aria-checked="streamingOnly"
              class="relative inline-flex h-7 w-12 shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              :class="streamingOnly ? 'bg-indigo-500' : 'bg-slate-600'"
              @click="setFilters({ streaming: streamingOnly ? '' : '1' })"
            >
              <span
                class="pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition"
                :class="streamingOnly ? 'translate-x-5' : 'translate-x-0'"
              />
            </button>
            <span>
              Streaming only
              <span class="text-slate-500 text-xs">({{ watchRegionLabel }})</span>
            </span>
          </label>

        </div>

        <p v-if="streamingOnly" class="mt-3 text-xs text-slate-500 max-w-xl">
          Only titles with a subscription stream in your country. People are hidden while this is on.
        </p>
      </div>
    </header>

    <div class="page-shell !pt-8">
      <!-- Idle / empty query -->
      <div
        v-if="!activeQuery"
        class="rounded-2xl border border-slate-800/80 bg-slate-900/40 px-6 py-12 sm:py-16 text-center"
      >
        <p class="text-lg text-slate-300 font-medium">Start typing to search</p>
        <p class="mt-2 text-sm text-slate-500 max-w-md mx-auto">
          Or browse instead.
        </p>
        <div class="mt-6 flex flex-wrap justify-center gap-3">
          <NuxtLink to="/discover" class="btn-primary text-sm">Discover by service</NuxtLink>
          <NuxtLink to="/collections" class="btn-secondary text-sm !bg-slate-800">Collections</NuxtLink>
          <NuxtLink to="/100" class="btn-secondary text-sm !bg-slate-800">Top 100</NuxtLink>
        </div>
      </div>

      <template v-else>
        <div class="flex flex-wrap items-end justify-between gap-3 mb-6">
          <div>
            <h2 class="text-xl sm:text-2xl font-bold text-slate-100">
              <template v-if="loading">Searching…</template>
              <template v-else-if="error">Something went wrong</template>
              <template v-else-if="filteredResults.length">
                {{ filteredResults.length }} result{{ filteredResults.length === 1 ? '' : 's' }}
              </template>
              <template v-else>No matches</template>
            </h2>
            <p class="text-sm text-slate-500 mt-0.5">
              for “{{ activeQuery }}”
              <span v-if="mediaFilter !== 'all'"> · {{ mediaFilterLabel }}</span>
              <span v-if="streamingOnly"> · streaming in {{ watchRegionLabel }}</span>
            </p>
          </div>
        </div>

        <div class="relative">
          <Transition name="sk-swap">
            <div v-if="loading">
              <SkeletonPosterGrid :count="12" />
              <p v-if="streamingOnly" class="text-center text-xs text-slate-500 mt-4">
                Checking availability in {{ watchRegionLabel }}…
              </p>
            </div>

            <div
              v-else-if="error"
              class="rounded-2xl border border-slate-800 bg-slate-900/50 px-6 py-10 text-center"
            >
              <p class="text-slate-300">{{ error }}</p>
              <button type="button" class="btn-primary mt-4 text-sm" @click="search">
                Try again
              </button>
            </div>

            <div v-else-if="filteredResults.length">
              <div class="poster-grid">
                <HomePosterCard
                  v-for="item in filteredResults"
                  :key="(item.media_type || 'x') + '-' + item.id"
                  :item="item"
                />
              </div>
              <div class="mt-10 flex justify-center">
                <button
                  type="button"
                  class="btn-primary"
                  :disabled="loadingMore"
                  @click="getMore"
                >
                  {{ loadingMore ? 'Loading…' : 'Load more results' }}
                </button>
              </div>
            </div>

            <div
              v-else
              class="rounded-2xl border border-slate-800/80 bg-slate-900/40 px-6 py-12 text-center"
            >
              <p class="text-lg text-slate-300">No results for “{{ activeQuery }}”</p>
              <p class="mt-2 text-sm text-slate-500 max-w-sm mx-auto">
                <template v-if="streamingOnly">
                  Try turning off streaming only, or change country in Settings.
                </template>
                <template v-else-if="mediaFilter !== 'all'">
                  Try “All types”, or a different spelling.
                </template>
                <template v-else>
                  Check the spelling, or browse Discover instead.
                </template>
              </p>
            </div>
          </Transition>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
useHead({ title: 'Search — Orbitra' })

const { watchRegion, watchRegionLabel } = useWatchRegion()

const inputEl = ref<HTMLInputElement | null>(null)
const { filters, setFilters } = useRouteFilters({ q: '', type: 'all', streaming: '' })
const { savedPages, savePages } = useLoadedPages()
const query = ref(filters.value.q)
/** What this page last wrote to the address itself. */
let syncedQuery = filters.value.q
const streamingOnly = computed(() => filters.value.streaming === '1')
const mediaFilter = computed(() =>
  typeFilters.find(t => t.id === filters.value.type)?.id ?? 'all',
)
const results = ref<TmdbMediaItem[]>([])
const loading = ref(query.value.trim().length > 2)
const error = ref<string | null>(null)
const searched = ref(false)
const nextPage = ref(2)
const loadingMore = ref(false)
let _debounceTimer: ReturnType<typeof setTimeout> | null = null

const typeFilters = [
  { id: 'all', label: 'All types' },
  { id: 'movie', label: 'Movies' },
  { id: 'tv', label: 'TV' },
  { id: 'person', label: 'People' },
]

const activeQuery = computed(() => (query.value || '').trim())

const mediaFilterLabel = computed(() =>
  typeFilters.find(t => t.id === mediaFilter.value)?.label || '',
)

const filteredResults = computed(() => {
  const list = results.value || []
  if (mediaFilter.value === 'all') return list
  return list.filter((item) => {
    const t = (item.media_type || '').toLowerCase()
    if (mediaFilter.value === 'movie') return t === 'movie' || (!t && item.title)
    if (mediaFilter.value === 'tv') return t === 'tv' || (!t && item.name && !item.title)
    if (mediaFilter.value === 'person') return t === 'person'
    return true
  })
})

function clearQuery() {
  query.value = ''
  results.value = []
  searched.value = false
  error.value = null
  nextTick(() => inputEl.value?.focus?.())
}

function syncQuery(q: string) {
  syncedQuery = q
  return setFilters({ q })
}

function scheduleSearch() {
  if (_debounceTimer) clearTimeout(_debounceTimer)
  const q = activeQuery.value
  if (q.length <= 2) {
    syncQuery('')
    results.value = []
    searched.value = false
    error.value = null
    loading.value = false
    nextPage.value = 2
    return
  }
  _debounceTimer = setTimeout(() => search(), 300)
}

watch(query, () => scheduleSearch())
// The address changed without typing, e.g. the Search tab was tapped again.
watch(() => filters.value.q, (q) => {
  if (q !== syncedQuery) query.value = q
})
watch(streamingOnly, () => {
  if (activeQuery.value.length > 2) scheduleSearch()
})
watch(watchRegion, () => {
  if (streamingOnly.value && activeQuery.value.length > 2) scheduleSearch()
})

onMounted(() => {
  // Coming back to a search: show its results and leave the phone keyboard closed.
  if (activeQuery.value.length > 2) search()
  else inputEl.value?.focus?.()
})

onBeforeUnmount(() => {
  if (_debounceTimer) clearTimeout(_debounceTimer)
})

async function applyStreamingFilter(list: TmdbMediaItem[]) {
  if (!streamingOnly.value) return list
  const { filterStreamingOnly } = useTmdb()
  return filterStreamingOnly(list, watchRegion.value)
}

async function search() {
  const { searchMulti } = useTmdb()
  const q = activeQuery.value
  if (q.length <= 2) return

  loading.value = true
  error.value = null
  searched.value = true
  await syncQuery(q)
  const pageCount = savedPages()
  try {
    const pages = await Promise.all(
      Array.from({ length: pageCount }, (_, i) => searchMulti(q, i ? { page: i + 1 } : {})),
    )
    const [first = [], ...more] = pages.map(p => p.results || [])
    let list = first.slice().sort((a, b) => (b.vote_count || 0) - (a.vote_count || 0))
    list = list.concat(...more)
    list = await applyStreamingFilter(list)
    // A newer search has taken over while this one was loading.
    if (q !== activeQuery.value) return
    results.value = list
    nextPage.value = pageCount + 1
  }
  catch (e: any) {
    error.value = e?.statusMessage || e?.message || 'Search failed.'
    results.value = []
  }
  finally {
    loading.value = false
  }
}

async function getMore() {
  const { searchMulti } = useTmdb()
  const q = activeQuery.value
  if (!q) return
  loadingMore.value = true
  try {
    const page = nextPage.value
    const data = await searchMulti(q, { page })
    nextPage.value++
    savePages(page)
    let extra = data.results || []
    extra = await applyStreamingFilter(extra)
    results.value = [...results.value, ...extra]
  }
  catch {
    /* ignore pagination errors */
  }
  finally {
    loadingMore.value = false
  }
}
</script>
