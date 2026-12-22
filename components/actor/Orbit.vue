<template>
  <ClientOnly>
    <OrbitStage :person-id="personId" :person-name="personName" :sync-route="true" :show-title="showTitle" />
    <template #fallback>
      <SkeletonOrbitStage :show-title="showTitle" />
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

const props = defineProps<{
  personId: number | string
  personName?: string
  showTitle?: boolean
}>()

const OrbitStage = defineAsyncComponent({
  loader: () => import('~/components/actor/OrbitStage.vue'),
  // The loading component gets no props, so hand it the one that affects its height.
  loadingComponent: () => h(SkeletonOrbitStage, { showTitle: props.showTitle }),
  delay: 0,
  suspensible: false,
})
</script>
