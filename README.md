# Orbit — přehled novinek

Český news-first přehled veřejných zpráv o komunitě, soutěžích a bonusech pro klienty. Hlavní stránka slučuje novinky z automaticky sledovaných RSS kanálů; detail firmy/startupu ukazuje pouze položky, které RSS výslovně přiřadí této organizaci. Detail článku obsahuje dostupné shrnutí, zdroj, datum, kategorii, region a obrázky uvedené v RSS. Samostatný adresář rozděluje subjekty z oddílů 1–6 dodaného seznamu a discovery zdroje z oddílů 7–10.

Záznamy jsou neověřené podněty ze zdrojů, nikoli potvrzené inovace nebo úplný přehled trhu. Hlavní přehled ukazuje pouze položky s vysokou nebo střední produktovou relevancí; výchozí filtrování vychází z doložených výrazů v titulku a shrnutí RSS. Ostatní položky jsou v záložce „Ostatní / nevybrané“, kde se oddělují vyřazené zprávy a záznamy čekající na ruční posouzení. Aplikace nepoužívá smyšlené firemní profily ani obrázky. Pokud RSS identitu subjektu neposkytne, zobrazí „Identita neuvedena“.

## Veřejná aplikace a vývoj

Dashboard je dostupný na <https://inspirationradar.github.io/Dashboard/>. Změny ve větvi `main` nasazuje workflow `.github/workflows/deploy-pages.yml` až po úspěšných testech a sestavení.

Je potřeba Node.js 20 nebo novější. Pro spuštění lokálně:

```sh
npm install
npm run dev
```

Ověření testů a sestavení:

```sh
npm test
npm run build
```

Aplikace načítá nejvýše 500 nejnovějších RSS záznamů na návštěvu. Bez Supabase konfigurace zobrazí stav, že data nejsou připojena; nevkládá ukázkové články. Prohlížení zůstává veřejné, přihlášení e-mailem a heslem je potřeba jen pro osobní stav přečtení synchronizovaný mezi zařízeními po přihlášení nebo obnovení stránky.

## Adresář

Adresář sdružuje firmy, startupy, platformy, dodavatele a zdroje. Opakované názvy jako Smartico, LOW6, Duolingo, Strava, Reddit a YouTube mají jeden záznam s více rolemi, skupinami a zachovanými čísly oddílů. Každý záznam obsahuje typ subjektu/zdroje, segment, region a dostupné zájmové štítky. Region se uvádí jen tam, kde jej dodaný seznam výslovně určil, jinak je „Region neurčen“.

Oddíly 7–10 jsou evidované jako média, startupové databáze, konference/akcelerátory a UX/produktové zdroje, nikoli jako firmy. Neověřené adresy se nedoplňují odhadem. Zařazení do adresáře samo o sobě neznamená automatický monitoring ani potvrzení produktových funkcí; novinky se přiřadí jen při explicitní identifikaci v již schváleném RSS. Přehled se nezaměřuje na mechaniky podporující nadměrné hraní nebo utrácení.

## Schválené zdroje a jejich limity

Týdenní workflow `.github/workflows/ingest-sources.yml` je naplánované na pondělí v 06:00 UTC a lze ho spustit ručně v GitHub Actions. Automatický import používá pouze:

- iGaming Business — <https://igamingbusiness.com/feed/>
- SBC News — <https://sbcnews.co.uk/feed/>

Betsson Group (<https://betssongroup.com/feed/>), Genius Sports (<https://www.geniussports.com/newsroom/>) a Entain (<https://www.entaingroup.com/news-insights/latest-news/>) zůstávají ruční watchlist; automaticky se nestahují. Ostatní zdroje z dodaného seznamu se automaticky nestahují, dokud není ověřen jejich přesný feed a samostatně schváleno připojení. Tento omezený soubor zdrojů nepředstavuje úplné globální ani startupové pokrytí.

Název firmy nebo startupu se převezme jen z explicitních RSS polí pro organizaci, značku či startup. U oficiálního feedu Betsson Group se jako kontext zdroje používá Betsson Group; u mediálních zdrojů, které subjekt neuvedou ve strukturovaných RSS metadatech, se identita neodhaduje z autora ani pouhé zmínky v titulku. Kategorizace a skóre relevance jsou deterministické heuristiky nad titulkem a shrnutím RSS, nikoli potvrzení skutečné inovace. Vysoká relevance vyžaduje současně produktovou akci a konkrétní mechaniku; střední relevance vychází z konkrétní mechaniky bez jasného signálu změny. Obecné produktové zprávy jsou nezařazené k ručnímu posouzení; korporátní a regulatorní zprávy bez produktové změny jsou vyřazené. Detail novinky ukazuje skóre, vysvětlení a nalezené výrazy. Výsledky mohou vyžadovat ruční kontrolu.

Galerie zobrazuje pouze zabezpečené obrázkové adresy získané z RSS příloh, media tagů nebo vložených obrázků v obsahu feedu. Aplikace nenačítá stránky článků kvůli extrakci médií a nevytváří screenshoty. Pokud feed obrázek neposkytne, detail to výslovně uvede; RSS může být stručné, nemusí obsahovat plný text, obrázky ani identitu organizace.

## Aktivace Supabase

Veřejné prohlížení je oddělené od konfigurace Supabase. Týdenní import a ukládání přečtených položek se aktivují až po dokončení těchto kroků:

1. Vytvořte Supabase projekt a spusťte v jeho SQL editoru celý soubor [`supabase/schema.sql`](supabase/schema.sql), případně při aktualizaci existujícího projektu použijte idempotentní migraci [`supabase/migrations/20261228_add_product_relevance.sql`](supabase/migrations/20261228_add_product_relevance.sql). Migrace doplní relevance sloupce a index bez mazání novinek nebo uživatelských stavů přečtení.
2. V Supabase Auth zapněte registraci a přihlášení e-mailem a heslem. Pro produkční doručování potvrzovacích e-mailů nakonfigurujte vlastní SMTP službu.
3. V Auth URL konfiguraci přidejte do povolených přesměrování `https://inspirationradar.github.io/Dashboard/` a pro místní vývoj `http://localhost:5173/`.
4. V nastavení GitHub repozitáře **Settings → Secrets and variables → Actions** vytvořte:
   - proměnnou `VITE_SUPABASE_URL` s URL projektu,
   - proměnnou `VITE_SUPABASE_ANON_KEY` s veřejným anon klíčem,
   - tajný klíč `SUPABASE_SERVICE_ROLE_KEY` se service-role klíčem projektu.
5. Znovu spusťte workflow **Deploy dashboard to GitHub Pages**, potom spusťte **Weekly innovation candidate collection** a ověřte jeho výsledek.

Při chybějícím Supabase URL nebo service-role secretu workflow sběr přeskočí s oznámením. Service-role klíč patří pouze do GitHub Actions secrets, nikdy do proměnných `VITE_*`, frontendového kódu ani commitu. Pro místní frontendový vývoj lze nastavit veřejné hodnoty `VITE_SUPABASE_URL` a `VITE_SUPABASE_ANON_KEY` v necommitovaném `.env.local`.
