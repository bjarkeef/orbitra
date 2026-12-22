<template>
  <svg
    ref="root"
    class="orbit-rings h-full w-full"
    viewBox="-200 -200 400 400"
    aria-hidden="true"
  >
    <g v-for="ring in center ? rings : rings.slice(1)" :key="ring.r">
      <circle class="path" :r="ring.r" />
      <g class="spin" :style="{ animationDuration: ring.period + 's' }">
        <circle
          v-for="(dot, i) in ring.dots"
          :key="i"
          class="dot"
          :cx="dot.x"
          :cy="dot.y"
          :r="dot.r"
        />
      </g>
    </g>
    <circle v-if="center" class="dot" r="24" />
  </svg>
</template>

<script setup lang="ts">
/**
 * Loading picture for an orbit: placeholder titles and people circling an empty center.
 * Purely decorative; the caller announces the loading state.
 */
withDefaults(defineProps<{
  /** Draw the placeholder center and inner ring. Off when a real person and their titles sit there. */
  center?: boolean
}>(), {
  center: true,
})

function makeRing(r: number, count: number, size: number, period: number, offset: number) {
  const dots = Array.from({ length: count }, (_, i) => {
    const angle = ((i + offset) / count) * Math.PI * 2
    // Rounded so server and browser render identical markup.
    return {
      x: Number((Math.cos(angle) * r).toFixed(2)),
      y: Number((Math.sin(angle) * r).toFixed(2)),
      r: size - (i % 3),
    }
  })
  return { r, period, dots }
}

const rings = [
  makeRing(72, 5, 12, 26, 0.2),
  makeRing(122, 9, 8, 44, 0.6),
  makeRing(168, 13, 6, 64, 0.1),
]

const root = ref<SVGSVGElement | null>(null)

onMounted(() => {
  // Count every rotation from page start, so handing over between two instances is seamless.
  for (const animation of root.value?.getAnimations?.({ subtree: true }) ?? []) {
    animation.startTime = 0
  }
})
</script>

<style scoped>
.path {
  fill: none;
  stroke: theme('colors.indigo.400');
  stroke-opacity: 0.14;
}
.dot {
  fill: theme('colors.slate.800');
  stroke: theme('colors.slate.700');
}
.spin {
  transform-origin: 0 0;
  animation: orbit-spin linear infinite;
}
@keyframes orbit-spin {
  to { transform: rotate(360deg); }
}
@media (prefers-reduced-motion: reduce) {
  .spin { animation: none; }
}
</style>
