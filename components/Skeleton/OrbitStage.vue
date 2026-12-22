<template>
  <!-- Mirrors ActorOrbitStage block for block -->
  <div class="space-y-4" aria-busy="true">
    <div class="sk-scope flex flex-wrap items-end justify-between gap-3">
      <div>
        <p class="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-300/90">
          Co-star orbit
        </p>
        <div class="flex h-7 sm:h-8 items-center mt-0.5"><div class="sk h-5 w-56" /></div>
        <div class="mt-1 w-[36rem] max-w-full space-y-1 py-0.5">
          <div class="sk h-3 w-full" />
          <div class="sk h-3 w-2/3" />
        </div>
      </div>
      <div class="flex flex-col items-stretch sm:items-end gap-2">
        <div class="flex gap-2">
          <div class="sk h-7 w-20" />
          <div class="sk h-7 w-20" />
        </div>
        <div class="flex flex-wrap gap-2 sm:gap-3">
          <div class="sk h-[34px] w-36" />
          <div class="sk h-[34px] w-28" />
          <div class="sk h-[34px] w-28" />
        </div>
      </div>
    </div>

    <ActorOrbitInsightsPanel :insights="null" loading />

    <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)] lg:items-start">
      <!-- Heights follow orbitGraphDefaults() -->
      <div class="h-[442px] min-[480px]:h-[522px] md:h-[642px] rounded-xl bg-slate-950 border border-slate-700/60">
        <SkeletonOrbitRings />
      </div>
      <div class="space-y-3">
        <ActorOrbitNodePanel :node="null" />
        <ActorOrbitNodeList :nodes="[]" loading />
      </div>
    </div>
  </div>
</template>
