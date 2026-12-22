import type { GraphNodeType } from './orbitTypes'

/** What is drawn right now, eased toward the node's layout state (see `orbitMotion.ts`). */
export interface OrbitView {
  x: number
  y: number
  r: number
  /** Presence: 0 while entering or leaving, 1 when settled. */
  alpha: number
  /** 1 when highlighted or nothing is, 0 when dimmed behind another node's neighborhood. */
  focus: number
  /** Cross-fade from placeholder disc to loaded photo. */
  photo: number
  /** Name visibility; names that would overlap a more important one stay hidden. */
  label: number
  vx: number
  vy: number
  vr: number
  /** Seconds to wait before entering. */
  delay: number
}

/** Simulation node (layout state layered on graph node fields). */
export interface OrbitSimNode {
  id: string
  type: GraphNodeType | string
  label: string
  x: number
  y: number
  vx: number
  vy: number
  fx?: number
  fy?: number
  r?: number
  view: OrbitView
  /** Fading out, or kept invisible until the next graph arrives. */
  hidden?: boolean
  image?: string | null
  mediaType?: string
  year?: string
  character?: string
  collabCount?: number
  tmdbId?: number
  voteCount?: number
  voteAverage?: number
  [key: string]: unknown
}

export interface OrbitSimLink {
  source: OrbitSimNode
  target: OrbitSimNode
  kind: string
  weight?: number
  /** Eased highlight, like `OrbitView.focus`. */
  focus: number
}
