<template>
  <div class="page-shell !pt-4 pb-16">
    <div class="mb-3 flex items-end justify-between gap-3">
      <div>
        <NuxtLink to="/orbit" class="text-xs font-semibold text-indigo-300 hover:text-indigo-200">
          ← All orbits
        </NuxtLink>
        <h1 class="mt-1 text-2xl sm:text-3xl font-black text-white">
          <Transition name="fade-swap" mode="out-in">
            <span :key="personName" class="inline-block">{{ personName ? `${personName}'s orbit` : 'Orbit' }}</span>
          </Transition>
        </h1>
      </div>
      <NuxtLink
        v-if="personId"
        :to="'/actor/' + personId + '?view=orbit'"
        class="orbit-tool shrink-0"
      >
        Person page
      </NuxtLink>
    </div>

    <div v-if="errorMsg" class="section-card text-center py-12">
      <p class="text-rose-300">{{ errorMsg }}</p>
      <NuxtLink to="/orbit" class="btn-ghost mt-4 inline-block">Back to orbit explorer</NuxtLink>
    </div>

    <ActorOrbit
      v-else
      :person-id="personId"
      :person-name="personName"
    />
  </div>
</template>

<script setup lang="ts">
definePageMeta({
  // One page instance for every person: hopping between orbits animates instead of reloading,
  // and keeps the scroll position so the graph stays in view.
  key: 'orbit-person',
  scrollToTop: (to, from) => to.name !== from.name,
})

const route = useRoute()
const nameHint = useOrbitNameHint()
const { getPersonDetailed, imageUrl } = useTmdb()

const personId = computed(() => String(route.params.personId))

const { data: person, error } = useLazyAsyncData(
  () => `orbit-person-${personId.value}`,
  () => getPersonDetailed(personId.value),
  { watch: [personId] },
)

const personName = computed(() => {
  if (person.value?.name) return person.value.name
  return nameHint.value?.id === personId.value ? nameHint.value.name : ''
})
const errorMsg = computed(() => {
  const e = error.value as { statusMessage?: string, message?: string } | null
  if (!e) return null
  return e.statusMessage || e.message || 'Could not load person'
})

const pageTitle = computed(() =>
  personName.value ? `${personName.value} · Orbit — Orbitra` : 'Orbit — Orbitra',
)
const pageDescription = computed(() =>
  personName.value
    ? `See who ${personName.value} keeps working with: an interactive co-star graph on Orbitra.`
    : 'Co-star orbit graph on Orbitra.',
)
const defaultPreview = useSharePreviewImage()
const portrait = computed(() => imageUrl(person.value?.profile_path, 'w500'))

useSeoMeta({
  title: pageTitle,
  description: pageDescription,
  ogTitle: pageTitle,
  ogDescription: pageDescription,
  ogImage: () => portrait.value || defaultPreview,
  // Portraits get cropped badly in the wide card, so use the small one for them.
  twitterCard: () => portrait.value ? 'summary' : 'summary_large_image',
})
</script>
