import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { VitePWA } from "vite-plugin-pwa";

// Same proxies as netlify.toml, for `npm run dev` and `npm run preview`.
const proxy = {
  "/proxy/statnett": {
    target: "https://driftsdata.statnett.no",
    changeOrigin: true,
    rewrite: (p: string) => p.replace(/^\/proxy\/statnett/, "/restapi"),
  },
  "/proxy/energy-charts": {
    target: "https://api.energy-charts.info",
    changeOrigin: true,
    rewrite: (p: string) => p.replace(/^\/proxy\/energy-charts/, ""),
  },
};

export default defineConfig({
  server: { proxy },
  preview: { proxy },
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
        navigateFallbackDenylist: [/^\/proxy\//],
        // Kartverket tiles: served from the cache once seen or saved for offline use.
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/cache\.kartverket\.no\//,
            handler: "CacheFirst",
            options: {
              cacheName: "map-tiles",
              expiration: { maxEntries: 10000, maxAgeSeconds: 60 * 60 * 24 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
});
