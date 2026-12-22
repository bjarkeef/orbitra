<template>
  <!-- Matches a "Cast" card holding a CastRail -->
  <div class="section-card overflow-hidden" aria-busy="true">
    <div class="sk mb-4 h-6 w-20" />
    <div class="flex gap-3">
      <div v-for="n in 12" :key="n" class="w-36 shrink-0 space-y-4 p-2">
        <div class="sk h-32 w-32" />
        <div class="space-y-2">
          <div class="sk h-3 w-24" />
          <div class="sk h-3 w-16" />
        </div>
      </div>
    </div>
  </div>
</template>
