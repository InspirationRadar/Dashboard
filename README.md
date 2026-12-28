# Globální radar inovací v sázení

Český dashboard pro veřejné RSS kandidáty v oblastech sázek, soutěží, komunity a bonusů. Záznamy jsou pouze neověřené podněty z článků, nikoli potvrzené inovace nebo úplný přehled světového trhu.

## Veřejná aplikace a vývoj

Dashboard je dostupný na <https://inspirationradar.github.io/Dashboard/>. Změny ve větvi `main` nasazuje workflow `.github/workflows/deploy-pages.yml`.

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

Bez nastavených veřejných proměnných aplikace nadále funguje s jasně označenými smyšlenými ukázkovými záznamy. Produkční frontend používá pouze Supabase URL a veřejný anon klíč; tajný service-role klíč se nesmí dostat do aplikace v prohlížeči.

## Automatické a ruční zdroje

Týdenní workflow `.github/workflows/ingest-sources.yml` je naplánované na pondělí v 06:00 UTC a lze ho spustit ručně v GitHub Actions. Automatický import používá pouze tyto schválené RSS kanály:

- Betsson Group — <https://betssongroup.com/feed/>
- iGaming Business — <https://igamingbusiness.com/feed/>
- SBC News — <https://sbcnews.co.uk/feed/>

Genius Sports (<https://www.geniussports.com/newsroom/>) a Entain (<https://www.entaingroup.com/news-insights/latest-news/>) jsou pouze ruční watchlist; automaticky se nestahují. Sada zdrojů má regionální i tematické mezery a nepředstavuje úplné globální pokrytí.

RSS položky se ukládají jako **neověření kandidáti**. Oblast a region se přiřadí jen při nalezení podložených výrazů ve zdrojových metadatech/textu; jinak zůstane hodnota „Nezařazeno“ nebo „Region neurčen“. Filtry pro oblast a region zahrnují i tyto nezařazené záznamy.
Dashboard načítá nejvýše 500 nejnovějších kandidátů na jednu návštěvu.

## Aktivace Supabase

Veřejné prohlížení zůstává dostupné i bez Supabase. Týdenní sběr a synchronizace stavu přečtení mezi zařízeními se aktivují až po dokončení všech následujících kroků:

1. Vytvořte Supabase projekt a spusťte v jeho SQL editoru celý soubor [`supabase/schema.sql`](supabase/schema.sql). Ten založí tabulky, veřejné čtení RSS kandidátů a pravidla RLS pro osobní stav přečtení.
2. V Supabase Auth zapněte registraci a přihlášení e-mailem a heslem. Pro produkční doručování potvrzovacích e-mailů nakonfigurujte vlastní SMTP službu.
3. V Auth URL konfiguraci přidejte do povolených přesměrování `https://inspirationradar.github.io/Dashboard/` a pro místní vývoj `http://localhost:5173/`.
4. V nastavení GitHub repozitáře **Settings → Secrets and variables → Actions** vytvořte:
   - proměnnou `VITE_SUPABASE_URL` s URL projektu,
   - proměnnou `VITE_SUPABASE_ANON_KEY` s veřejným anon klíčem,
   - tajný klíč `SUPABASE_SERVICE_ROLE_KEY` se service-role klíčem projektu.
5. Znovu spusťte workflow **Deploy dashboard to GitHub Pages**, aby se veřejná URL a anon klíč dostaly do sestavení aplikace. Poté ručně spusťte **Weekly innovation candidate collection** a ověřte jeho výsledek.

Ingestační workflow při chybějícím Supabase URL nebo service-role secretu sběr přeskočí s oznámením; nepovažuje se za aktivní. Service-role klíč patří pouze do GitHub Actions secrets a nikdy do proměnných `VITE_*`, zdrojového kódu ani commitu. Pro místní frontendový vývoj lze nastavit `VITE_SUPABASE_URL` a `VITE_SUPABASE_ANON_KEY` v necommitovaném `.env.local`.

Přihlášení není potřeba pro veřejné prohlížení. Účet e-mail/heslo je nutný pouze pro ukládání a synchronizaci vlastního stavu „přečteno / nezpracováno“; zařízení načte sdílený stav při přihlášení nebo obnovení stránky.