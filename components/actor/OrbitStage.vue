<template>
  <div class="orbit-stage space-y-3">
    <div class="flex flex-wrap items-center gap-2 sm:justify-between">
      <h2 v-if="showTitle" class="w-full text-xl sm:text-2xl font-black text-slate-100">
        {{ title }}
      </h2>
      <ActorOrbitFilters
        v-model:media="media"
        v-model:rank="rank"
        v-model:year-from="yearFrom"
        v-model:year-to="yearTo"
        :year-span="insights?.yearSpan"
        :truncated="truncated"
        @expand="expandDensity"
      />
      <button
        type="button"
        class="orbit-tool"
        :disabled="shareBusy"
        :title="shareTitle"
        @click="shareOrbit"
      >
        {{ shareLabel }}
      </button>
    </div>

    <!-- The outer box keeps the page still while the canvas is shown over the whole window -->
    <div class="orbit-canvas">
      <Teleport to="body" :disabled="!expanded">
        <div
          :class="expanded ? 'fixed inset-0 z-[100] bg-slate-950' : 'absolute inset-0'"
        >
          <ActorGraph
            v-model:animate="animate"
            v-model:expanded="expanded"
            :person-id="personId"
            :person-name="personName"
            :max-projects="maxProjects"
            :top-cast-per-project="topCast"
            :media="media"
            :rank="rank"
            :year-from="yearFrom"
            :year-to="yearTo"
            :selected-id="selectedId"
            @select="onSelect"
            @insights="onInsights"
            @built="onBuilt"
            @loading="loading = $event"
          />

          <button
            v-if="!listOpen"
            type="button"
            class="orbit-tool absolute left-3 top-3 z-10"
            aria-haspopup="true"
            :aria-expanded="false"
            @click="listOpen = true"
          >
            <span aria-hidden="true">☰</span> Browse
            <span v-if="nodes.length" class="tabular-nums text-slate-500">{{ nodes.length - 1 }}</span>
          </button>
          <Transition name="fade-swap">
            <ActorOrbitNodeList
              v-if="listOpen"
              class="absolute left-3 top-3 z-20 w-72 max-w-[calc(100%-4.5rem)] max-h-[calc(100%-1.5rem)]"
              :nodes="nodes"
              :selected-id="selectedId"
              :loading="loading"
              @select="onSelectFromList"
              @close="listOpen = false"
            />
          </Transition>
          <Transition name="orbit-card">
            <ActorOrbitNodePanel
              v-if="selectedNode"
              class="absolute z-20 inset-x-2 bottom-2 sm:left-auto sm:right-3 sm:bottom-3 sm:w-80"
              :node="selectedNode"
              :shared-titles="sharedForSelected"
              @recenter="onRecenter"
              @close="onSelect(null)"
            />
          </Transition>
        </div>
      </Teleport>
    </div>

    <ActorOrbitInsightsPanel
      :insights="insights"
      :loading="loading"
      :selected-id="selectedId"
      @select="onSelectPerson"
    />
  </div>
</template>

<script setup lang="ts">
import type { GraphNode, GraphPayload, OrbitMediaFilter, OrbitRankMode } from '~/utils/orbitTypes'
import type { OrbitSimNode } from '~/utils/orbitSimTypes'
import { orbitGraphDefaults } from '~/utils/orbitSim'
import {
  orbitQueryFromRouteQuery,
  orbitQueryToRoutePatch,
} from '~/utils/orbitQuery'

const props = defineProps<{
  personId: number | string
  personName?: string
  /** Sync filters/selection to the route query */
  syncRoute?: boolean
  /** Off where the page heading already names the person. */
  showTitle?: boolean
}>()

const route = useRoute()
const router = useRouter()
/** Lets the next orbit page show the name at once instead of waiting for the person request. */
const nameHint = useOrbitNameHint()

const caps = orbitGraphDefaults(import.meta.client ? window.innerWidth : 1024)
const maxProjects = ref(caps.maxProjects)
const topCast = ref(caps.topCastPerProject)

const media = ref<OrbitMediaFilter>('all')
const rank = ref<OrbitRankMode>('popular')
const yearFrom = ref<number | null>(null)
const yearTo = ref<number | null>(null)

const insights = ref<GraphPayload['insights'] | null>(null)
const truncated = ref(false)
const loading = ref(true)
const listOpen = ref(false)
/** Canvas shown over the whole window. */
const expanded = ref(false)
const nodes = ref<GraphNode[]>([])
const selectedId = ref<string | null>(null)
const selectedNode = ref<OrbitSimNode | GraphNode | null>(null)
/** Physics motion — off by default; user opt-in (not URL-synced). */
const animate = ref(false)
const shareBusy = ref(false)
const shareFeedback = ref<'idle' | 'copied' | 'shared' | 'failed'>('idle')
let shareFeedbackTimer: ReturnType<typeof setTimeout> | null = null

const title = computed(() =>
  props.personName ? `${props.personName}'s orbit` : 'Orbit graph',
)

const shareLabel = computed(() => {
  if (shareFeedback.value === 'copied') return 'Link copied'
  if (shareFeedback.value === 'shared') return 'Shared'
  if (shareFeedback.value === 'failed') return 'Copy failed'
  return 'Share link'
})

const shareTitle = computed(() =>
  'Copy a shareable URL for this orbit (filters + selected node)',
)

function buildShareUrl(): string {
  if (!import.meta.client) return ''
  // Canonical share target is always /orbit/:id so links open the dedicated orbit page.
  const patch = orbitQueryToRoutePatch(
    {
      maxProjects: maxProjects.value,
      topCast: topCast.value,
      media: media.value,
      rank: rank.value,
      yearFrom: yearFrom.value,
      yearTo: yearTo.value,
    },
    { maxProjects: caps.maxProjects, topCast: caps.topCastPerProject },
  )
  const query: Record<string, string> = {}
  for (const [k, v] of Object.entries(patch)) {
    if (v != null && v !== '') query[k] = v
  }
  if (selectedId.value) query.node = selectedId.value
  const qs = new URLSearchParams(query).toString()
  const path = `/orbit/${props.personId}${qs ? `?${qs}` : ''}`
  return new URL(path, window.location.origin).href
}

async function shareOrbit() {
  if (!import.meta.client || shareBusy.value) return
  shareBusy.value = true
  const url = buildShareUrl()
  try {
    // Prefer native share on mobile; fall back to clipboard.
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: title.value,
          text: `${title.value} on Orbitra`,
          url,
        })
        setShareFeedback('shared')
        return
      }
      catch (err: unknown) {
        // User cancel — don't treat as failure; try clipboard only if not AbortError.
        if (err instanceof DOMException && err.name === 'AbortError') return
      }
    }
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url)
      setShareFeedback('copied')
      return
    }
    // Legacy fallback
    const ta = document.createElement('textarea')
    ta.value = url
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.left = '-9999px'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    setShareFeedback(ok ? 'copied' : 'failed')
  }
  catch {
    setShareFeedback('failed')
  }
  finally {
    shareBusy.value = false
  }
}

function setShareFeedback(state: 'copied' | 'shared' | 'failed') {
  shareFeedback.value = state
  if (shareFeedbackTimer) clearTimeout(shareFeedbackTimer)
  shareFeedbackTimer = setTimeout(() => {
    shareFeedback.value = 'idle'
  }, 2200)
}

onBeforeUnmount(() => {
  if (shareFeedbackTimer) clearTimeout(shareFeedbackTimer)
})

const sharedForSelected = computed(() => {
  const n = selectedNode.value
  if (!n || (n.type !== 'repeat' && n.type !== 'costar')) return []
  const collab = insights.value?.topCollaborators?.find(c => c.tmdbId === n.tmdbId)
  return collab?.sharedTitles || []
})

function readRoute() {
  if (!props.syncRoute) return
  const q = orbitQueryFromRouteQuery(route.query as Record<string, unknown>, {
    maxProjects: caps.maxProjects,
    topCast: caps.topCastPerProject,
  })
  media.value = q.media
  rank.value = q.rank
  yearFrom.value = q.yearFrom
  yearTo.value = q.yearTo
  maxProjects.value = q.maxProjects
  topCast.value = q.topCast
  selectedId.value = typeof route.query.node === 'string' ? route.query.node : null
}
readRoute()

// The stage stays mounted while the user hops between people, so pick up the new URL's state.
watch(() => props.personId, () => {
  selectedNode.value = null
  selectedId.value = null
  readRoute()
})

function pushRoute() {
  if (!props.syncRoute) return
  const patch = orbitQueryToRoutePatch(
    {
      maxProjects: maxProjects.value,
      topCast: topCast.value,
      media: media.value,
      rank: rank.value,
      yearFrom: yearFrom.value,
      yearTo: yearTo.value,
    },
    { maxProjects: caps.maxProjects, topCast: caps.topCastPerProject },
  )
  router.replace({
    query: {
      ...route.query,
      ...patch,
      node: selectedId.value || undefined,
      view: route.query.view || 'orbit',
    },
  })
}

watch([media, rank, yearFrom, yearTo, maxProjects, topCast, selectedId], () => {
  pushRoute()
})

function onSelect(node: OrbitSimNode | null) {
  selectedNode.value = node
  selectedId.value = node?.id || null
}

watch(expanded, (on) => {
  document.documentElement.style.overflow = on ? 'hidden' : ''
})

function onWindowKey(e: KeyboardEvent) {
  if (e.key === 'Escape') onEscape()
}
onMounted(() => window.addEventListener('keydown', onWindowKey))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onWindowKey)
  document.documentElement.style.overflow = ''
})

/** Escape backs out one layer at a time. */
function onEscape() {
  if (selectedNode.value) onSelect(null)
  else if (listOpen.value) listOpen.value = false
  else expanded.value = false
}

function onSelectPerson(tmdbId: number) {
  const node = nodes.value.find(n => n.id === `person-${tmdbId}`)
  if (node) onSelectFromList(node)
}

function onSelectFromList(node: GraphNode) {
  // On a phone the list covers the node it just picked.
  if (window.innerWidth < 640) listOpen.value = false
  selectedNode.value = node as OrbitSimNode
  selectedId.value = node.id
}

function onInsights(val: GraphPayload['insights'] | null) {
  insights.value = val
}

function onBuilt(graph: GraphPayload) {
  truncated.value = !!graph.truncated
  nodes.value = graph.nodes || []
  // re-bind selection if still present
  if (selectedId.value) {
    const n = graph.nodes.find(x => x.id === selectedId.value)
    selectedNode.value = n || null
    if (!n) selectedId.value = null
  }
}

function expandDensity() {
  maxProjects.value = Math.min(40, maxProjects.value + 8)
  topCast.value = Math.min(12, topCast.value + 2)
}

function onRecenter(tmdbId: number) {
  const name = selectedNode.value?.label
  if (name) nameHint.value = { id: String(tmdbId), name }
  // Keep the filters, except the era: the next person may have nothing in that decade.
  const filters = orbitQueryToRoutePatch(
    {
      maxProjects: maxProjects.value,
      topCast: topCast.value,
      media: media.value,
      rank: rank.value,
      yearFrom: null,
      yearTo: null,
    },
    { maxProjects: caps.maxProjects, topCast: caps.topCastPerProject },
  )
  navigateTo({ path: `/orbit/${tmdbId}`, query: { ...filters, view: 'orbit' } })
}
</script>

<style scoped>
.orbit-card-enter-active,
.orbit-card-leave-active { transition: opacity 0.2s ease, transform 0.25s ease; }
.orbit-card-enter-from,
.orbit-card-leave-to { opacity: 0; transform: translateY(12px); }
@media (prefers-reduced-motion: reduce) {
  .orbit-card-enter-from,
  .orbit-card-leave-to { transform: none; }
}
</style>
