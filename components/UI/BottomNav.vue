<template>
  <nav
    class="fixed inset-x-0 bottom-0 z-40 border-t border-slate-800 bg-slate-950/95 backdrop-blur-md md:hidden"
    aria-label="Primary"
  >
    <ul class="mx-auto flex h-16 max-w-md list-none items-stretch p-0">
      <li v-for="tab in tabs" :key="tab.to" class="flex-1">
        <NuxtLink
          :to="tab.to"
          class="flex h-full flex-col items-center justify-center gap-1 text-[11px] font-bold transition-colors"
          :class="isActive(tab) ? 'text-indigo-300' : 'text-slate-400 hover:text-slate-200'"
          :aria-current="isActive(tab) ? 'page' : undefined"
        >
          <svg
            viewBox="0 0 24 24"
            class="h-[22px] w-[22px]"
            fill="none"
            stroke="currentColor"
            stroke-width="1.9"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path :d="tab.icon" />
          </svg>
          {{ tab.label }}
        </NuxtLink>
      </li>
    </ul>
  </nav>
</template>

<script setup lang="ts">
interface Tab {
  to: string
  label: string
  /** SVG path on a 24×24 grid. */
  icon: string
  /** Sections without a tab of their own that belong under this one. */
  also?: string[]
}

const tabs: Tab[] = [
  { to: '/', label: 'Home', icon: 'M4 11l8-7 8 7v9H4z' },
  {
    to: '/discover',
    label: 'Discover',
    icon: 'M3 12a9 9 0 1018 0 9 9 0 10-18 0M15.5 8.5l-2 5-5 2 2-5z',
    also: ['/100', '/collections', '/collection'],
  },
  {
    to: '/orbit',
    label: 'Orbit',
    icon: 'M9.2 12a2.8 2.8 0 105.6 0 2.8 2.8 0 10-5.6 0M2.9 16.2c-1.4-3 1.6-7.3 6.7-9.6s10.1-1.7 11.5 1.300-1.600 7.300-6.7 9.6-10.1 1.7-11.5-1.300',
  },
  { to: '/tonight', label: 'Tonight', icon: 'M20 14A8 8 0 1110 4a7 7 0 0010 10z' },
  { to: '/search', label: 'Search', icon: 'M5 11a6 6 0 1012 0 6 6 0 10-12 0M15.5 15.5L21 21' },
]

const route = useRoute()

function isActive(tab: Tab): boolean {
  if (tab.to === '/') return route.path === '/'
  return [tab.to, ...(tab.also ?? [])].some(p => route.path === p || route.path.startsWith(`${p}/`))
}
</script>
