/**
 * Animation layer for the orbit canvas (no Vue / DOM).
 *
 * Physics owns where a node belongs (`node.x/y/r`). This file owns where it is drawn
 * (`node.view`), and springs the drawn value toward the target every frame. Because a
 * spring can be re-aimed at any moment, a new graph that arrives halfway through a
 * transition just changes the targets, with no jump and no phase timers to coordinate.
 */

import type { OrbitStretch } from './orbitSim'
import type { OrbitSimLink, OrbitSimNode, OrbitView } from './orbitSimTypes'

export interface OrbitCamera { x: number, y: number, k: number }

interface MovingCamera extends OrbitCamera { vx: number, vy: number, vk: number }

/** Spring stiffness (1/s). A spring covers ~95% of its distance in about 4.7 / stiffness seconds. */
const TRAVEL = 5.5
const FADE = 9

/** Exact step of a critically damped spring: no overshoot, stable at any frame rate. */
export function springStep(
  value: number,
  velocity: number,
  target: number,
  stiffness: number,
  dt: number,
): [value: number, velocity: number] {
  const offset = value - target
  const t = (velocity + stiffness * offset) * dt
  const decay = Math.exp(-stiffness * dt)
  return [target + (offset + t) * decay, (velocity - stiffness * t) * decay]
}

/** Velocity-free easing for opacities. */
function ease(value: number, target: number, dt: number): number {
  const next = target + (value - target) * Math.exp(-FADE * dt)
  return Math.abs(next - target) < 0.004 ? target : next
}

export function createView(x: number, y: number, delay = 0): OrbitView {
  return { x, y, r: 0, alpha: 0, focus: 1, photo: 0, label: 0, vx: 0, vy: 0, vr: 0, delay }
}

export function createCamera(camera: OrbitCamera): MovingCamera {
  return { ...camera, vx: 0, vy: 0, vk: 0 }
}

/** Move the camera toward `target`; returns true while it is still travelling. */
export function stepCamera(
  camera: MovingCamera,
  target: OrbitCamera,
  stiffness: number,
  dt: number,
): boolean {
  ;[camera.x, camera.vx] = springStep(camera.x, camera.vx, target.x, stiffness, dt)
  ;[camera.y, camera.vy] = springStep(camera.y, camera.vy, target.y, stiffness, dt)
  ;[camera.k, camera.vk] = springStep(camera.k, camera.vk, target.k, stiffness, dt)
  const moving = Math.abs(camera.x - target.x) > 0.1
    || Math.abs(camera.y - target.y) > 0.1
    || Math.abs(camera.k - target.k) > 0.0005
  if (!moving) Object.assign(camera, target, { vx: 0, vy: 0, vk: 0 })
  return moving
}

/** Step a node's drawn position and size; returns true while it is still travelling. */
export function stepNodePosition(node: OrbitSimNode, dt: number): boolean {
  const view = node.view
  if (view.delay > 0) {
    view.delay -= dt
    return true
  }
  const r = node.r || 8
  ;[view.x, view.vx] = springStep(view.x, view.vx, node.x, TRAVEL, dt)
  ;[view.y, view.vy] = springStep(view.y, view.vy, node.y, TRAVEL, dt)
  ;[view.r, view.vr] = springStep(view.r, view.vr, r, TRAVEL, dt)
  const moving = Math.abs(view.x - node.x) > 0.1
    || Math.abs(view.y - node.y) > 0.1
    || Math.abs(view.r - r) > 0.05
  if (!moving) snapNode(node)
  return moving
}

/** Put a node's drawn position exactly where physics says it belongs. */
export function snapNode(node: OrbitSimNode): void {
  Object.assign(node.view, { x: node.x, y: node.y, r: node.r || 8, vx: 0, vy: 0, vr: 0, delay: 0 })
}

/** Step a node's opacities; returns true while any of them is still changing. */
export function stepNodeFade(
  node: OrbitSimNode,
  target: { focus: number, photo: number, label: number },
  dt: number,
): boolean {
  const view = node.view
  if (view.delay > 0) return true
  const alpha = node.hidden ? 0 : 1
  view.alpha = ease(view.alpha, alpha, dt)
  view.focus = ease(view.focus, target.focus, dt)
  view.photo = ease(view.photo, target.photo, dt)
  view.label = ease(view.label, target.label, dt)
  return view.label !== target.label || view.alpha !== alpha || view.focus !== target.focus || view.photo !== target.photo
}

export function stepLinkFade(link: OrbitSimLink, focus: number, dt: number): boolean {
  link.focus = ease(link.focus, focus, dt)
  return link.focus !== focus
}

/**
 * Turn a fresh layout around its center so nodes that are already on screen travel as
 * little as possible (least-squares rotation between the two sets of points). The layout is
 * round; `stretch` says how the picture on screen is stretched.
 */
export function alignLayout(nodes: OrbitSimNode[], onScreen: Map<string, OrbitSimNode>, stretch: OrbitStretch): void {
  let dot = 0
  let cross = 0
  for (const n of nodes) {
    const view = onScreen.get(n.id)?.view
    if (!view) continue
    const x = view.x / stretch.x
    const y = view.y / stretch.y
    dot += n.x * x + n.y * y
    cross += n.x * y - n.y * x
  }
  if (!dot && !cross) return
  const angle = Math.atan2(cross, dot)
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  for (const n of nodes) {
    const { x, y } = n
    n.x = x * cos - y * sin
    n.y = x * sin + y * cos
  }
}

/** Space nodes evenly on a circle around the center, turning each as little as possible. */
export function spreadAround(nodes: OrbitSimNode[], radius: number): void {
  const step = (Math.PI * 2) / Math.max(nodes.length, 1)
  const sorted = nodes
    .map(node => ({ node, angle: Math.atan2(node.y, node.x) }))
    .sort((a, b) => a.angle - b.angle)
  const offset = sorted.reduce((sum, { angle }, i) => sum + angle - i * step, 0) / (sorted.length || 1)
  sorted.forEach(({ node }, i) => {
    node.x = Math.cos(offset + i * step) * radius
    node.y = Math.sin(offset + i * step) * radius
  })
}

/**
 * Give every node of a new graph a starting point: nodes already on screen continue from
 * where they are, titles bloom out of the center, and co-stars bud off their title.
 */
export function assignViews(
  nodes: OrbitSimNode[],
  links: OrbitSimLink[],
  onScreen: Map<string, OrbitSimNode>,
): void {
  const parentOf = new Map<string, OrbitSimNode>()
  for (const l of links) {
    if (!parentOf.has(l.target.id)) parentOf.set(l.target.id, l.source)
  }
  let titles = 0
  let people = 0
  for (const n of nodes) {
    const existing = onScreen.get(n.id)
    if (existing) {
      n.view = existing.view
      n.view.delay = 0
      continue
    }
    if (n.type === 'actor') {
      n.view = createView(n.x, n.y)
      continue
    }
    if (n.type === 'project') {
      n.view = createView(0, 0, 0.06 + titles++ * 0.014)
      continue
    }
    const parent = parentOf.get(n.id)
    n.view = createView(
      (parent?.x ?? 0) * 0.85,
      (parent?.y ?? 0) * 0.85,
      0.3 + people++ * 0.004,
    )
  }
}
