import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    vue(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.ico", "img/weather/*.svg"],
      manifest: {
        name: "FriLiv",
        short_name: "FriLiv",
        description: "Vær, tidevann, skredvarsel og kart for friluftslivet",
        lang: "nb",
        theme_color: "#070d18",
        background_color: "#070d18",
        display: "standalone",
        start_url: "/",
        icons: [48, 72, 96, 128, 144, 152, 192, 384, 512].map((s) => ({
          src: `img/icons/icon-${s}x${s}.png`,
          sizes: `${s}x${s}`,
          type: "image/png",
          purpose: "any",
        })),
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2,json}"],
        navigateFallback: "/index.html",
      },
    }),
  ],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
});
