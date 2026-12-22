<template>
  <div class="actor-graph relative h-full w-full overflow-hidden bg-slate-950">
    <canvas
      ref="canvas"
      class="absolute inset-0 block h-full w-full select-none transition-opacity duration-300"
      :class="[cursorClass, loading && !showRings ? 'opacity-40' : '']"
      :style="{ touchAction: expanded ? 'none' : 'pan-y' }"
      role="img"
      :aria-label="ariaLabel"
      :aria-busy="loading"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp($event)"
      @pointercancel="onPointerUp($event)"
      @pointerleave="onPointerLeave"
      @wheel="onWheel"
      @click="onClick"
    />

    <!-- First load, or waiting for the next person's orbit: rings around the (empty or occupied) center -->
    <Transition name="orbit-fade">
      <div v-if="loading && showRings" class="absolute inset-0 pointer-events-none">
        <SkeletonOrbitRings :center="!recentering" />
      </div>
    </Transition>
    <Transition name="orbit-fade">
      <p
        v-if="loading"
        role="status"
        class="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 max-w-[80%] truncate rounded-full bg-slate-900/90 px-3.5 py-1.5 text-xs text-slate-300 ring-1 ring-slate-700/70 pointer-events-none"
      >
        {{ statusText }}
      </p>
    </Transition>

    <div
      v-if="error"
      class="absolute inset-0 flex items-center justify-center bg-slate-950/90 z-10 px-4 text-center"
    >
      <div>
        <p class="text-sm text-rose-300 mb-3">{{ error }}</p>
        <button type="button" class="btn-secondary" @click="loadGraph()">Retry</button>
      </div>
    </div>

    <div class="absolute top-3 right-3 flex flex-col gap-1.5 z-10">
      <button type="button" class="ctrl-btn" :title="expanded ? 'Close full view' : 'Open full view'" :aria-pressed="expanded" @click="emit('update:expanded', !expanded)">
        {{ expanded ? '✕' : '⛶' }}
      </button>
      <button type="button" class="ctrl-btn" title="Zoom in" @click="zoomTo(1.25)">+</button>
      <button type="button" class="ctrl-btn" title="Zoom out" @click="zoomTo(0.8)">−</button>
      <button type="button" class="ctrl-btn" title="Fit whole orbit" @click="fitView">⊡</button>
      <button
        type="button"
        class="ctrl-btn text-xs"
        :class="{ 'ring-2 ring-indigo-400': animate }"
        :title="animate ? 'Stop the orbit turning' : 'Let the orbit turn'"
        :aria-pressed="animate"
        @click="toggleAnimate"
      >{{ animate ? '❚❚' : '▶' }}</button>
    </div>

    <div class="absolute bottom-3 left-3 z-[5] hidden sm:flex items-center gap-3 text-[11px] text-slate-400 pointer-events-none select-none">
      <span class="flex items-center gap-1.5"><span class="h-2 w-2 rounded-full bg-amber-500" /> Title</span>
      <span class="flex items-center gap-1.5"><span class="h-2 w-2 rounded-full bg-rose-400" /> Worked together 2+ times</span>
      <span class="flex items-center gap-1.5"><span class="h-2 w-2 rounded-full bg-emerald-500" /> Co-star</span>
      <span class="hidden lg:inline text-slate-500">{{ expanded ? 'Scroll to zoom' : 'Ctrl or ⌘ + scroll to zoom' }} · drag to move</span>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Canvas force-directed orbit — render-only.
 * Topology: GET /api/actors/:id/graph. Layout physics: utils/orbitSim. Animation: utils/orbitMotion.
 *
 * Changing `personId` does not reset the canvas. If the new person is on screen they glide to
 * the center right away, and their orbit unfolds around them when it arrives.
 */
import {
  buildAdjacency,
  fitCameraToNodes,
  neighborhoodOf,
  orbitNodeRadius,
  orbitRings,
  orbitStretch,
  seedOrbitLayout,
  stepOrbitPhysics,
  stepStretchedOrbit,
  stretchOrbit,
  tmdbImageUrl,
} from '~/utils/orbitSim'
import {
  alignLayout,
  assignViews,
  createCamera,
  snapNode,
  spreadAround,
  stepCamera,
  stepLinkFade,
  stepNodeFade,
  stepNodePosition,
} from '~/utils/orbitMotion'
import type { OrbitCamera } from '~/utils/orbitMotion'
import type { OrbitRings, OrbitStretch } from '~/utils/orbitSim'
import type { OrbitSimLink, OrbitSimNode } from '~/utils/orbitSimTypes'
import type { GraphPayload, OrbitGraphQuery } from '~/utils/orbitTypes'
import { orbitQueryToApiParams } from '~/utils/orbitQuery'

const props = withDefaults(defineProps<{
  personId: number | string
  personName?: string
  /** Shown over the whole window: scrolling zooms, since there is no page to scroll. */
  expanded?: boolean
  maxProjects?: number
  topCastPerProject?: number
  media?: 'all' | 'movie' | 'tv'
  rank?: 'popular' | 'recent' | 'top_rated' | 'hybrid'
  yearFrom?: number | null
  yearTo?: number | null
  selectedId?: string | null
  /**
   * When true, the force simulation keeps ticking (living graph).
   * Default off — static settled layout; user can opt in via the ▶ control.
   */
  animate?: boolean
}>(), {
  personName: '',
  expanded: false,
  maxProjects: 24,
  topCastPerProject: 8,
  media: 'all',
  rank: 'popular',
  yearFrom: null,
  yearTo: null,
  selectedId: null,
  animate: false,
})

const emit = defineEmits<{
  'select': [node: OrbitSimNode | null]
  'built': [graph: GraphPayload]
  'insights': [insights: GraphPayload['insights'] | null]
  'loading': [value: boolean]
  'update:animate': [value: boolean]
  'update:expanded': [value: boolean]
}>()

const canvas = ref<HTMLCanvasElement | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)
/** True from the moment a person on screen is made the center until their orbit arrives. */
const recentering = ref(false)
/** Rings stand in for a missing graph; filter changes keep the current graph visible instead. */
const showRings = ref(true)
const statusText = computed(() =>
  props.personName ? `Mapping ${props.personName}'s orbit…` : 'Mapping orbit…',
)
const nodeCount = ref(0)
const selectedIdLocal = ref<string | null>(null)
const hoverId = ref<string | null>(null)
const cursorClass = ref('cursor-grab')
const didDrag = ref(false)

const ariaLabel = computed(() =>
  `Co-star orbit graph${nodeCount.value ? ` with ${nodeCount.value} nodes` : ''}`,
)

interface SimState {
  nodes: OrbitSimNode[]
  links: OrbitSimLink[]
  /** Nodes and links of the previous graph that are still fading out. */
  oldNodes: OrbitSimNode[]
  oldLinks: OrbitSimLink[]
  nodeMap: Map<string, OrbitSimNode>
  adj: Map<string, Set<string>>
  camera: ReturnType<typeof createCamera>
  cameraTarget: OrbitCamera
  /** Slow for travelling between people, quick when following the user's zoom. */
  cameraStiffness: number
  drag: { id: string, ox: number, oy: number } | null
  pan: { x: number, y: number, cx: number, cy: number } | null
  /** Drawn positions are still catching up with the layout; physics waits for them. */
  travelling: boolean
  rings: OrbitRings
  stretch: OrbitStretch
  /** Visibility of the guide ellipses. */
  guides: number
  dpr: number
  w: number
  h: number
  alpha: number
  reducedMotion: boolean
}

const CAMERA_TRAVEL = 5
const CAMERA_FOLLOW = 16
/** Radians per second when the orbit is set turning: one lap in about three minutes. */
const TURN_SPEED = 0.035
const DEFAULT_CAMERA: OrbitCamera = { x: 0, y: 0, k: 0.55 }

let sim: SimState | null = null
let lastGraph: GraphPayload | null = null
/** Where the user was looking before a selection moved the camera. */
let cameraBeforeFocus: OrbitCamera | null = null
let images = new Map<string, HTMLImageElement | 'loading' | 'error'>()
let raf = 0
let lastFrame = 0
/** Monotonic token so stale graph responses never boot after a newer load. */
let loadToken = 0

const effectiveSelected = computed(() => props.selectedId ?? selectedIdLocal.value)

watch(
  () => [
    props.personId,
    props.maxProjects,
    props.topCastPerProject,
    props.media,
    props.rank,
    props.yearFrom,
    props.yearTo,
  ],
  ([personId], previous) => { loadGraph(!!previous && personId !== previous[0]) },
  { immediate: true },
)

watch(
  () => props.selectedId,
  (id) => {
    if (id !== undefined) selectedIdLocal.value = id
  },
)

watch([effectiveSelected, hoverId], wake)
watch([effectiveSelected, loading], ([id]) => {
  if (!loading.value) frameSelection(id)
})
watch(loading, value => emit('loading', value), { immediate: true })

let resizeObserver: ResizeObserver | null = null

onMounted(() => {
  if (!canvas.value) return
  resizeObserver = new ResizeObserver(resizeCanvas)
  resizeObserver.observe(canvas.value)
})

onBeforeUnmount(() => {
  loadToken++
  clearTimeout(relayoutTimer)
  resizeObserver?.disconnect()
  cancelAnimationFrame(raf)
  sim = null
})

async function loadGraph(personChanged = false) {
  const token = ++loadToken
  if (personChanged) travelTo(`person-${props.personId}`)
  // Stay on the rings if the previous load never got to show its graph.
  const unfinished = showRings.value && (loading.value || !!error.value)
  showRings.value = personChanged || !sim || unfinished
  loading.value = true
  error.value = null
  try {
    const query: OrbitGraphQuery = {
      maxProjects: props.maxProjects,
      topCast: props.topCastPerProject,
      media: props.media,
      rank: props.rank,
      yearFrom: props.yearFrom,
      yearTo: props.yearTo,
    }
    const graph = await $fetch<GraphPayload>(`/api/actors/${props.personId}/graph`, {
      query: orbitQueryToApiParams(query),
      timeout: 90_000,
    })
    if (token !== loadToken) return
    emit('insights', graph.insights || null)
    emit('built', graph)
    showGraph(graph)
  }
  catch (e: unknown) {
    if (token !== loadToken) return
    const err = e as { statusMessage?: string, message?: string }
    error.value = err?.statusMessage || err?.message || 'Could not build orbit'
    loading.value = false
  }
}

function preloadImage(path: string | null | undefined) {
  if (!path || images.has(path)) return
  images.set(path, 'loading')
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.onload = () => {
    images.set(path, img)
    wake()
  }
  img.onerror = () => {
    images.set(path, 'error')
  }
  img.src = tmdbImageUrl(path, 'w185')
}

function loadedImage(node: OrbitSimNode): HTMLImageElement | null {
  const entry = node.image ? images.get(node.image) : null
  return entry instanceof HTMLImageElement ? entry : null
}

/**
 * First half of a recenter, before the new graph is here: the camera flies to the chosen
 * person, their shared titles stay lit, the old center shrinks to a co-star, the rest fades.
 */
function travelTo(id: string) {
  if (!sim) return
  const next = sim.nodeMap.get(id)
  recentering.value = !!next && !next.hidden
  hoverId.value = null
  sim.drag = null
  sim.pan = null
  if (!next || next.hidden) {
    for (const n of sim.nodes) n.hidden = true
    wake()
    return
  }

  // Make the chosen person the origin of the world, and offset the camera so nothing jumps.
  cameraBeforeFocus = null
  const { x, y } = next.view
  for (const n of [...sim.nodes, ...sim.oldNodes]) {
    n.x -= x
    n.y -= y
    n.view.x -= x
    n.view.y -= y
  }
  sim.camera.x += x * sim.camera.k
  sim.camera.y += y * sim.camera.k
  sim.cameraTarget = { x: 0, y: 0, k: Math.min(1.1, Math.max(0.8, sim.camera.k)) }
  sim.cameraStiffness = CAMERA_TRAVEL

  const keep = neighborhoodOf(sim.adj, id)
  spreadAround(sim.nodes.filter(n => n.type === 'project' && keep.has(n.id)), 170)
  for (const n of sim.nodes) {
    if (n === next) continue
    if (n.type === 'actor') {
      n.type = 'costar'
      n.r = orbitNodeRadius('costar')
      const distance = Math.hypot(n.x, n.y) || 1
      n.x *= 290 / distance
      n.y *= 290 / distance
      n.fx = undefined
      n.fy = undefined
    }
    else if (!keep.has(n.id)) {
      n.hidden = true
      n.x *= 1.15
      n.y *= 1.15
    }
  }
  Object.assign(next, { type: 'actor', r: orbitNodeRadius('actor'), x: 0, y: 0, fx: 0, fy: 0 })
  sim.travelling = true
  wake()
}

/** Lay out a graph and let whatever is on screen flow into it. */
function showGraph(graph: GraphPayload) {
  const el = canvas.value
  if (!el) {
    const token = loadToken
    nextTick(() => {
      if (token === loadToken) showGraph(graph)
    })
    return
  }

  const nodes = (graph.nodes || []).map(n => ({
    ...n,
    r: orbitNodeRadius(n.type, n.r),
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
  })) as unknown as OrbitSimNode[]
  const nodeMap = new Map(nodes.map(n => [n.id, n]))
  const links: OrbitSimLink[] = []
  for (const l of graph.links || []) {
    const source = nodeMap.get(l.sourceId)
    const target = nodeMap.get(l.targetId)
    if (source && target) {
      links.push({ source, target, kind: l.kind, weight: l.weight, focus: 1 })
    }
  }

  const rings = orbitRings(nodes)
  const box = el.getBoundingClientRect()
  const stretch = orbitStretch(box.width, box.height)
  seedOrbitLayout(nodes, links, rings)
  let alpha = 1
  for (let i = 0; i < 180; i++) alpha = stepOrbitPhysics(nodes, links, alpha, rings)

  const onScreen = new Map<string, OrbitSimNode>()
  for (const n of [...(sim?.oldNodes ?? []), ...(sim?.nodes ?? [])]) onScreen.set(n.id, n)
  alignLayout(nodes, onScreen, stretch)
  stretchOrbit(nodes, stretch)
  assignViews(nodes, links, onScreen)

  const oldNodes = [...onScreen.values()].filter(n => !nodeMap.has(n.id) && n.view.alpha > 0)
  for (const n of oldNodes) n.hidden = true
  const fading = new Set(oldNodes)
  const oldLinks = [...(sim?.oldLinks ?? []), ...(sim?.links ?? [])]
    .filter(l => fading.has(l.source) || fading.has(l.target))

  const usedImages = new Set([...nodes, ...oldNodes].map(n => n.image))
  images = new Map([...images].filter(([path]) => usedImages.has(path)))
  for (const n of nodes) preloadImage(n.image)

  const isFirst = !sim
  lastGraph = graph
  cameraBeforeFocus = null
  sim = {
    nodes,
    links,
    oldNodes,
    oldLinks,
    nodeMap,
    adj: buildAdjacency(links),
    camera: sim?.camera ?? createCamera(DEFAULT_CAMERA),
    cameraTarget: DEFAULT_CAMERA,
    cameraStiffness: CAMERA_TRAVEL,
    drag: null,
    pan: null,
    travelling: true,
    rings,
    stretch,
    guides: sim?.guides ?? 0,
    dpr: 1,
    w: 0,
    h: 0,
    alpha,
    reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
  }
  hoverId.value = null
  nodeCount.value = nodes.length
  loading.value = false
  recentering.value = false
  resizeCanvas()
  fitView()
  sim.cameraStiffness = CAMERA_TRAVEL
  // The first graph unfolds in place; there is no earlier view for the camera to travel from.
  if (isFirst) sim.camera = createCamera(sim.cameraTarget)
}

function resizeCanvas() {
  const el = canvas.value
  if (!el || !sim) return
  const before = sim.w / (sim.h || 1)
  const rect = el.getBoundingClientRect()
  sim.w = rect.width
  sim.h = rect.height
  sim.dpr = Math.min(window.devicePixelRatio || 1, 2)
  const width = Math.floor(sim.w * sim.dpr)
  const height = Math.floor(sim.h * sim.dpr)
  if (el.width !== width || el.height !== height) {
    el.width = width
    el.height = height
  }
  // A new shape (full view, rotated phone) deserves a layout that fills it.
  if (before && Math.abs(sim.w / sim.h / before - 1) > 0.02) scheduleRelayout()
  // Resizing clears the canvas, so repaint now instead of flashing an empty frame.
  draw(sim)
  wake()
}

let relayoutTimer: ReturnType<typeof setTimeout> | undefined

function scheduleRelayout() {
  clearTimeout(relayoutTimer)
  relayoutTimer = setTimeout(() => {
    if (!lastGraph || loading.value) return
    showGraph(lastGraph)
    frameSelection(effectiveSelected.value)
  }, 80)
}

function toggleAnimate() {
  emit('update:animate', !props.animate)
}

// Re-energize the sim when the user opts into motion after a settled layout.
watch(
  () => props.animate,
  (on) => {
    if (on && sim && !sim.reducedMotion && sim.alpha < 0.15) {
      sim.alpha = 0.6
    }
    wake()
  },
)

/** Frames only run while something is moving; anything that changes the picture calls this. */
function wake() {
  if (!sim || raf) return
  lastFrame = performance.now()
  raf = requestAnimationFrame(frame)
}

function frame(now: number) {
  raf = 0
  if (!sim) return
  const dt = Math.min(0.1, Math.max(0.001, (now - lastFrame) / 1000))
  lastFrame = now

  // Motion is opt-in: only step physics when animate is on and a11y allows it.
  const physics = props.animate && !sim.reducedMotion
  if (physics && !sim.travelling && !loading.value) {
    sim.alpha = stepStretchedOrbit(
      sim.nodes,
      sim.links,
      sim.alpha,
      sim.rings,
      sim.stretch,
      TURN_SPEED * dt,
    )
    for (const n of sim.nodes) snapNode(n)
  }
  const moving = stepMotion(sim, dt)
  draw(sim)

  if (moving || physics) raf = requestAnimationFrame(frame)
}

/** Advance every eased value by one frame; returns true while anything is still changing. */
function stepMotion(state: SimState, dt: number): boolean {
  let moving = false

  if (state.reducedMotion) {
    Object.assign(state.camera, state.cameraTarget)
    for (const n of state.nodes) snapNode(n)
    state.travelling = false
  }
  else {
    moving = stepCamera(state.camera, state.cameraTarget, state.cameraStiffness, dt)
    if (state.travelling) {
      let travelling = false
      for (const n of state.nodes) travelling = stepNodePosition(n, dt) || travelling
      state.travelling = travelling
      moving ||= travelling
    }
  }

  const focusId = loading.value ? null : effectiveSelected.value || hoverId.value
  const near = neighborhoodOf(state.adj, focusId)
  const isNear = (n: OrbitSimNode) => !focusId || near.has(n.id)
  const named = pickLabels(state, focusId ? near : null)
  const guides = loading.value ? 0 : focusId ? 0.35 : 1
  if (state.guides !== guides) {
    state.guides += (guides - state.guides) * Math.min(1, dt * 6)
    if (Math.abs(guides - state.guides) < 0.01) state.guides = guides
    moving = true
  }
  for (const n of [...state.nodes, ...state.oldNodes]) {
    const target = { focus: isNear(n) ? 1 : 0, photo: loadedImage(n) ? 1 : 0, label: named.has(n.id) ? 1 : 0 }
    moving = stepNodeFade(n, target, dt) || moving
  }
  for (const l of state.links) {
    moving = stepLinkFade(l, isNear(l.source) && isNear(l.target) ? 1 : 0, dt) || moving
  }

  if (state.oldNodes.length) {
    state.oldNodes = state.oldNodes.filter(n => n.view.alpha > 0)
    const fading = new Set(state.oldNodes)
    state.oldLinks = state.oldLinks.filter(l => fading.has(l.source) || fading.has(l.target))
  }
  return moving
}

/**
 * Draw an image into a circle with object-fit: cover (crop, never stretch).
 * `align: 'top'` keeps faces in frame for portrait profiles.
 */
function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cx: number,
  cy: number,
  r: number,
  align: 'center' | 'top' = 'center',
) {
  const iw = img.naturalWidth || img.width
  const ih = img.naturalHeight || img.height
  if (!iw || !ih) return
  const size = r * 2
  const scale = Math.max(size / iw, size / ih)
  const dw = iw * scale
  const dh = ih * scale
  const dx = cx - dw / 2
  // Top-align when the scaled image is taller than the disc (typical portraits).
  const dy = align === 'top' && dh > size + 0.5
    ? cy - r
    : cy - dh / 2
  ctx.drawImage(img, dx, dy, dw, dh)
}

const LABEL_FONT = '600 11.5px Nunito, system-ui, sans-serif'
const labelWidths = new Map<string, number>()

function labelText(n: OrbitSimNode) {
  return n.label.length > 26 ? n.label.slice(0, 24) + '…' : n.label
}

function labelWidth(text: string) {
  let width = labelWidths.get(text)
  if (width === undefined) {
    const ctx = canvas.value?.getContext('2d')
    if (!ctx) return 0
    ctx.font = LABEL_FONT
    width = ctx.measureText(text).width
    labelWidths.set(text, width)
  }
  return width
}

/**
 * Choose which names fit on screen without covering each other. The important ones go first:
 * the node in hand, the center, whatever is highlighted, then bigger titles. People get names
 * once there is room for them, by zooming in or highlighting their title.
 */
function pickLabels(state: SimState, near: Set<string> | null): Set<string> {
  const { k } = state.camera
  const rank = (n: OrbitSimNode) => {
    if (n.id === hoverId.value || n.id === effectiveSelected.value) return 4000
    if (n.type === 'actor') return 3000
    if (near) return near.has(n.id) ? 2000 + (n.r || 0) : -1
    if (n.type === 'project') return 1000 + (n.r || 0)
    if (n.type === 'repeat') return k > 0.85 ? 500 + (n.r || 0) : -1
    return k > 1.2 ? 100 : -1
  }
  const picked = new Set<string>()
  const taken: Array<[left: number, top: number, right: number, bottom: number]> = []
  const ranked = state.nodes
    .map(n => ({ n, rank: n.hidden ? -1 : rank(n) }))
    .filter(entry => entry.rank >= 0)
    // Small bonus for names already showing, so two neighbors don't take turns.
    .map(({ n, rank }) => ({ n, rank: rank + (n.view.label > 0.5 ? 3 : 0) }))
    .sort((a, b) => b.rank - a.rank)
  for (const { n } of ranked) {
    const half = labelWidth(labelText(n)) / 2 + 4
    const x = n.view.x * k
    const top = (n.view.y + n.view.r) * k + 3
    const box = [x - half, top, x + half, top + 15] as [number, number, number, number]
    if (taken.some(t => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) continue
    taken.push(box)
    picked.add(n.id)
  }
  return picked
}

const NODE_COLORS: Record<string, string> = {
  actor: '#6366f1',
  project: '#f59e0b',
  repeat: '#fb7185',
  costar: '#34d399',
}

function mix(from: number, to: number, t: number) {
  return from + (to - from) * t
}

function draw(state: SimState) {
  const ctx = canvas.value?.getContext('2d')
  if (!ctx) return
  const { w, h, camera } = state
  ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)

  // subtle radial backdrop
  const grd = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, Math.max(w, h) * 0.55)
  grd.addColorStop(0, 'rgba(49,46,129,0.18)')
  grd.addColorStop(1, 'rgba(2,6,23,0)')
  ctx.fillStyle = grd
  ctx.fillRect(0, 0, w, h)

  ctx.save()
  ctx.translate(w / 2 + camera.x, h / 2 + camera.y)
  ctx.scale(camera.k, camera.k)
  if (state.guides > 0) {
    ctx.strokeStyle = `rgba(129,140,248,${0.13 * state.guides})`
    ctx.lineWidth = 1 / camera.k
    for (const r of Object.values(state.rings)) {
      ctx.beginPath()
      ctx.ellipse(0, 0, r * state.stretch.x, r * state.stretch.y, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
  for (const l of state.oldLinks) drawLink(ctx, l)
  for (const l of state.links) drawLink(ctx, l)
  for (const n of state.oldNodes) drawNode(ctx, n, camera.k)
  for (const n of state.nodes) drawNode(ctx, n, camera.k)
  // Names go on top, so no disc covers one
  for (const n of state.nodes) drawLabel(ctx, n, camera.k)
  ctx.restore()
  ctx.globalAlpha = 1
}

function drawLink(ctx: CanvasRenderingContext2D, l: OrbitSimLink) {
  const a = l.source.view
  const b = l.target.view
  const presence = Math.min(a.alpha, b.alpha)
  if (presence <= 0) return
  const weight = l.weight && l.weight > 1 ? Math.min(l.weight, 8) : 1
  ctx.globalAlpha = presence
  ctx.beginPath()
  ctx.moveTo(a.x, a.y)
  ctx.lineTo(b.x, b.y)
  if (l.kind === 'acted-in') {
    ctx.strokeStyle = `rgba(129,140,248,${mix(0.05, 0.4, l.focus)})`
    ctx.lineWidth = 1.6
  }
  else {
    const alpha = mix(0.02, 0.12 + weight * 0.04, l.focus)
    ctx.strokeStyle = l.source.type === 'repeat' || l.target.type === 'repeat'
      ? `rgba(251,113,133,${alpha + 0.05})`
      : `rgba(148,163,184,${alpha})`
    ctx.lineWidth = 0.9 + weight * 0.15
  }
  ctx.stroke()
}

function drawNode(ctx: CanvasRenderingContext2D, n: OrbitSimNode, zoom: number) {
  const { x, y, focus, photo } = n.view
  const r = Math.max(0, n.view.r)
  if (n.view.alpha <= 0 || r <= 0) return
  const active = n.id === effectiveSelected.value || n.id === hoverId.value
  const presence = n.view.alpha * mix(0.18, active ? 1 : 0.95, focus)
  const color = NODE_COLORS[n.type] ?? '#34d399'
  const disc = (radius: number) => {
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
  }

  // glow for selected / repeat
  if (active || n.type === 'repeat') {
    ctx.globalAlpha = presence * focus
    disc(r + 6)
    ctx.fillStyle = n.type === 'repeat' ? 'rgba(251,113,133,0.25)' : 'rgba(255,255,255,0.12)'
    ctx.fill()
  }

  ctx.globalAlpha = presence
  const waitingForPhoto = !!n.image && images.get(n.image) !== 'error'
  disc(r)
  // A photo that is still loading gets a quiet slate disc; solid color means there is none.
  ctx.fillStyle = waitingForPhoto ? '#1e293b' : color
  ctx.fill()

  const img = loadedImage(n)
  if (img && photo > 0) {
    ctx.save()
    ctx.globalAlpha = presence * photo
    disc(r)
    ctx.clip()
    drawImageCover(ctx, img, x, y, r, n.type === 'project' ? 'center' : 'top')
    ctx.restore()
  }
  if (waitingForPhoto || active) {
    disc(r)
    ctx.strokeStyle = waitingForPhoto ? color : '#fff'
    ctx.lineWidth = (active && waitingForPhoto ? 3 : 2) / zoom
    ctx.stroke()
  }
}

function drawLabel(ctx: CanvasRenderingContext2D, n: OrbitSimNode, zoom: number) {
  const { x, y, r, alpha, label } = n.view
  // Entering nodes get their name once they are nearly full size, so names don't pile up mid-flight.
  const grown = Math.min(1, Math.max(0, (r / (n.r || 8) - 0.7) / 0.3))
  ctx.globalAlpha = alpha * label * grown
  if (ctx.globalAlpha <= 0) return
  ctx.save()
  ctx.translate(x, y + r)
  ctx.scale(1 / zoom, 1 / zoom)
  ctx.font = LABEL_FONT
  ctx.textAlign = 'center'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 3
  ctx.strokeStyle = 'rgba(2,6,23,0.85)'
  ctx.fillStyle = n.type === 'actor' ? '#fff' : n.type === 'repeat' ? '#fecdd3' : '#e2e8f0'
  ctx.strokeText(labelText(n), 0, 14)
  ctx.fillText(labelText(n), 0, 14)
  ctx.restore()
}

function screenToWorld(clientX: number, clientY: number) {
  if (!sim || !canvas.value) return { x: 0, y: 0 }
  const { camera } = sim
  const rect = canvas.value.getBoundingClientRect()
  return {
    x: (clientX - rect.left - sim.w / 2 - camera.x) / camera.k,
    y: (clientY - rect.top - sim.h / 2 - camera.y) / camera.k,
  }
}

function hitTest(wx: number, wy: number) {
  if (!sim) return null
  let best: OrbitSimNode | null = null
  let bestD = Infinity
  for (const n of sim.nodes) {
    if (n.hidden || n.view.alpha < 0.3) continue
    const d = Math.hypot(n.view.x - wx, n.view.y - wy)
    if (d <= n.view.r + 4 && d < bestD) {
      best = n
      bestD = d
    }
  }
  return best
}

/** Pointer travel (px) below which a press still counts as a click. */
const DRAG_THRESHOLD = 4
let pressStart = { x: 0, y: 0 }

/** Fingers on the canvas in full view, for pinch zoom. */
const touches = new Map<number, { x: number, y: number }>()

function pinchState() {
  const [a, b] = [...touches.values()]
  if (!a || !b) return null
  return { distance: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

function onPointerDown(e: PointerEvent) {
  if (!sim) return
  if (e.pointerType === 'touch' && props.expanded) {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (touches.size > 1) {
      onPointerUp(e, false)
      didDrag.value = true
      return
    }
  }
  didDrag.value = false
  pressStart = { x: e.clientX, y: e.clientY }
  const world = screenToWorld(e.clientX, e.clientY)
  const hit = hitTest(world.x, world.y)
  if (hit && hit.type !== 'actor' && !sim.travelling) {
    sim.drag = { id: hit.id, ox: world.x - hit.x, oy: world.y - hit.y }
    hit.fx = hit.x
    hit.fy = hit.y
  }
  else {
    sim.pan = { x: e.clientX, y: e.clientY, cx: sim.camera.x, cy: sim.camera.y }
  }
  cursorClass.value = 'cursor-grabbing'
  ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
}

function onPointerMove(e: PointerEvent) {
  if (!sim) return
  const pinch = touches.has(e.pointerId) ? pinchState() : null
  if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
  const next = pinch && pinchState()
  if (pinch && next) {
    const at = fromCenter(next.x, next.y)
    zoomTo(next.distance / Math.max(pinch.distance, 1), at.x, at.y)
    sim.cameraTarget.x += next.x - pinch.x
    sim.cameraTarget.y += next.y - pinch.y
    return
  }
  if (sim.drag || sim.pan) {
    if (Math.hypot(e.clientX - pressStart.x, e.clientY - pressStart.y) > DRAG_THRESHOLD) didDrag.value = true
    if (!didDrag.value) return
  }
  const world = screenToWorld(e.clientX, e.clientY)
  if (sim.drag) {
    const n = sim.nodeMap.get(sim.drag.id)
    if (n) {
      n.x = n.fx = world.x - sim.drag.ox
      n.y = n.fy = world.y - sim.drag.oy
      snapNode(n)
      wake()
    }
    return
  }
  if (sim.pan) {
    // The hand owns the camera now: follow it exactly and drop any travel in progress.
    sim.cameraTarget = {
      x: sim.pan.cx + e.clientX - sim.pan.x,
      y: sim.pan.cy + e.clientY - sim.pan.y,
      k: sim.camera.k,
    }
    sim.camera = createCamera(sim.cameraTarget)
    wake()
    return
  }
  const hit = hitTest(world.x, world.y)
  hoverId.value = hit?.id || null
  cursorClass.value = hit ? 'cursor-pointer' : 'cursor-grab'
}

function onPointerUp(e: PointerEvent, lifted = true) {
  if (lifted) touches.delete(e.pointerId)
  if (!sim) return
  if (sim.drag) {
    const n = sim.nodeMap.get(sim.drag.id)
    if (n && n.type !== 'actor') {
      n.fx = undefined
      n.fy = undefined
    }
  }
  sim.drag = null
  sim.pan = null
  cursorClass.value = 'cursor-grab'
  try {
    ;(e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId)
  }
  catch { /* ignore */ }
}

function onPointerLeave(e: PointerEvent) {
  onPointerUp(e)
  hoverId.value = null
}

function onClick(e: MouseEvent) {
  if (didDrag.value || !sim || loading.value) return
  // Hit-test here instead of trusting hover: a tap on a touch screen never hovers.
  const world = screenToWorld(e.clientX, e.clientY)
  const n = hitTest(world.x, world.y)
  selectedIdLocal.value = n?.id || null
  emit('select', n)
}

/** Aim the camera at a new zoom, keeping the given viewport point (relative to center) still. */
function zoomTo(factor: number, px = 0, py = 0) {
  if (!sim) return
  const { x, y, k } = sim.cameraTarget
  const nextK = Math.min(2.5, Math.max(0.2, k * factor))
  const ratio = nextK / k
  sim.cameraTarget = { x: px - (px - x) * ratio, y: py - (py - y) * ratio, k: nextK }
  sim.cameraStiffness = CAMERA_FOLLOW
  wake()
}

/** Viewport point relative to the middle of the canvas. */
function fromCenter(clientX: number, clientY: number) {
  const rect = canvas.value?.getBoundingClientRect()
  if (!rect) return { x: 0, y: 0 }
  return { x: clientX - rect.left - rect.width / 2, y: clientY - rect.top - rect.height / 2 }
}

function onWheel(e: WheelEvent) {
  // The canvas fills most of the page, so plain scrolling has to keep scrolling the page.
  // Trackpad pinches arrive as ctrl + wheel.
  if (!sim || !(props.expanded || e.ctrlKey || e.metaKey)) return
  e.preventDefault()
  const at = fromCenter(e.clientX, e.clientY)
  const pixels = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
  const speed = e.ctrlKey && Math.abs(pixels) < 40 ? 0.01 : 0.0012
  zoomTo(Math.exp(-Math.max(-120, Math.min(120, pixels)) * speed), at.x, at.y)
}

/** Frame a selected node with its connections beside the detail card, or return from it. */
function frameSelection(id: string | null) {
  if (!sim) return
  const node = id ? sim.nodeMap.get(id) : null
  if (!node) {
    if (!cameraBeforeFocus) return
    sim.cameraTarget = cameraBeforeFocus
    cameraBeforeFocus = null
  }
  else {
    cameraBeforeFocus ??= { ...sim.cameraTarget }
    const near = neighborhoodOf(sim.adj, node.id)
    sim.cameraTarget = fitCameraToNodes(sim.nodes.filter(n => near.has(n.id)), sim.w, sim.h, {
      padding: 56,
      maxZoom: Math.max(1.15, cameraBeforeFocus.k),
      ...(sim.w >= 640 ? { right: 340 } : { bottom: 190 }),
    })
  }
  sim.cameraStiffness = CAMERA_TRAVEL
  wake()
}

function fitView() {
  if (!sim) return
  cameraBeforeFocus = null
  sim.cameraTarget = fitCameraToNodes(sim.nodes, sim.w, sim.h)
  sim.cameraStiffness = CAMERA_FOLLOW / 2
  wake()
}
</script>

<style scoped>
.orbit-fade-enter-active { transition: opacity 0.4s ease 0.15s; }
.orbit-fade-leave-active { transition: opacity 0.45s ease; }
.orbit-fade-enter-from,
.orbit-fade-leave-to { opacity: 0; }
.cursor-grab { cursor: grab; }
.cursor-grabbing { cursor: grabbing; }
.cursor-pointer { cursor: pointer; }
</style>
