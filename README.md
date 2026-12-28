# Globální radar inovací v sázení

První verze dashboardu pro porovnávání nových nápadů v oblasti sázek, soutěží, komunity a bonusů po celém světě.

## Veřejný dashboard

Dashboard je dostupný na adrese <https://inspirationradar.github.io/Dashboard/>. Každé odeslání změn do větve `main` spustí sestavení a nasazení aplikace pomocí `.github/workflows/deploy-pages.yml`.

## Spuštění na vlastním počítači

Je potřeba Node.js 18 nebo novější. V kořenové složce projektu spusťte:

```sh
npm install
npm run dev
```

Produkční verzi vytvoříte příkazem `npm run build`.

## Stav dat

Aplikace používá pouze smyšlené ilustrační záznamy. Není připojena k živým zdrojům a ukázková skóre ani profily provozovatelů nejsou ověřenými zjištěními. Záznamy jsou v `src/data.js` a později je lze nahradit schválenou datovou integrací.