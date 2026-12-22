<template>
  <div class="orbit-panel flex max-h-[60%] flex-col p-3.5" role="region" :aria-label="node.label">
    <div class="flex gap-3">
      <NuxtImg
        v-if="imageSrc"
        :src="imageSrc"
        :alt="node.label"
        width="64"
        height="80"
        class="h-20 w-16 shrink-0 rounded-lg bg-slate-800 object-cover"
        :class="node.type === 'project' ? '' : 'object-top'"
        format="webp"
      />
      <div class="min-w-0 flex-1">
        <p class="text-xs text-slate-400">{{ typeLabel }}</p>
        <h3 class="text-base font-bold leading-snug text-slate-50">{{ node.label }}</h3>
        <p v-if="meta" class="mt-0.5 text-xs text-slate-400">{{ meta }}</p>
      </div>
      <button
        type="button"
        class="-mr-1 -mt-1 h-8 w-8 shrink-0 rounded-md text-slate-400 hover:bg-slate-800 hover:text-white"
        aria-label="Close details"
        @click="$emit('close')"
      >
        ✕
      </button>
    </div>

    <ul v-if="sharedTitles?.length" class="scrollbar mt-3 min-h-0 list-none space-y-1 overflow-y-auto border-t border-slate-700/60 p-0 pt-2.5">
      <li v-for="t in sharedTitles" :key="t.mediaType + '-' + t.id" class="flex justify-between gap-3 text-xs">
        <NuxtLink
          :to="t.mediaType === 'tv' ? '/tv/' + t.id : '/m/' + t.id"
          class="truncate text-indigo-300 hover:text-indigo-200"
        >
          {{ t.title }}
        </NuxtLink>
        <span v-if="t.year" class="shrink-0 tabular-nums text-slate-500">{{ t.year }}</span>
      </li>
    </ul>

    <div class="mt-3 flex shrink-0 gap-2">
      <NuxtLink v-if="node.type === 'project'" :to="projectHref" class="btn-secondary flex-1">
        Open {{ node.mediaType === 'tv' ? 'show' : 'movie' }}
      </NuxtLink>
      <template v-else>
        <button
          v-if="node.type !== 'actor'"
          type="button"
          class="btn-secondary flex-1"
          @click="$emit('recenter', node.tmdbId)"
        >
          Make center
        </button>
        <NuxtLink :to="'/actor/' + node.tmdbId" class="btn-secondary flex-1 !bg-slate-800 hover:!bg-slate-700">
          Open person
        </NuxtLink>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { GraphSharedTitle } from '~/utils/orbitTypes'

const props = defineProps<{
  node: Record<string, any>
  sharedTitles?: GraphSharedTitle[]
}>()

defineEmits<{
  recenter: [tmdbId: number]
  close: []
}>()

const { imageUrl } = useTmdb()

const imageSrc = computed(() =>
  props.node.image ? imageUrl(props.node.image, 'w185') : '',
)

const typeLabel = computed(() => {
  const n = props.node
  if (n.type === 'actor') return 'Center of this orbit'
  if (n.type === 'project') return n.mediaType === 'tv' ? 'TV show' : 'Movie'
  if (n.type === 'repeat') return 'Repeat collaborator'
  return 'Co-star'
})

const meta = computed(() => {
  const n = props.node
  return [
    n.year,
    n.character && `as ${n.character}`,
    n.collabCount >= 2 && `${n.collabCount} titles together`,
    n.voteAverage && `★ ${Number(n.voteAverage).toFixed(1)}`,
  ].filter(Boolean).join(' · ')
})

const projectHref = computed(() => {
  const n = props.node
  if (n.type !== 'project') return '/'
  return n.mediaType === 'tv' ? `/tv/${n.tmdbId}` : `/m/${n.tmdbId}`
})
</script>
