import { createRouter, createWebHistory, type RouteRecordRaw } from "vue-router";
import HomeView from "@/views/HomeView.vue";

const routes: RouteRecordRaw[] = [
  { path: "/", name: "home", component: HomeView, meta: { title: "Hjem" } },
  { path: "/weather", name: "weather", component: () => import("@/views/WeatherView.vue"), meta: { title: "Vær" } },
  { path: "/sea", name: "sea", component: () => import("@/views/SeaView.vue"), meta: { title: "Hav" } },
  { path: "/mountain", name: "mountain", component: () => import("@/views/MountainView.vue"), meta: { title: "Fjell" } },
  { path: "/travel", name: "travel", component: () => import("@/views/TravelView.vue"), meta: { title: "Reise" } },
  { path: "/map", name: "map", component: () => import("@/views/MapView.vue"), meta: { title: "Kart", fullscreen: true } },
  { path: "/:pathMatch(.*)*", redirect: "/" },
];

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior: () => ({ top: 0 }),
});

router.afterEach((to) => {
  const title = to.meta.title as string | undefined;
  document.title = title && to.name !== "home" ? `${title} · FriLiv` : "FriLiv";
});

export default router;
