<template>
  <!-- Matches the cards on /collections -->
  <div class="sk-scope" aria-busy="true">
    <div class="sk mb-4 h-5 w-48" />
    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <div v-for="n in 9" :key="n" class="section-card flex flex-col gap-3">
        <div class="flex gap-3">
          <div class="sk h-24 w-16 shrink-0" />
          <div class="flex-1 space-y-2 pt-1">
            <div class="sk h-4 w-4/5" />
            <div class="sk h-3 w-1/2" />
          </div>
        </div>
        <div class="space-y-1.5">
          <div class="sk h-2.5 w-full" />
          <div class="sk h-2.5 w-2/3" />
        </div>
      </div>
    </div>
  </div>
</template>
