<template>
  <header
    class="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/90 text-slate-200 backdrop-blur-md supports-[backdrop-filter]:bg-slate-950/75"
  >
    <div class="max-w-screen-2xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4">
      <NuxtLink
        to="/"
        class="shrink-0 font-black text-base sm:text-lg tracking-[0.18em] text-white hover:text-indigo-100 transition-colors"
      >
        ORBITRA
      </NuxtLink>

      <nav
        class="hidden md:flex flex-1 justify-center items-center gap-1 lg:gap-1.5"
        aria-label="Primary"
      >
        <NuxtLink
          v-for="link in links"
          :key="link.to"
          :to="link.to"
          class="nav-link shrink-0"
          active-class="nav-link-active"
        >
          {{ link.label }}
        </NuxtLink>
      </nav>

      <!-- On phones the main links are in UIBottomNav -->
      <NuxtLink
        to="/settings"
        class="-mr-2 inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-400 hover:text-slate-100 md:hidden"
        active-class="!text-indigo-300"
        aria-label="Settings"
      >
        <svg
          viewBox="0 0 24 24"
          class="h-[22px] w-[22px]"
          fill="none"
          stroke="currentColor"
          stroke-width="1.9"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 104 0 2 2 0 10-4 0M7 17a2 2 0 104 0 2 2 0 10-4 0" />
        </svg>
      </NuxtLink>
    </div>
  </header>
</template>

<script setup lang="ts">
const links = [
  { to: '/', label: 'Home' },
  { to: '/100', label: 'Top 100' },
  { to: '/discover', label: 'Discover' },
  { to: '/tonight', label: 'Tonight' },
  { to: '/orbit', label: 'Orbit' },
  { to: '/collections', label: 'Collections' },
  { to: '/search', label: 'Search' },
  { to: '/settings', label: 'Settings' },
]
</script>

<style scoped>
.nav-link {
  @apply rounded-full px-2.5 lg:px-3.5 py-1.5 text-sm font-semibold text-slate-400
    hover:text-slate-100 hover:bg-slate-800/80 transition-colors;
}
.nav-link-active {
  @apply text-white bg-indigo-500/25 ring-1 ring-indigo-400/35 hover:bg-indigo-500/30;
}
</style>
