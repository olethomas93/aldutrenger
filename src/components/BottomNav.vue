<script setup lang="ts">
import { House, CloudSun, Waves, Mountain, Bus, Map, Zap } from "lucide-vue-next";

const items = [
  { to: "/", label: "Hjem", icon: House },
  { to: "/weather", label: "Vær", icon: CloudSun },
  { to: "/sea", label: "Hav", icon: Waves },
  { to: "/mountain", label: "Fjell", icon: Mountain },
  { to: "/travel", label: "Reise", icon: Bus },
  { to: "/energy", label: "Energi", icon: Zap },
  { to: "/map", label: "Kart", icon: Map },
];
</script>

<template>
  <nav class="nav" aria-label="Hovedmeny">
    <RouterLink
      v-for="item in items"
      :key="item.to"
      :to="item.to"
      class="nav-item"
      exact-active-class="active"
    >
      <span class="icon"><component :is="item.icon" :size="21" :stroke-width="1.8" /></span>
      <span class="label">{{ item.label }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.nav {
  position: fixed;
  z-index: 1000;
  left: 50%;
  bottom: calc(12px + var(--safe-bottom));
  transform: translateX(-50%);
  display: flex;
  gap: 2px;
  padding: 6px;
  border-radius: 26px;
  background: rgba(13, 22, 38, 0.72);
  border: 1px solid var(--border-strong);
  backdrop-filter: blur(24px) saturate(160%);
  -webkit-backdrop-filter: blur(24px) saturate(160%);
  box-shadow: 0 20px 40px -10px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.06);
  width: max-content;
  max-width: calc(100vw - 24px);
}

.nav-item {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  width: 48px;
  padding: 8px 0 6px;
  border-radius: 20px;
  color: var(--text-faint);
  font-size: 11px;
  font-weight: 500;
  transition: color 0.25s var(--ease), background 0.25s var(--ease);
}

.nav-item:hover { color: var(--text-muted); }

.nav-item.active {
  color: var(--text);
  background: var(--surface-strong);
}

.nav-item.active .icon { color: var(--accent); filter: drop-shadow(0 0 8px var(--accent-glow)); }

.icon { transition: transform 0.3s var(--ease); }
.nav-item:active .icon { transform: scale(0.88); }

@media (min-width: 640px) {
  .nav-item { width: 72px; }
}
</style>
