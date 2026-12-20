# FriLiv

Friluftsapp med vær, tidevann, skredvarsel, webkamera, kollektivavganger og kart, alt basert på posisjonen din.

Bygget med Vue 3, Vite og TypeScript. Installerbar som PWA.

## Kom i gang

```bash
npm install
npm run dev       # utviklingsserver
npm run build     # typesjekk + produksjonsbygg til dist/
npm run preview   # forhåndsvis produksjonsbygget
```

## Datakilder

| Side  | Kilde |
|-------|-------|
| Vær   | [MET Norway Locationforecast](https://api.met.no/weatherapi/locationforecast/2.0/documentation) |
| Hav   | [Kartverket tidevann-API](https://vannstand.kartverket.no/tideapi_no.html) |
| Fjell | [NVE / Varsom snøskredvarsel](https://api.nve.no/doc/snoskredvarsel/) og webkamera fra Strandafjellet |
| Reise | [Entur Journey Planner](https://developer.entur.org/) |
| Kart  | Kartverket (topo), Geonorge (turruter), NVE (bratthet), BarentsWatch (bølgevarsel) |

Hvis nettleseren ikke gir tilgang til posisjon, brukes Ålesund som standard.
