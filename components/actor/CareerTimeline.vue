<template>
  <div>
    <div class="flex flex-wrap items-center gap-2 mb-6">
      <template v-if="isLong">
        <button
          v-for="opt in scopes"
          :key="opt.value"
          type="button"
          class="tl-chip"
          :class="{ 'tl-chip-on': scope === opt.value }"
          :aria-pressed="scope === opt.value"
          @click="scope = opt.value"
        >
          {{ opt.label }}
        </button>
      </template>
      <button
        v-if="canHideAppearances && (!isLong || scope === 'all')"
        type="button"
        class="tl-chip"
        :class="{ 'tl-chip-on': showAppearances }"
        :aria-pressed="showAppearances"
        title="Talk shows, award shows and archive footage as themselves"
        @click="showAppearances = !showAppearances"
      >
        {{ showAppearances ? 'Hide' : 'Show' }} {{ appearances.length }} guest {{ appearances.length === 1 ? 'appearance' : 'appearances' }}
      </button>

      <button
        type="button"
        class="tl-chip ml-auto"
        :aria-label="`Sorted ${order} first. Switch order`"
        @click="order = order === 'newest' ? 'oldest' : 'newest'"
      >
        <span aria-hidden="true">{{ order === 'newest' ? '↓' : '↑' }}</span>
        {{ order === 'newest' ? 'Newest first' : 'Oldest first' }}
      </button>
    </div>

    <div class="space-y-6">
      <section
        v-for="(group, i) in decades"
        :key="group.decade ?? 'undated'"
        class="relative pl-6 border-l border-slate-700"
      >
        <span
          class="absolute -left-[7px] top-1.5 h-3.5 w-3.5 rounded-full ring-4 ring-slate-800"
          :class="isOpen(group, i) ? 'bg-indigo-500' : 'bg-slate-600'"
        />
        <h3 class="text-lg font-bold text-indigo-200">
          <button
            v-if="collapsible"
            type="button"
            class="group flex w-full items-baseline gap-3 text-left"
            :aria-expanded="isOpen(group, i)"
            @click="toggled[keyOf(group)] = !isOpen(group, i)"
          >
            <span class="shrink-0 group-hover:text-white transition-colors">{{ labelOf(group) }}</span>
            <span class="shrink-0 text-xs font-normal text-slate-500">{{ countOf(group) }}</span>
            <span class="min-w-0 flex-1 truncate text-sm font-normal text-slate-400">
              {{ isOpen(group, i) ? '' : previewOf(group) }}
            </span>
            <span
              class="shrink-0 text-2xl leading-none text-slate-400 transition-transform motion-reduce:transition-none"
              :class="{ 'rotate-90': isOpen(group, i) }"
              aria-hidden="true"
            >›</span>
          </button>
          <template v-else>{{ labelOf(group) }}</template>
        </h3>

        <ul
          v-if="isOpen(group, i)"
          class="mt-2 grid gap-x-6 gap-y-1 md:grid-cols-2 xl:grid-cols-3 list-none p-0 m-0"
        >
          <li v-for="t in group.items" :key="t.key" class="min-w-0">
            <NuxtLink
              :to="t.media_type === 'tv' ? `/tv/${t.id}` : `/m/${t.id}`"
              class="flex gap-3 items-center rounded-lg hover:bg-slate-900/60 p-2 -ml-2 transition-colors"
            >
              <NuxtImg
                v-if="t.poster_path"
                :src="imageUrl(t.poster_path, 'w185')"
                alt=""
                width="40"
                height="60"
                class="w-10 h-[3.75rem] object-cover rounded bg-slate-900 shrink-0"
                loading="lazy"
                format="webp"
              />
              <span v-else class="w-10 h-[3.75rem] rounded bg-slate-900 shrink-0" />
              <span class="min-w-0">
                <span class="block truncate font-semibold text-slate-100">{{ t.title }}</span>
                <span class="block truncate text-xs text-slate-400 mt-0.5">
                  <span v-if="t.year" class="font-semibold text-indigo-300 tabular-nums">{{ t.year }} · </span>{{ rolesOf(t) }}
                </span>
                <span class="block text-xs text-slate-500 mt-0.5">
                  {{ t.media_type === 'tv' ? 'TV' : 'Movie' }}<template v-if="t.vote_average"> · ★ {{ t.vote_average.toFixed(1) }}</template>
                </span>
              </span>
            </NuxtLink>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  careerHighlights,
  groupCreditsByDecade,
  isSelfAppearance,
} from '~/utils/personCredits'
import type { AggregatedPersonCredit, CreditDecade, TimelineOrder } from '~/utils/personCredits'

const props = defineProps<{ titles: AggregatedPersonCredit[] }>()

const { imageUrl } = useTmdb()

/** Careers up to this size are shown whole, without highlights or folding. */
const LONG_CAREER = 24

const order = ref<TimelineOrder>('newest')
const scope = ref<'highlights' | 'all'>('highlights')
const showAppearances = ref(false)
const toggled = ref<Record<string, boolean>>({})

const appearances = computed(() => props.titles.filter(isSelfAppearance))
const work = computed(() => props.titles.filter(t => !isSelfAppearance(t)))
/** People known mostly as themselves would otherwise get an empty timeline. */
const canHideAppearances = computed(() => appearances.value.length > 0 && work.value.length >= 5)
const main = computed(() => (canHideAppearances.value ? work.value : props.titles))
const isLong = computed(() => main.value.length > LONG_CAREER)

const scopes = computed(() => [
  { value: 'highlights' as const, label: 'Highlights' },
  { value: 'all' as const, label: `All ${main.value.length} titles` },
])

const visible = computed(() => {
  if (isLong.value && scope.value === 'highlights') return careerHighlights(main.value)
  return showAppearances.value ? props.titles : main.value
})

const decades = computed(() => groupCreditsByDecade(visible.value, order.value))
const collapsible = computed(() => visible.value.length > LONG_CAREER && decades.value.length > 1)

/** Undated titles stay folded, so the first dated decade is the one that starts open. */
const firstDated = computed(() => decades.value.findIndex(g => g.decade != null))

function keyOf(group: CreditDecade) {
  return String(group.decade ?? 'undated')
}

function isOpen(group: CreditDecade, index: number) {
  if (!collapsible.value) return true
  return toggled.value[keyOf(group)] ?? index === Math.max(0, firstDated.value)
}

function labelOf(group: CreditDecade) {
  return group.decade == null ? 'No date yet' : `${group.decade}s`
}

function countOf(group: CreditDecade) {
  return group.items.length === 1 ? '1 title' : `${group.items.length} titles`
}

/** Best-known names, so a folded decade still says something. */
function previewOf(group: CreditDecade) {
  return group.items
    .slice()
    .sort((a, b) => b.vote_count - a.vote_count)
    .slice(0, 3)
    .map(t => t.title)
    .join(', ')
}

function rolesOf(t: AggregatedPersonCredit) {
  const labels = t.roles.map(r => r.label)
  return labels.length > 2 ? `${labels.slice(0, 2).join(', ')} +${labels.length - 2}` : labels.join(', ')
}
</script>

<style scoped>
.tl-chip {
  @apply rounded-full bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-300 ring-1 ring-slate-700 transition-colors hover:bg-slate-700;
}

.tl-chip-on {
  @apply bg-indigo-600 text-white ring-indigo-500 hover:bg-indigo-500;
}
</style>
