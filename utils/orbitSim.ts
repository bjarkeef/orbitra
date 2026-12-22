/**
 * Pure force-layout helpers for the actor orbit canvas (no Vue / DOM).
 */

import type { OrbitSimLink, OrbitSimNode } from './orbitSimTypes'

/** Distance from the center for each kind of node. */
export interface OrbitRings { repeat: number, project: number, costar: number }

/** Horizontal and vertical stretch that turns the round layout into one that fills the canvas. */
export interface OrbitStretch { x: number, y: number }

/** Free space between two neighbors, on top of their radii. Titles need room for a name. */
const GAP = 9
const TITLE_GAP = 26

/** Node sizes on the canvas: the server's hints, scaled so faces are readable. */
export function orbitNodeRadius(type: string, hint = 10): number {
  if (type === 'actor') return 40
  if (type === 'costar') return 13
  return hint * 1.25
}

/** Rings just wide enough for what sits on them, so small orbits stay large on screen. */
export function orbitRings(nodes: OrbitSimNode[]): OrbitRings {
  const titles = nodes.filter(n => n.type === 'project').length
  const repeats = nodes.filter(n => n.type === 'repeat').length
  const project = Math.max(190, titles * 13.5, repeats * 10)
  return { repeat: project * 0.58, project, costar: project + 95 }
}

/** Fill a wide (or tall) canvas instead of leaving its sides empty. */
export function orbitStretch(width: number, height: number): OrbitStretch {
  const aspect = Math.min(1.9, Math.max(0.7, width / Math.max(height, 1)))
  return { x: Math.max(1, aspect), y: Math.max(1, 1 / aspect) }
}

function ringRadius(node: OrbitSimNode, rings: OrbitRings): number {
  if (node.type === 'project') return rings.project
  return node.type === 'repeat' ? rings.repeat : rings.costar
}

/** Order titles around the ring so that neighbors share as many people as possible. */
function orderTitles(titles: OrbitSimNode[], links: OrbitSimLink[]): OrbitSimNode[] {
  const cast = new Map<OrbitSimNode, Set<OrbitSimNode>>(titles.map(t => [t, new Set()]))
  for (const l of links) cast.get(l.source)?.add(l.target)
  const shared = (a: OrbitSimNode, b: OrbitSimNode) => {
    let count = 0
    for (const person of cast.get(a)!) if (cast.get(b)!.has(person)) count++
    return count
  }
  const rest = titles.slice(1)
  const ordered = titles.slice(0, 1)
  while (rest.length) {
    const last = ordered[ordered.length - 1]!
    let best = 0
    for (let i = 1; i < rest.length; i++) {
      if (shared(last, rest[i]!) > shared(last, rest[best]!)) best = i
    }
    ordered.push(...rest.splice(best, 1))
  }
  return ordered
}

/**
 * Starting positions: titles on their ring, one-time co-stars fanned out behind their title,
 * and repeat collaborators inside the ring, between the titles they share.
 */
export function seedOrbitLayout(nodes: OrbitSimNode[], links: OrbitSimLink[], rings: OrbitRings): void {
  const titles = orderTitles(nodes.filter(n => n.type === 'project'), links)
  const step = (Math.PI * 2) / Math.max(titles.length, 1)
  titles.forEach((n, i) => {
    n.x = Math.cos(i * step - Math.PI / 2) * rings.project
    n.y = Math.sin(i * step - Math.PI / 2) * rings.project
  })

  const titlesOf = new Map<OrbitSimNode, OrbitSimNode[]>()
  for (const l of links) {
    if (l.kind !== 'cast-in' || l.target.type === 'actor') continue
    titlesOf.set(l.target, [...(titlesOf.get(l.target) ?? []), l.source])
  }
  const fanned = new Map<OrbitSimNode, number>()
  for (const [person, sources] of titlesOf) {
    const x = sources.reduce((sum, t) => sum + t.x, 0)
    const y = sources.reduce((sum, t) => sum + t.y, 0)
    let angle = Math.atan2(y, x)
    if (person.type !== 'repeat') {
      const i = fanned.get(sources[0]!) ?? 0
      fanned.set(sources[0]!, i + 1)
      // 0, +1, -1, +2, -2 … around the title's own direction
      angle += (i % 2 ? 1 : -1) * Math.ceil(i / 2) * step * 0.22
    }
    const r = ringRadius(person, rings)
    person.x = Math.cos(angle) * r
    person.y = Math.sin(angle) * r
  }

  const center = nodes.find(n => n.type === 'actor')
  if (center) Object.assign(center, { x: 0, y: 0, fx: 0, fy: 0 })
}

/**
 * One layout tick in round (unstretched) space; mutates nodes in place. Every node is drawn to
 * its ring, people are drawn toward their titles, and overlapping nodes push each other apart.
 */
export function stepOrbitPhysics(
  nodes: OrbitSimNode[],
  links: OrbitSimLink[],
  alpha: number,
  rings: OrbitRings,
): number {
  const nextAlpha = Math.max(0.015, alpha * 0.985)

  for (const node of nodes) {
    if (node.fx !== undefined) continue
    const dist = Math.hypot(node.x, node.y) || 0.01
    const pull = ((ringRadius(node, rings) - dist) / dist) * (node.type === 'costar' ? 0.04 : 0.09) * nextAlpha
    node.vx += node.x * pull
    node.vy += node.y * pull
  }

  for (const l of links) {
    const person = l.target
    if (l.kind !== 'cast-in' || person.fx !== undefined) continue
    // Aim for the point on the person's own ring that lies in the title's direction.
    const scale = ringRadius(person, rings) / rings.project
    const strength = (0.05 / Math.max(1, l.weight ?? 1)) * nextAlpha
    person.vx += (l.source.x * scale - person.x) * strength
    person.vy += (l.source.y * scale - person.y) * strength
  }

  for (const node of nodes) {
    if (node.fx !== undefined) {
      node.x = node.fx
      node.y = node.fy ?? 0
      node.vx = 0
      node.vy = 0
      continue
    }
    node.vx *= 0.82
    node.vy *= 0.82
    node.x += node.vx
    node.y += node.vy
  }

  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i]!
    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j]!
      const gap = a.type === 'project' && b.type === 'project' ? TITLE_GAP : GAP
      const apart = (a.r || 8) + (b.r || 8) + gap
      let dx = b.x - a.x
      let dy = b.y - a.y
      if (Math.abs(dx) >= apart || Math.abs(dy) >= apart) continue
      if (!dx && !dy) {
        // Same spot: pick a stable direction so the pair can separate.
        dx = Math.cos(i + j)
        dy = Math.sin(i + j)
      }
      const dist = Math.hypot(dx, dy)
      if (dist >= apart) continue
      const push = ((apart - dist) / dist) * 0.5
      const aFixed = a.fx !== undefined
      const bFixed = b.fx !== undefined
      if (!aFixed) {
        a.x -= dx * push * (bFixed ? 2 : 1)
        a.y -= dy * push * (bFixed ? 2 : 1)
      }
      if (!bFixed) {
        b.x += dx * push * (aFixed ? 2 : 1)
        b.y += dy * push * (aFixed ? 2 : 1)
      }
    }
  }

  return nextAlpha
}

/** Run layout ticks on nodes that are stored stretched, optionally turning the whole orbit. */
export function stepStretchedOrbit(
  nodes: OrbitSimNode[],
  links: OrbitSimLink[],
  alpha: number,
  rings: OrbitRings,
  stretch: OrbitStretch,
  turn = 0,
): number {
  const cos = Math.cos(turn)
  const sin = Math.sin(turn)
  for (const n of nodes) {
    const x = n.x / stretch.x
    const y = n.y / stretch.y
    n.x = x * cos - y * sin
    n.y = x * sin + y * cos
    if (n.fx !== undefined) {
      // Held by the user (or the center): stays put while the rest turns.
      n.x = n.fx = n.fx / stretch.x
      n.y = n.fy = (n.fy ?? 0) / stretch.y
    }
  }
  const next = stepOrbitPhysics(nodes, links, alpha, rings)
  stretchOrbit(nodes, stretch)
  return next
}

export function stretchOrbit(nodes: OrbitSimNode[], stretch: OrbitStretch): void {
  for (const n of nodes) {
    n.x *= stretch.x
    n.y *= stretch.y
    if (n.fx !== undefined) {
      n.fx = n.x
      n.fy = n.y
    }
  }
}

/** Build adjacency for 1-hop neighborhood highlighting. */
export function buildAdjacency(links: OrbitSimLink[]): Map<string, Set<string>> {
  const adj = new Map<string, Set<string>>()
  const add = (a: string, b: string) => {
    if (!adj.has(a)) adj.set(a, new Set())
    adj.get(a)!.add(b)
  }
  for (const l of links) {
    add(l.source.id, l.target.id)
    add(l.target.id, l.source.id)
  }
  return adj
}

export function neighborhoodOf(
  adj: Map<string, Set<string>>,
  id: string | null | undefined,
): Set<string> {
  const set = new Set<string>()
  if (!id) return set
  set.add(id)
  const neigh = adj.get(id)
  if (neigh) {
    for (const n of neigh) set.add(n)
  }
  return set
}

/** Camera that frames the given nodes inside the canvas, minus the parts covered by panels. */
export function fitCameraToNodes(
  nodes: OrbitSimNode[],
  width: number,
  height: number,
  options: { padding?: number, maxZoom?: number, right?: number, bottom?: number } = {},
): { x: number, y: number, k: number } {
  const { padding = 36, maxZoom = 1.6, right = 0, bottom = 0 } = options
  if (!nodes.length || width <= 0 || height <= 0) {
    return { x: 0, y: 0, k: 0.55 }
  }
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const n of nodes) {
    const r = n.r || 8
    minX = Math.min(minX, n.x - r)
    minY = Math.min(minY, n.y - r)
    maxX = Math.max(maxX, n.x + r)
    maxY = Math.max(maxY, n.y + r)
  }
  const freeW = Math.max(80, width - right - padding * 2)
  const freeH = Math.max(80, height - bottom - padding * 2)
  const k = Math.min(
    maxZoom,
    Math.max(0.22, Math.min(freeW / Math.max(maxX - minX, 1), freeH / Math.max(maxY - minY, 1))),
  )
  return {
    x: -((minX + maxX) / 2) * k - right / 2,
    y: -((minY + maxY) / 2) * k - bottom / 2,
    k,
  }
}

/** Mobile-friendly orbit fetch caps (smaller graphs on narrow viewports). */
export function orbitGraphDefaults(width?: number): {
  maxProjects: number
  topCastPerProject: number
} {
  const w = width ?? (typeof window !== 'undefined' ? window.innerWidth : 1024)
  if (w < 480) {
    return { maxProjects: 10, topCastPerProject: 4 }
  }
  if (w < 768) {
    return { maxProjects: 14, topCastPerProject: 5 }
  }
  return { maxProjects: 24, topCastPerProject: 8 }
}

/** TMDB profile/poster URL for canvas (same base as client imageUrl). */
export function tmdbImageUrl(
  filePath: string | null | undefined,
  size: 'w45' | 'w92' | 'w185' | 'w342' = 'w185',
): string {
  if (filePath == null) return ''
  const raw = String(filePath).trim()
  if (!raw || raw === 'null' || raw === 'undefined') return ''
  const file = raw.startsWith('/') ? raw.slice(1) : raw
  if (!file || file.includes('..') || file.includes('//')) return ''
  return `https://image.tmdb.org/t/p/${size}/${file}`
}
