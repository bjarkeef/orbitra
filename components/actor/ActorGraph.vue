<template>
  <div class="actor-graph relative w-full rounded-xl overflow-hidden bg-slate-950 border border-slate-700/60">
    <canvas
      ref="canvas"
      class="block w-full select-none transition-opacity duration-300"
      :class="[cursorClass, loading && !showRings ? 'opacity-40' : '']"
      :style="{ height: height + 'px' }"
      role="img"
      :aria-label="ariaLabel"
      :aria-busy="loading"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @pointerleave="onPointerLeave"
      @wheel.prevent="onWheel"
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

    <div class="absolute top-3 right-3 flex flex-col gap-2 z-10">
      <button type="button" class="ctrl-btn" title="Zoom in" @click="zoomTo(1.25)">+</button>
      <button type="button" class="ctrl-btn" title="Zoom out" @click="zoomTo(0.8)">−</button>
      <button type="button" class="ctrl-btn" title="Fit graph" @click="fitView">⊡</button>
      <button type="button" class="ctrl-btn" title="Reset view" @click="resetView">⟲</button>
      <button
        type="button"
        class="ctrl-btn text-xs"
        :class="{ 'ring-2 ring-indigo-400': animate }"
        :title="animate ? 'Turn off physics motion' : 'Turn on physics motion'"
        :aria-pressed="animate"
        @click="toggleAnimate"
      >{{ animate ? '❚❚' : '▶' }}</button>
    </div>

    <div class="absolute bottom-3 left-3 text-xs text-slate-400 space-y-1 z-10 pointer-events-none select-none max-w-[12rem] sm:max-w-none">
      <div class="flex items-center gap-2">
        <span class="w-3 h-3 rounded-full bg-indigo-500 inline-block" /> Center
      </div>
      <div class="flex items-center gap-2">
        <span class="w-3 h-3 rounded-full bg-amber-500 inline-block" /> Title
      </div>
      <div class="hidden sm:flex items-center gap-2">
        <span class="w-3 h-3 rounded-full bg-emerald-500 inline-block" /> Co-star
      </div>
      <div class="hidden sm:flex items-center gap-2">
        <span class="w-3 h-3 rounded-full bg-rose-400 inline-block" /> Repeat collab
      </div>
      <p class="text-slate-600 pt-1">Scroll · drag · click a node</p>
    </div>

    <div
      v-if="!loading && !error && statsReady"
      class="absolute top-3 left-3 text-xs text-slate-400 bg-slate-900/85 rounded-lg px-2.5 py-1.5 z-10 pointer-events-none ring-1 ring-slate-700/60"
    >
      {{ nodeCount }} nodes · {{ linkCount }} edges
      <span v-if="truncated" class="text-amber-500"> · truncated</span>
      <span v-if="cacheLabel" class="text-slate-600"> · {{ cacheLabel }}</span>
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
  seedOrbitLayout,
  stepOrbitPhysics,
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
import type { OrbitSimLink, OrbitSimNode } from '~/utils/orbitSimTypes'
import type { GraphPayload, OrbitGraphQuery } from '~/utils/orbitTypes'
import { orbitQueryToApiParams } from '~/utils/orbitQuery'

const props = withDefaults(defineProps<{
  personId: number | string
  personName?: string
  height?: number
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
  height: 620,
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
const statsReady = ref(false)
const nodeCount = ref(0)
const linkCount = ref(0)
const truncated = ref(false)
const cacheLabel = ref('')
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
  dpr: number
  w: number
  h: number
  alpha: number
  reducedMotion: boolean
}

const CAMERA_TRAVEL = 5
const CAMERA_FOLLOW = 16
const DEFAULT_CAMERA: OrbitCamera = { x: 0, y: 0, k: 0.55 }

let sim: SimState | null = null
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
watch(loading, value => emit('loading', value), { immediate: true })

let resizeObserver: ResizeObserver | null = null

onMounted(() => {
  if (!canvas.value) return
  resizeObserver = new ResizeObserver(resizeCanvas)
  resizeObserver.observe(canvas.value)
})

onBeforeUnmount(() => {
  loadToken++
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
  statsReady.value = false
  cacheLabel.value = ''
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
    truncated.value = !!graph.truncated
    cacheLabel.value = graph.meta?.cache === 'HIT'
      ? 'cached'
      : graph.meta?.buildMs
        ? `${graph.meta.buildMs}ms`
        : ''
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
  spreadAround(sim.nodes.filter(n => n.type === 'project' && keep.has(n.id)), 150)
  for (const n of sim.nodes) {
    if (n === next) continue
    if (n.type === 'actor') {
      n.type = 'costar'
      n.r = 14
      const distance = Math.hypot(n.x, n.y) || 1
      n.x *= 260 / distance
      n.y *= 260 / distance
      n.fx = undefined
      n.fy = undefined
    }
    else if (!keep.has(n.id)) {
      n.hidden = true
      n.x *= 1.15
      n.y *= 1.15
    }
  }
  Object.assign(next, { type: 'actor', r: 30, x: 0, y: 0, fx: 0, fy: 0 })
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

  const nodes = (graph.nodes || []).map(n => ({ ...n, x: 0, y: 0, vx: 0, vy: 0 })) as unknown as OrbitSimNode[]
  const nodeMap = new Map(nodes.map(n => [n.id, n]))
  const links: OrbitSimLink[] = []
  for (const l of graph.links || []) {
    const source = nodeMap.get(l.sourceId)
    const target = nodeMap.get(l.targetId)
    if (source && target) {
      links.push({ source, target, kind: l.kind, weight: l.weight, focus: 1 })
    }
  }

  seedOrbitLayout(nodes, links)
  // Pre-settle a few steps so the layout is less chaotic
  let alpha = 1
  for (let i = 0; i < 40; i++) alpha = stepOrbitPhysics(nodes, links, alpha)

  const onScreen = new Map<string, OrbitSimNode>()
  for (const n of [...(sim?.oldNodes ?? []), ...(sim?.nodes ?? [])]) onScreen.set(n.id, n)
  alignLayout(nodes, onScreen)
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
    dpr: 1,
    w: 0,
    h: 0,
    alpha,
    reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
  }
  hoverId.value = null
  nodeCount.value = nodes.length
  linkCount.value = links.length
  statsReady.value = true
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
  sim.w = el.getBoundingClientRect().width
  sim.h = props.height
  sim.dpr = Math.min(window.devicePixelRatio || 1, 2)
  const width = Math.floor(sim.w * sim.dpr)
  const height = Math.floor(sim.h * sim.dpr)
  if (el.width !== width || el.height !== height) {
    el.width = width
    el.height = height
  }
  // Resizing clears the canvas, so repaint now instead of flashing an empty frame.
  draw(sim)
  wake()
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
    sim.alpha = stepOrbitPhysics(sim.nodes, sim.links, sim.alpha)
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
  for (const n of [...state.nodes, ...state.oldNodes]) {
    const target = { focus: isNear(n) ? 1 : 0, photo: loadedImage(n) ? 1 : 0 }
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
  for (const l of state.oldLinks) drawLink(ctx, l)
  for (const l of state.links) drawLink(ctx, l)
  for (const n of state.oldNodes) drawNode(ctx, n, camera.k)
  for (const n of state.nodes) drawNode(ctx, n, camera.k)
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
    ctx.strokeStyle = `rgba(129,140,248,${mix(0.08, 0.55, l.focus)})`
    ctx.lineWidth = 1.6
  }
  else {
    const alpha = mix(0.04, 0.18 + weight * 0.06, l.focus)
    ctx.strokeStyle = l.source.type === 'repeat' || l.target.type === 'repeat'
      ? `rgba(251,113,133,${alpha + 0.1})`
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

  if ((n.type === 'actor' || n.type === 'project' || active) && zoom > 0.32 && focus > 0) {
    // Entering nodes get their label once they are nearly full size, so names don't pile up mid-flight.
    const grown = Math.min(1, Math.max(0, (r / (n.r || 8) - 0.7) / 0.3))
    ctx.globalAlpha = n.view.alpha * focus * grown
    ctx.fillStyle = '#e2e8f0'
    ctx.font = `${11 / zoom}px system-ui,sans-serif`
    ctx.textAlign = 'center'
    const label = n.label.length > 28 ? n.label.slice(0, 26) + '…' : n.label
    ctx.fillText(label, x, y + r + 12 / zoom)
    if (n.type === 'repeat' && n.collabCount) {
      ctx.fillStyle = '#fda4af'
      ctx.font = `${10 / zoom}px system-ui,sans-serif`
      ctx.fillText(`×${n.collabCount}`, x, y + r + 24 / zoom)
    }
  }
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

function onPointerDown(e: PointerEvent) {
  if (!sim) return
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

function onPointerUp(e: PointerEvent) {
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

function onWheel(e: WheelEvent) {
  if (!sim || !canvas.value) return
  const rect = canvas.value.getBoundingClientRect()
  zoomTo(
    e.deltaY > 0 ? 0.9 : 1.1,
    e.clientX - rect.left - sim.w / 2,
    e.clientY - rect.top - sim.h / 2,
  )
}

function resetView() {
  if (!sim) return
  sim.cameraTarget = { ...DEFAULT_CAMERA }
  sim.cameraStiffness = CAMERA_FOLLOW / 2
  sim.alpha = 1
  wake()
}

function fitView() {
  if (!sim) return
  sim.cameraTarget = fitCameraToNodes(sim.nodes, sim.w || 800, sim.h || props.height)
  sim.cameraStiffness = CAMERA_FOLLOW / 2
  wake()
}

defineExpose({ loadGraph, fitView, resetView })
</script>

<style scoped>
.ctrl-btn {
  @apply w-8 h-8 rounded-md bg-slate-900/90 border border-slate-600 text-slate-200 hover:bg-slate-800;
}
.orbit-fade-enter-active { transition: opacity 0.4s ease 0.15s; }
.orbit-fade-leave-active { transition: opacity 0.45s ease; }
.orbit-fade-enter-from,
.orbit-fade-leave-to { opacity: 0; }
.cursor-grab { cursor: grab; }
.cursor-grabbing { cursor: grabbing; }
.cursor-pointer { cursor: pointer; }
</style>
