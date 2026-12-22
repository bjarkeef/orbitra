<template>
  <!-- While loading, the same markup holds the space so nothing below jumps -->
  <div
    v-if="insights || loading"
    class="space-y-3 pt-1 transition-opacity duration-300"
    :class="insights ? (loading ? 'opacity-50' : '') : 'sk-scope'"
    :aria-busy="loading"
  >
    <div class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
      <h3 class="text-base font-bold text-slate-100">Works with most</h3>
      <p v-if="insights" class="text-sm text-slate-400 tabular-nums">
        {{ insights.totalProjects }} titles, {{ insights.totalCostars }} co-stars, {{ insights.repeatCollaborators }} of them more than once
      </p>
      <div v-else class="sk h-4 w-64" />
    </div>

    <div v-if="!insights" class="flex flex-wrap gap-2">
      <div v-for="n in 8" :key="n" class="sk h-11 w-40 !rounded-full" />
    </div>
    <ul v-else-if="topCollaborators.length" class="reveal flex flex-wrap gap-2 list-none p-0 m-0">
      <li v-for="c in topCollaborators" :key="c.tmdbId">
        <button
          type="button"
          class="inline-flex items-center gap-2.5 rounded-full bg-slate-800/80 py-1 pl-1 pr-3.5 ring-1 transition-colors hover:ring-indigo-400/60"
          :class="selectedId === 'person-' + c.tmdbId ? 'ring-indigo-400' : 'ring-slate-700/80'"
          :aria-pressed="selectedId === 'person-' + c.tmdbId"
          @click="$emit('select', c.tmdbId)"
        >
          <NuxtImg
            v-if="c.imageUrl"
            :src="c.imageUrl"
            alt=""
            width="36"
            height="36"
            class="h-9 w-9 rounded-full bg-slate-700 object-cover object-top"
            loading="lazy"
            format="webp"
          />
          <span v-else class="h-9 w-9 rounded-full bg-slate-700" />
          <span class="max-w-[9rem] truncate text-sm font-semibold text-slate-200">{{ c.label }}</span>
          <span class="text-xs font-bold text-rose-300 tabular-nums">×{{ c.collabCount }}</span>
        </button>
      </li>
    </ul>
    <p v-else class="text-sm text-slate-400">Nobody appears in more than one of these titles.</p>
  </div>
</template>

<script setup lang="ts">
import type { GraphInsights } from '~/utils/orbitTypes'

const props = defineProps<{
  insights: GraphInsights | null
  loading?: boolean
  selectedId?: string | null
}>()

defineEmits<{ select: [tmdbId: number] }>()

const { imageUrl } = useTmdb()

const topCollaborators = computed(() =>
  (props.insights?.topCollaborators || []).slice(0, 8).map(c => ({
    ...c,
    imageUrl: c.image ? imageUrl(c.image, 'w185') : '',
  })),
)
</script>
