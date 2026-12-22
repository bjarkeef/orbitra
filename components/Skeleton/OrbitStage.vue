<template>
  <!-- Mirrors ActorOrbitStage block for block -->
  <div class="space-y-3" aria-busy="true">
    <div class="sk-scope flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div v-if="showTitle" class="flex h-7 sm:h-8 w-full items-center"><div class="sk h-5 w-56" /></div>
      <div class="flex flex-wrap gap-2 sm:gap-3">
        <div class="sk h-[34px] w-36" />
        <div class="sk h-[34px] w-28" />
        <div class="sk h-[34px] w-28" />
      </div>
      <div class="sk h-9 w-24" />
    </div>
    <div class="orbit-canvas">
      <SkeletonOrbitRings />
    </div>
    <ActorOrbitInsightsPanel :insights="null" loading />
  </div>
</template>

<script setup lang="ts">
defineProps<{ showTitle?: boolean }>()
</script>
