/// <reference types="vite/client" />
declare module "*.vue" {
  import type { DefineComponent } from "vue";
  const component: DefineComponent<object, object, unknown>;
  export default component;
}

declare module "leaflet-velocity";

interface ImportMetaEnv {
  /** Free key from https://api.windy.com/keys (Webcams API). Optional. */
  readonly VITE_WINDY_WEBCAMS_KEY?: string;
}
