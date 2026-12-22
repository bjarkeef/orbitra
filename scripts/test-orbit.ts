/**
 * Lightweight technical checks for orbit pure helpers.
 * Run: npx --yes tsx scripts/test-orbit.ts
 */
import assert from 'node:assert/strict'
import {
  buildAdjacency,
  fitCameraToNodes,
  neighborhoodOf,
  orbitGraphDefaults,
  orbitRings,
  orbitStretch,
  seedOrbitLayout,
  stepOrbitPhysics,
  tmdbImageUrl,
} from '../utils/orbitSim'
import { alignLayout, assignViews, createView, springStep } from '../utils/orbitMotion'
import type { OrbitSimLink, OrbitSimNode } from '../utils/orbitSimTypes'
import {
  orbitQueryFromRouteQuery,
  orbitQueryToApiParams,
  parseOrbitMedia,
  parseOrbitRank,
} from '../utils/orbitQuery'

function makeNode(id: string, type: string): OrbitSimNode {
  return {
    id,
    type,
    label: id,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    r: 10,
    view: createView(0, 0),
  }
}

{
  const center = makeNode('person-1', 'actor')
  const p1 = makeNode('movie-1', 'project')
  const p2 = makeNode('movie-2', 'project')
  const c1 = makeNode('person-2', 'costar')
  const nodes = [center, p1, p2, c1]
  const links: OrbitSimLink[] = [
    { source: center, target: p1, kind: 'acted-in', focus: 1 },
    { source: center, target: p2, kind: 'acted-in', focus: 1 },
    { source: p1, target: c1, kind: 'cast-in', focus: 1 },
  ]
  const rings = orbitRings(nodes)
  seedOrbitLayout(nodes, links, rings)
  assert.equal(center.x, 0)
  assert.equal(center.y, 0)
  assert.ok(Math.hypot(p1.x, p1.y) > 100, 'project should be away from center')
  assert.ok(Math.hypot(c1.x - p1.x, c1.y - p1.y) < 120, 'costar near project')
}

{
  // A dense orbit settles without overlapping discs, with titles near their ring.
  const center = makeNode('person-1', 'actor')
  const titles = Array.from({ length: 24 }, (_, i) => makeNode(`movie-${i}`, 'project'))
  const people = Array.from({ length: 90 }, (_, i) => makeNode(`person-${i + 2}`, i < 20 ? 'repeat' : 'costar'))
  const nodes = [center, ...titles, ...people]
  const links: OrbitSimLink[] = []
  people.forEach((person, i) => {
    links.push({ source: titles[i % 24]!, target: person, kind: 'cast-in', focus: 1 })
    if (i < 20) links.push({ source: titles[(i * 7 + 3) % 24]!, target: person, kind: 'cast-in', focus: 1 })
  })
  const rings = orbitRings(nodes)
  seedOrbitLayout(nodes, links, rings)
  let alpha = 1
  for (let i = 0; i < 180; i++) alpha = stepOrbitPhysics(nodes, links, alpha, rings)
  assert.ok(alpha < 1)
  for (const a of nodes) {
    for (const b of nodes) {
      if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 20, `${a.id} overlaps ${b.id}`)
    }
  }
  for (const t of titles) assert.ok(Math.abs(Math.hypot(t.x, t.y) - rings.project) < 60, `${t.id} left its ring`)
}

{
  const a = makeNode('a', 'actor')
  const b = makeNode('b', 'project')
  const c = makeNode('c', 'costar')
  const links: OrbitSimLink[] = [
    { source: a, target: b, kind: 'acted-in', focus: 1 },
    { source: b, target: c, kind: 'cast-in', focus: 1 },
  ]
  const adj = buildAdjacency(links)
  const n = neighborhoodOf(adj, 'b')
  assert.ok(n.has('a') && n.has('b') && n.has('c'))
  assert.equal(neighborhoodOf(adj, null).size, 0)
}

{
  const nodes = [makeNode('a', 'actor'), makeNode('b', 'project')]
  nodes[0].x = -100
  nodes[0].y = -50
  nodes[1].x = 100
  nodes[1].y = 50
  const cam = fitCameraToNodes(nodes, 800, 600)
  assert.ok(cam.k > 0 && cam.k <= 2.2)
}

{
  assert.equal(orbitGraphDefaults(400).maxProjects, 10)
  assert.equal(orbitGraphDefaults(900).maxProjects, 24)
}

{
  assert.equal(tmdbImageUrl('/abc.jpg', 'w185'), 'https://image.tmdb.org/t/p/w185/abc.jpg')
  assert.equal(tmdbImageUrl(null), '')
  assert.equal(tmdbImageUrl('../x'), '')
}

{
  assert.equal(parseOrbitMedia('tv'), 'tv')
  assert.equal(parseOrbitRank('hybrid'), 'hybrid')
  const q = orbitQueryFromRouteQuery(
    { media: 'movie', yearFrom: '2010', rank: 'recent' },
    { maxProjects: 24, topCast: 8 },
  )
  assert.equal(q.media, 'movie')
  assert.equal(q.yearFrom, 2010)
  assert.equal(q.rank, 'recent')
  const params = orbitQueryToApiParams(q)
  assert.equal(params.media, 'movie')
  assert.equal(params.yearFrom, 2010)
}

{
  // Springs land on the target without overshooting, whatever the frame rate.
  for (const dt of [1 / 144, 1 / 60, 1 / 20]) {
    let value = 100
    let velocity = 0
    for (let t = 0; t < 3; t += dt) {
      ;[value, velocity] = springStep(value, velocity, 0, 5, dt)
      assert.ok(value >= 0, 'no overshoot')
    }
    assert.ok(value < 0.1, 'settles')
  }
}

{
  // A layout that is the on-screen picture turned a quarter gets turned back.
  const onScreen = makeNode('movie-1', 'project')
  onScreen.view = createView(0, 100)
  const next = makeNode('movie-1', 'project')
  next.x = 100
  alignLayout([next], new Map([['movie-1', onScreen]]), { x: 1, y: 1 })
  assert.ok(Math.hypot(next.x, next.y - 100) < 1e-6)
}

{
  // Nodes already on screen keep their drawn position; new ones start at the center or their title.
  const onScreen = makeNode('movie-1', 'project')
  onScreen.view = createView(40, 7)
  const kept = makeNode('movie-1', 'project')
  const added = makeNode('movie-2', 'project')
  const person = makeNode('person-9', 'costar')
  added.x = 200
  assignViews(
    [kept, added, person],
    [{ source: added, target: person, kind: 'cast-in', focus: 1 }],
    new Map([['movie-1', onScreen]]),
  )
  assert.equal(kept.view.x, 40)
  assert.equal(added.view.x, 0)
  assert.equal(person.view.x, 170)
}

{
  assert.deepEqual(orbitStretch(1200, 800), { x: 1.5, y: 1 })
  assert.ok(orbitStretch(400, 560).y > 1)
}

console.log('orbit pure tests: OK')
