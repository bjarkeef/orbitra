<template>
  <div class="sk-scope pb-16" aria-busy="true">
    <!-- Hero: same box, poster size and text column as the real page -->
    <header class="relative w-full overflow-hidden bg-gradient-to-t from-slate-950 to-slate-900">
      <div
        v-if="variant === 'episode'"
        class="max-w-screen-2xl mx-auto px-4 sm:px-6 pt-8 pb-10 min-h-[16rem] sm:min-h-[20rem]"
      >
        <div class="sk h-3 w-52 mb-6" />
        <div class="flex flex-col lg:flex-row gap-6 lg:gap-10 items-start">
          <div class="sk w-full max-w-xl lg:max-w-md shrink-0 mx-auto lg:mx-0 aspect-video !rounded-2xl" />
          <div class="flex-1 w-full flex flex-col items-center lg:items-start">
            <div class="sk h-8 w-3/5 max-w-md" />
            <div class="mt-5 flex gap-2">
              <div v-for="n in 3" :key="n" class="sk h-6 w-20 !rounded-full" />
            </div>
            <div class="mt-6 flex gap-2">
              <div v-for="n in 2" :key="n" class="sk h-8 w-32 !rounded-full" />
            </div>
          </div>
        </div>
      </div>

      <div
        v-else
        class="max-w-screen-2xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row gap-8 items-end"
        :class="hero.box"
      >
        <div class="sk shrink-0 mx-auto sm:mx-0 aspect-[2/3] !rounded-2xl" :class="hero.poster" />
        <div class="flex-1 w-full min-w-0 pb-1 flex flex-col items-center sm:items-start">
          <div v-if="variant === 'season' || variant === 'collection'" class="sk mb-3 h-3.5 w-24" />
          <div class="sk h-8 sm:h-11 w-4/5 max-w-lg" />
          <div v-if="variant === 'title'" class="sk mt-3.5 h-4 w-2/3 max-w-xs" />
          <div v-if="variant === 'collection'" class="mt-5 w-full max-w-2xl space-y-2.5">
            <div class="sk h-3.5 w-full" />
            <div class="sk h-3.5 w-3/4" />
          </div>
          <div class="mt-5 flex flex-wrap justify-center sm:justify-start gap-2">
            <div v-for="n in variant === 'title' ? 5 : 3" :key="n" class="sk h-6 w-20 !rounded-full" />
          </div>
          <div v-if="variant === 'person'" class="sk mt-5 h-7 w-28 !rounded-full" />
          <div v-if="variant === 'person'" class="sk mt-3 h-7 w-20 !rounded-full" />
          <div v-if="variant === 'collection'" class="sk mt-6 h-2.5 w-full max-w-md !rounded-full" />
        </div>
      </div>
    </header>

    <div
      class="max-w-screen-2xl mx-auto px-4 sm:px-6 relative"
      :class="variant === 'episode' ? 'mt-8' : '-mt-4'"
    >
      <!-- Person: the orbit comes first -->
      <div v-if="variant === 'person'" class="space-y-8">
        <div class="section-card">
          <SkeletonOrbitStage show-title />
        </div>
        <div class="grid gap-6 lg:grid-cols-3">
          <div class="lg:col-span-2 section-card">
            <div class="sk h-6 w-28" />
            <div class="mt-5 space-y-3">
              <div v-for="w in ['100%', '96%', '99%', '92%', '60%']" :key="w" class="sk h-3.5" :style="{ width: w }" />
            </div>
          </div>
          <div class="section-card space-y-4">
            <div class="sk h-6 w-16" />
            <div class="sk h-3.5 w-28" />
            <div class="sk h-3.5 w-44" />
            <div class="sk aspect-[4/3] w-full" />
          </div>
        </div>
      </div>

      <!-- Collection: numbered watch order -->
      <div v-else-if="variant === 'collection'">
        <div class="pt-6 mb-6 space-y-2">
          <div class="sk h-7 w-44" />
          <div class="sk h-3.5 w-64" />
        </div>
        <div v-for="n in 3" :key="n" class="flex gap-4 sm:gap-8 pb-10">
          <div class="w-10 sm:w-12 shrink-0">
            <div class="sk h-10 w-10 sm:h-12 sm:w-12 !rounded-full" />
          </div>
          <div class="flex-1 flex flex-col sm:flex-row rounded-2xl overflow-hidden bg-slate-800/80 ring-1 ring-slate-700/80">
            <div class="sk sm:w-40 md:w-48 shrink-0 aspect-[2/3] sm:aspect-auto sm:min-h-[14rem] !rounded-none" />
            <div class="flex-1 p-5 sm:p-6 space-y-3">
              <div class="sk h-3 w-24" />
              <div class="sk h-6 w-1/2" />
              <div class="sk h-3.5 w-32" />
              <div class="sk h-3.5 w-full" />
              <div class="sk h-3.5 w-4/5" />
            </div>
          </div>
        </div>
      </div>

      <!-- Movie, TV, season, episode: main column + info card -->
      <div v-else class="grid gap-6 lg:grid-cols-3 lg:items-start">
        <div class="lg:col-span-2 space-y-6 min-w-0">
          <div class="section-card">
            <div class="sk h-6 w-28" />
            <div class="mt-5 space-y-3">
              <div class="sk h-3.5 w-full" />
              <div class="sk h-3.5 w-11/12" />
              <div v-if="variant === 'title'" class="sk h-3.5 w-3/5" />
            </div>
          </div>

          <div v-if="variant === 'title'" class="section-card overflow-hidden">
            <div class="sk h-6 w-24" />
            <div class="sk mt-2 mb-4 h-3 w-48" />
            <div class="flex gap-2">
              <div v-for="n in 6" :key="n" class="sk shrink-0 w-40 sm:w-48 aspect-video" />
            </div>
          </div>

          <SkeletonCastRail />

          <div v-if="variant === 'season'" class="section-card space-y-3">
            <div class="sk h-6 w-28" />
            <div v-for="n in 4" :key="n" class="flex flex-col sm:flex-row gap-3 sm:gap-4 rounded-xl bg-slate-900/50 ring-1 ring-slate-700/50 p-3">
              <div class="sk sm:w-44 shrink-0 aspect-video" />
              <div class="flex-1 space-y-2.5 pt-1">
                <div class="sk h-4 w-1/2" />
                <div class="sk h-3 w-full" />
                <div class="sk h-3 w-2/3" />
              </div>
            </div>
          </div>
        </div>

        <aside class="section-card space-y-5">
          <div class="sk h-6 w-32" />
          <div class="flex items-center justify-between gap-3">
            <div class="space-y-2">
              <div class="sk h-3 w-20" />
              <div class="sk h-9 w-16" />
            </div>
            <div class="sk h-14 w-14" />
          </div>
          <div class="sk h-2 w-full !rounded-full" />
          <div class="space-y-3">
            <div v-for="w in ['70%', '55%', '62%', '48%']" :key="w" class="sk h-3.5" :style="{ width: w }" />
          </div>
        </aside>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Full-page skeleton for the detail routes. Each variant copies the boxes of its page, so
 * content lands where its placeholder was. When a page's layout changes, change it here too.
 */
const props = withDefaults(defineProps<{
  /** `title` covers movies and TV shows. */
  variant?: 'title' | 'person' | 'season' | 'episode' | 'collection'
}>(), {
  variant: 'title',
})

const hero = computed(() => {
  if (props.variant === 'season') {
    return { box: 'pt-8 pb-10 min-h-[18rem] sm:min-h-[22rem]', poster: 'w-32 sm:w-40 md:w-44' }
  }
  if (props.variant === 'collection') {
    return {
      box: 'pt-8 pb-12 sm:pb-16 min-h-[22rem] sm:min-h-[28rem] md:min-h-[32rem]',
      poster: 'w-36 sm:w-44 md:w-52',
    }
  }
  return { box: 'pt-10 pb-12 min-h-[20rem] sm:min-h-[24rem]', poster: 'w-36 sm:w-44 md:w-48' }
})
</script>
