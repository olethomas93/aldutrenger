<script setup lang="ts">
import { TriangleAlert, RefreshCw } from "lucide-vue-next";

defineProps<{ error?: string | null; loading?: boolean; height?: number }>();
defineEmits<{ retry: [] }>();
</script>

<template>
  <div v-if="error" class="card state">
    <TriangleAlert :size="22" class="icon" />
    <p>{{ error }}</p>
    <button class="btn" @click="$emit('retry')"><RefreshCw :size="15" /> Prøv igjen</button>
  </div>
  <div v-else-if="loading" class="skeleton" :style="{ height: `${height ?? 160}px` }" aria-busy="true">
    <span class="sr-only">Laster …</span>
  </div>
</template>

<style scoped>
.state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  text-align: center;
  padding: 28px 20px;
  color: var(--text-muted);
}
.icon { color: var(--warm); }
</style>
