<script setup lang="ts">
withDefaults(defineProps<{ size?: number }>(), { size: 36 });
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 100 100" fill="none" aria-hidden="true" class="logo">
    <defs>
      <linearGradient id="logo-ring" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#5eead4" />
        <stop offset="1" stop-color="#818cf8" />
      </linearGradient>
    </defs>
    <circle cx="50" cy="50" r="46" stroke="url(#logo-ring)" stroke-width="4" />
    <g stroke="currentColor" stroke-width="3.2" stroke-linecap="square">
      <path d="M26 66 H45 V28" />
      <path d="M50.5 28 V67" />
      <path d="M50.5 29.5 H74" />
      <path d="M50.5 48 H71" />
    </g>
  </svg>
</template>

<style scoped>
.logo { color: var(--text); }
</style>
