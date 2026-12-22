<template>
  <ClientOnly>
    <OrbitStage :person-id="personId" :person-name="personName" :sync-route="true" />
    <template #fallback>
      <SkeletonOrbitStage />
    </template>
  </ClientOnly>
</template>

<script setup lang="ts">
/**
 * Entry point for the orbit on any page. The canvas and its simulation are client-only and
 * code-split; the same skeleton covers the server render and the chunk download, so the
 * space is never blank.
 */
import SkeletonOrbitStage from '~/components/Skeleton/OrbitStage.vue'

defineProps<{
  personId: number | string
  personName?: string
}>()

const OrbitStage = defineAsyncComponent({
  loader: () => import('~/components/actor/OrbitStage.vue'),
  loadingComponent: SkeletonOrbitStage,
  delay: 0,
  suspensible: false,
})
</script>
