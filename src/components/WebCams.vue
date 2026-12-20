<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { Camera, ExternalLink } from "lucide-vue-next";

const CAMS = [
  { port: 8447, name: "Kamera 1" },
  { port: 8442, name: "Kamera 2" },
  { port: 8444, name: "Kamera 3" },
];

const base = (port: number) => `https://camera.strandafjellet.no:${port}/axis-cgi`;
const still = (port: number, t: number) => `${base(port)}/jpg/image.cgi?resolution=800x450&t=${t}`;
const live = (port: number) => `${base(port)}/mjpg/video.cgi?resolution=800x450`;

// Stills refreshed every 30 s are much lighter on mobile data than the MJPEG stream.
const tick = ref(Date.now());
const failed = ref(new Set<number>());
let timer: number | undefined;
onMounted(() => (timer = window.setInterval(() => (tick.value = Date.now()), 30_000)));
onUnmounted(() => clearInterval(timer));
</script>

<template>
  <div class="cams">
    <a
      v-for="cam in CAMS"
      :key="cam.port"
      :href="live(cam.port)"
      target="_blank"
      rel="noopener"
      class="cam card card--interactive"
    >
      <div class="offline" aria-hidden="true">
        <Camera :size="28" /><span>{{ failed.has(cam.port) ? "Kamera utilgjengelig" : "Laster bilde …" }}</span>
      </div>
      <img
        v-if="!failed.has(cam.port)"
        :src="still(cam.port, tick)"
        :alt="`Strandafjellet ${cam.name}`"
        loading="lazy"
        @error="failed.add(cam.port)"
      />
      <div class="overlay">
        <span class="pill"><span class="live-dot" /> {{ cam.name }}</span>
        <span class="pill open"><ExternalLink :size="13" /> Live</span>
      </div>
    </a>
  </div>
</template>

<style scoped>
.cams {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
  gap: 14px;
}

.cam {
  padding: 0;
  overflow: hidden;
  aspect-ratio: 16 / 9;
}

.cam img {
  position: relative;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.6s var(--ease);
}

.cam:hover img { transform: scale(1.03); }

.offline {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 8px;
  color: var(--text-faint);
  font-size: 13px;
}

.overlay {
  position: absolute;
  inset: auto 0 0 0;
  display: flex;
  justify-content: space-between;
  padding: 12px;
  background: linear-gradient(0deg, rgba(7, 13, 24, 0.75), transparent);
}

.overlay .pill {
  background: rgba(7, 13, 24, 0.6);
  color: var(--text);
  backdrop-filter: blur(8px);
}
</style>
