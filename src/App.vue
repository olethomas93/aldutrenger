<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import AppHeader from "@/components/AppHeader.vue";
import BottomNav from "@/components/BottomNav.vue";

const route = useRoute();
const fullscreen = computed(() => Boolean(route.meta.fullscreen));
</script>

<template>
  <AppHeader v-if="!fullscreen" />
  <main>
    <RouterView v-slot="{ Component }">
      <Transition name="route" mode="out-in">
        <component :is="Component" />
      </Transition>
    </RouterView>
  </main>
  <BottomNav />
</template>
