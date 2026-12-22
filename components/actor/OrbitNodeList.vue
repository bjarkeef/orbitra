<template>
  <div class="orbit-panel flex flex-col p-3" :aria-busy="loading" @keydown.esc.stop="$emit('close')">
    <div class="mb-2 flex items-center gap-2">
      <input
        ref="searchEl"
        v-model="filter"
        type="search"
        placeholder="Find a person or title"
        aria-label="Find a person or title in this orbit"
        class="input-field min-w-0 flex-1 !py-1.5 text-sm"
      />
      <button
        type="button"
        class="h-8 w-8 shrink-0 rounded-md text-slate-400 hover:bg-slate-800 hover:text-white"
        aria-label="Close list"
        @click="$emit('close')"
      >
        ✕
      </button>
    </div>
    <div v-if="!nodes.length" class="sk-scope space-y-0.5">
      <div v-for="n in 8" :key="n" class="flex h-8 items-center gap-2 px-2">
        <span class="sk h-2 w-2 !rounded-full" />
        <span class="sk h-3" :style="{ width: 45 + (n * 17) % 30 + '%' }" />
        <span class="sk ml-auto h-2.5 w-9" />
      </div>
    </div>
    <ul
      v-else
      :key="nodes[0]?.id"
      class="scrollbar min-h-0 list-none space-y-0.5 overflow-y-auto p-0.5 m-0 transition-opacity"
      :class="loading ? 'opacity-50' : ''"
      role="listbox"
      :aria-label="'Orbit nodes'"
    >
      <li
        v-for="n in sorted"
        :key="n.id"
        role="option"
        :aria-selected="n.id === selectedId"
        tabindex="0"
        class="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left cursor-pointer transition-colors"
        :class="n.id === selectedId
          ? 'bg-indigo-500/20 ring-1 ring-indigo-400/40'
          : 'hover:bg-slate-800/80'"
        @click="$emit('select', n)"
        @keydown.enter.prevent="$emit('select', n)"
      >
        <span
          class="w-2 h-2 rounded-full shrink-0"
          :class="dotClass(n.type)"
          aria-hidden="true"
        />
        <span class="text-sm text-slate-200 truncate flex-1">{{ n.label }}</span>
        <span class="text-[10px] uppercase text-slate-500 shrink-0">{{ typeShort(n) }}</span>
        <span v-if="n.collabCount && n.collabCount >= 2" class="text-[10px] font-bold text-rose-300 tabular-nums">
          ×{{ n.collabCount }}
        </span>
      </li>
    </ul>
    <p v-if="nodes.length && !sorted.length" class="px-2 py-3 text-sm text-slate-400">Nobody here by that name.</p>
  </div>
</template>

<script setup lang="ts">
import type { GraphNode } from '~/utils/orbitTypes'

const props = defineProps<{
  nodes: GraphNode[]
  selectedId?: string | null
  loading?: boolean
}>()

defineEmits<{
  select: [node: GraphNode]
  close: []
}>()

const filter = ref('')
const searchEl = ref<HTMLInputElement | null>(null)

onMounted(() => {
  // Skip on touch screens, where focus would pull up the keyboard over the list.
  if (window.matchMedia('(hover: hover)').matches) searchEl.value?.focus({ preventScroll: true })
})

const sorted = computed(() => {
  const order: Record<string, number> = { actor: 0, project: 1, repeat: 2, costar: 3 }
  const query = filter.value.trim().toLowerCase()
  return props.nodes.filter(n => n.label.toLowerCase().includes(query)).sort((a, b) => {
    const d = (order[a.type] ?? 9) - (order[b.type] ?? 9)
    if (d) return d
    if ((b.collabCount || 0) !== (a.collabCount || 0)) {
      return (b.collabCount || 0) - (a.collabCount || 0)
    }
    return a.label.localeCompare(b.label)
  })
})

function typeShort(n: GraphNode) {
  if (n.type === 'actor') return 'center'
  if (n.type === 'project') return n.mediaType === 'tv' ? 'tv' : 'movie'
  if (n.type === 'repeat') return 'repeat'
  return 'co-star'
}

function dotClass(type: string) {
  if (type === 'actor') return 'bg-indigo-500'
  if (type === 'project') return 'bg-amber-500'
  if (type === 'repeat') return 'bg-rose-400'
  return 'bg-emerald-500'
}
</script>
