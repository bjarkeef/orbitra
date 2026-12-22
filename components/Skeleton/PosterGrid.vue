<template>
  <div class="sk-scope poster-grid" aria-busy="true">
    <SkeletonPoster v-for="n in count" :key="n" />
  </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{ count?: number }>(), { count: 12 })
</script>
