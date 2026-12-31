# Market Radar

Český prototyp market-intelligence aplikace pro produktový tým Tipsportu. Dashboard kombinuje React/TypeScript, Vite, Tailwind, Lucide, Recharts a Supabase. Sběr běží odděleně v GitHub Actions; v prohlížeči nikdy není service-role klíč.

> **Důležité:** lokální dashboard startuje v bezpečném demonstračním režimu. Ukázkové karty a grafy nejsou zprávy o skutečných produktových změnách. Migrace zakládá katalog společností a kandidátní zdroje, ale všechny zdroje jsou vypnuté a nepovolené, dokud provozovatel neověří jejich dostupnost, podmínky a pravidla `robots.txt`. Systém nevydává nedostupný zdroj za důkaz nečinnosti společnosti.

## 1. Spuštění lokálně

Požadavky: Node.js 22 LTS, npm 10+.

```powershell
npm ci
Copy-Item .env.example .env
npm run dev
```

Otevřete URL, kterou vypíše Vite (obvykle `http://localhost:5173`). Bez Supabase aplikace poběží v demonstračním režimu. Produkční kontrola a testy:

```powershell
npm test
npm run build
npm run preview
```

Po změně kódu použijte `npm run dev`; produkční soubory vzniknou v `dist/`.

## 2. Supabase přes webové rozhraní (bez příkazového řádku)

### Bezpečné rozhodnutí předem

Migrace je určena pro nový, prázdný Supabase projekt. Vytváří tabulky a počáteční katalog; nemaže databázi ani její tabulky a nemaže existující záznamy. Přesto ji nespouštějte naslepo nad databází, která už obsahuje aplikaci nebo tabulky se stejnými názvy: `CREATE TABLE IF NOT EXISTS` existující strukturu nepřevede na požadované schéma a následné příkazy pak mohou selhat. Pokud potřebujete ponechat stávající databázi, nejprve vytvořte nový Supabase projekt pro Market Radar, nebo si nechte stávající schéma zkontrolovat a připravte samostatnou kompatibilní migraci. **Nepoužívejte SQL příkazy `DROP DATABASE`, `DROP SCHEMA`, `DROP TABLE` ani starý reset skript.**

### Založení projektu a spuštění SQL migrace

1. Otevřete [supabase.com/dashboard](https://supabase.com/dashboard), přihlaste se a zvolte **New project**. Vyberte organizaci, zadejte název projektu, nastavte silné databázové heslo a region. Uložte heslo do správce hesel; aplikace ho nepotřebuje.
2. Po vytvoření projektu otevřete **SQL Editor** v levém menu a zvolte **New query**.
3. V tomto repozitáři otevřete soubor `supabase/migrations/202612280001_initial_schema.sql`, zkopírujte jeho celý obsah a vložte jej do nového dotazu v SQL Editoru.
4. Ověřte v záhlaví SQL Editoru, že je vybraný právě nový projekt určený pro Market Radar. Spusťte dotaz tlačítkem **Run** (nebo `Ctrl+Enter`) **jednou** a počkejte na úspěšné dokončení. Při chybě nepouštějte dotaz opakovaně naslepo; přečtěte chybovou zprávu a nejprve ověřte stav schématu v **Table Editor**.
5. V **Table Editor** ověřte, že vznikly mimo jiné tabulky `companies`, `sources`, `innovations`, `innovation_candidates`, `monitoring_runs` a `weekly_reports`. Počáteční katalog společností a zdrojů je přidán migrací; zdroje zůstávají ve výchozím stavu nepovolené a neaktivní.
6. Nespouštějte znovu celý SQL skript jako způsob opravy. Je určen pro jednorázové založení schématu; další změny patří do nové migrace. Migrace je v tomto návodu spouštěna výhradně přes webový SQL Editor, není potřeba instalovat Supabase CLI.

SQL je v `supabase/migrations/202612280001_initial_schema.sql`. Vytváří katalog firem (sázkové kanceláře, skupiny, startupy, dodavatele, sportovní platformy a příklady mimo obor), oborová média, startupové adresáře, konference, tabulky kandidátů/inovací/reportů a Row Level Security.

### Aktualizace existující databáze (PR s účty a kontrolou kandidátů)

**Databázi nemažte ani neresetujte.** Pokud jste už spustili původní schéma, nepouštějte ho znovu. Po ověření změn v PR a před nasazením aplikace se zavádějí pouze dosud nespouštěné migrace v pořadí:

1. `202612290001_candidate_review_workflow.sql`
2. `202612300001_roles_profiles_favorites.sql`
3. `202612300002_local_ai_publication.sql` (pilot lokální AI)
4. `202612310001_auto_publication_czech.sql` (automatická česká publikace)
5. `202612310002_innovation_quality.sql` (automatický produktový filtr, reanalýza starších karet)

V Supabase otevřete správný projekt → **SQL Editor → New query**. Pro každou migraci zkopírujte celý soubor z `supabase/migrations/`, spusťte tlačítkem **Run** jednou a zkontrolujte výsledek. Každý skript je transakční; při chybě zastavte postup. Pokud už byla některá starší podoba těchto migrací spuštěna, **nepřepisujte ji ani nespouštějte tyto skripty naslepo**: vyžádejte si přírůstkovou migraci podle aktuálního stavu. Doporučujeme nejprve ověřit migrace na oddělené testovací databázi, připravit zálohu a omezit změny na údržbové okno (dosavadní veřejná aplikace po zpřísnění RLS ztratí přístup k datům).

### Nastavení Supabase Authentication

Až po úspěšných migracích a bezpečnostní kontrole:
1. Otevřete **Authentication → Sign In / Providers**. Povolte nové registrace a poskytovatele **Email**.
2. Vypněte **Confirm email**, anonymní přihlášení ponechte vypnuté. Nepoužívá se SMTP ani Microsoft SSO. Nastavte minimální délku hesla alespoň 8 znaků.
3. Veřejný klíč patří pouze do `VITE_SUPABASE_ANON_KEY`, serverový klíč výhradně do GitHub Secrets. Hesla uživatelů se nikde nevypisují.
4. Site URL a Redirect URLs nastavte na skutečnou adresu aplikace.

Samotná doména e-mailu **nedokazuje vlastnictví firemního účtu**. Registrace z přesné domény `@tipsport.cz` vytvoří pouze čekající profil bez přístupu k neveřejným datům. Změny e-mailu jsou serverově zakázány. O existenci a identitě každého žadatele rozhoduje správce nezávislým kontaktem.

### První administrátorský účet

Po zavedení migrací vytvořte a nezávisle ověřte svůj vlastní účet: můžete jej založit v Supabase **Authentication → Users → Add user** s vlastním silným unikátním heslem, nebo při řízeném nasazení přes registrační formulář. Nepoužívejte firemní heslo. V Authentication zkopírujte **User UID** svého účtu a ověřte, že jde skutečně o účet, jehož heslo znáte vy (nikoli účet vytvořený jiným žadatelem se stejnou adresou).

V SQL Editoru nahraďte příklad UID vlastním skutečným UID:

```sql
select u.id,u.email,p.role,p.account_status
from auth.users u
join public.market_radar_profiles p on p.user_id=u.id
where u.id='00000000-0000-0000-0000-000000000000';
```

Pouze pro svůj nezávisle ověřený účet jednorázově spusťte:

```sql
update public.market_radar_profiles
set role='admin', account_status='active',
    identity_verified_at=now(), updated_at=now()
where user_id='00000000-0000-0000-0000-000000000000'
  and email ~* '^[^@[:space:]]+@tipsport[.]cz$'
returning user_id,email,role,account_status;
```

Oprávnění vycházejí z aktuálního profilu, **nikoli z JWT metadata**. Pokud příkaz nevrátí právě jeden správný účet, pokračování zastavte.

### Ruční schvalování uživatelů

1. Uživatel se registruje a přihlásí; uvidí obrazovku „Čeká na schválení“.
2. Vytvoří vlastní jednorázový kód (platnost 15 minut, pouze hash v databázi).
3. Správce kontaktuje známý firemní Teams účet nebo osobně ověří konkrétního člověka. Uživatel mu tímto nezávislým kanálem předá kód. Nepoužívejte kontakt z neověřené registrace.
4. Správce v sekci **Správa uživatelů** vloží kód a potvrdí nezávislé ověření. Databáze kontroluje obě podmínky atomicky; kód je jednorázový, maximálně pět pokusů.
5. Uživatel získá běžnou roli a přístup ke svým oblíbeným inovacím. Správce může následně přidělit roli analytika nebo admina, účet zamítnout nebo zablokovat. Poslední aktivní administrátor je chráněn před odebráním přístupu přes aplikaci.

Bez SMTP není implementované samoobslužné obnovení zapomenutého hesla. Uživatel kontaktuje správce, který ověří identitu nezávislým kanálem a domluví bezpečný administrační postup. Správce nikdy nevyžaduje současné heslo. Neodstraňujte účet bez kontroly navázaných dat a oblíbených položek.

### Kontrola a publikace kandidátů

Sběr vytváří interní frontu kandidátů. Po analýze lokálním modelem se automaticky publikují pouze doložené produktové změny nebo konkrétní existující funkce s přenositelným principem, z povolených zdrojů a s konkrétním odkazem. Sportovní výsledky, obecné PR a nedoložené funkce se automaticky vyřadí bez schvalovací obrazovky. Skóre, klasifikace a případná nejistota slouží k orientaci; nízké či chybějící skóre nebrání zveřejnění. TOP 10 a doporučení ponechávají bezpečnostní filtr zodpovědného hraní. Pouze serverový service_role smí volat automatickou publikační funkci. Původní schvalování **uživatelských účtů** zůstává beze změny. Integrační SQL testy v `supabase/tests/` jsou určené výhradně pro izolovaný testovací PostgreSQL, nikoli produkční Supabase.

### Připojení aplikace a uložení klíčů

1. V Supabase Dashboard otevřete **Project Settings → API** (v některých verzích rozhraní **Project Settings → API Keys**). Zkopírujte **Project URL** a veřejný **anon/publishable key**. Veřejný klíč je určený pro klientskou aplikaci; přístup k datům omezuje RLS.
2. V lokální kopii projektu vytvořte `.env` z `.env.example` a vyplňte `VITE_SUPABASE_URL` a `VITE_SUPABASE_ANON_KEY`. Soubor `.env` neposílejte do Gitu.
3. Ve stejném nastavení Supabase zobrazte serverový klíč **service_role/secret** pouze pro uložení jako tajemství. Nikdy jej nevkládejte do `.env` proměnných začínajících `VITE_`, do frontendového kódu ani do veřejného repozitáře.
4. V GitHub repozitáři otevřete **Settings → Secrets and variables → Actions**. Přes **New repository secret** přidejte `SUPABASE_URL` a `SUPABASE_SERVICE_ROLE_KEY`. Přes **Variables → New repository variable** přidejte `VITE_SUPABASE_URL` a `VITE_SUPABASE_ANON_KEY`. Žádné další klíče pro AI ani vyhledávání nejsou potřeba.
5. V GitHub repozitáři otevřete **Settings → Pages → Build and deployment** a jako zdroj zvolte **GitHub Actions**. Workflow `Deploy Application` sestaví a publikuje web při pushi do `main` nebo po ručním spuštění.

Po nasazení lze v administraci zdrojů nastavit ověřeným záznamům `permitted=true` a `is_active=true`. Před aktivací konkrétního webu zkontrolujte jeho podmínky, veřejný způsob přístupu a `robots.txt`. Počáteční seznam obsahuje URL poskytnuté či odvozené pro katalog; aplikace netvrdí, že byly všechny ověřeny nebo že podporují RSS. Konfigurace přes SQL Editor nijak nevyžaduje ani neprovádí odstranění existující databáze.

## 4. GitHub Secrets a variables

V **Settings → Secrets and variables → Actions** vytvořte:

**Secrets**

| Název | Použití |
|---|---|
| `SUPABASE_URL` | URL Supabase pro serverové workflow |
| `SUPABASE_SERVICE_ROLE_KEY` | Serverové workflow; nikdy nepatří do Vite proměnných |

**Variables**

| Název | Použití |
|---|---|
| `VITE_SUPABASE_URL` | Veřejné URL Supabase pro dashboard |
| `VITE_SUPABASE_ANON_KEY` | Veřejný anon/publishable klíč (RLS je povinné) |
| `MARKET_RADAR_LOCAL_AI_ENABLED` | `true` až po úspěšném testu; jinak pouze ručně spuštěný model |
| `MARKET_RADAR_AI_BATCH` | Počet položek (výchozí 5, maximálně 20) |
| `MONITOR_USER_AGENT` | Identifikovatelný User-Agent s kontaktním/organizačním odkazem |

Lokální Qwen3 4B běží přímo v GitHub Actions pomocí llama.cpp, bez externí inference API. Model (cca 2,5 GB) se stahuje jako veřejný soubor a ověřuje SHA-256; build i model jsou v cache. GitHub Actions spotřebovává výpočetní minuty. Klíče nikdy nezapisujte do repozitáře ani do `VITE_*` proměnných.

## 5. GitHub Actions

Workflowy jsou v `.github/workflows/` a všechny podporují ruční spuštění přes `workflow_dispatch`:

- **Daily Source Collection** — každý den; kontroluje povolené zdroje denní frekvence.
- **Weekly Innovation Candidate Collection** — pondělí; týdenní/měsíční RSS zdroje bez vyhledávacího API.
- **AI Innovation Analysis** — navazuje na dokončený sběr z větve main, pouze když je MARKET_RADAR_LOCAL_AI_ENABLED=true; první test se spouští ručně.
- **Weekly Report Generation** — pondělí v 7:00 `Europe/Prague`; dva UTC triggery pokrývají letní/zimní čas, běží pouze lokálně odpovídající trigger. Report je idempotentní podle týdenního období.
- **Source Health Check** — úterý; kontrola dostupnosti aktivních, povolených zdrojů.
- **Deploy Application** — sestavení a publikace na GitHub Pages při pushi do `main` nebo ručně.

Sběr načítá jen zdroje označené `is_active=true` **a** `permitted=true`, respektuje `robots.txt`, omezuje počet opakování a velikost odpovědi a pro HTML stránky hledá pouze RSS/Atom autodiscovery. Bez nalezeného feedu nescrapuje celý web. CAPTCHA, přihlášení ani geografické blokace neobchází. Ukládá maximálně 1400 znaků z RSS popisu, pouze u předem povolených zdrojů. V pilotu neobchází chybějící feed; stránky bez feedu zůstanou bez sběru. Povolujte pouze zdroje, jejichž podmínky umožňují i toto použití.

## 6. Automatická česká publikace (bez schvalování inovací)

Na již nasazeném Market Radaru po PR #4 vytvořte větev např. `market-radar-quality-v2`, nahrajte změněné soubory včetně lokálních ilustrací, otevřete pull request a vyčkejte na zelený **Market Radar validation** (aplikace i database). Před migrací vypněte `MARKET_RADAR_LOCAL_AI_ENABLED` (pokud je true) a počkejte na dokončení aktivních AI běhů. V Supabase SQL Editoru spusťte **pouze** novou migraci `202612310002_innovation_quality.sql`. Po úspěchu sloučte PR do main a počkejte na Deploy Application. Migrace nemění přihlašování, profily ani oblíbené položky.

1. Po zeleném Deploy Application spusťte **Actions → AI Innovation Analysis → Run workflow → main → smoke**. Bez přístupu k databázi ověří české shrnutí syntetické novinky.
2. Spusťte **publish**, batch 5. Zpracuje přednostně staré automatické karty podle nové metodiky a poté čekající kandidáty. Produktové karty se aktualizují se stejným ID (oblíbené i ruční skrytí zůstávají); sportovní zprávy a nedoložené funkce se automaticky vyřadí. Původní záznamy se nemažou, ale jejich skryté karty již nejsou vidět ani v oblíbených. Ruční publikace ani schválení účtů se nemění. Nepoužitelné české shrnutí se automaticky pokusí zpracovat znovu.
3. Ve workflow logu zkontrolujte `publishedOrProposed`, `filteredOrProposed`, `incompleteSummaries`, `failures`. V Market Radaru otevřete **Produktové inovace** a detail karty. Při chybě nepouštějte znovu migraci.
4. Po ověření nastavte **Settings → Secrets and variables → Actions → Variables**: `MARKET_RADAR_LOCAL_AI_ENABLED=true`. Následující denní/weekly sběr automaticky vyvolá AI. Výchozí dávka 5, lze zvýšit proměnnou `MARKET_RADAR_AI_BATCH` (1–20) podle skutečného trvání běhů. Větší fronta se zpracovává postupně.

Lokální model generuje český název, shrnutí, podrobnosti a zdůvodnění skóre. Při zjevně anglickém výstupu provádí druhý překladový průchod. Jazyková kontrola je heuristická; pokud nelze české shrnutí spolehlivě získat, záznam se zveřejní se zřetelnou českou informací o chybějícím shrnutí a zkusí se znovu nejdříve následující den. Chyby spuštění modelu ponechají kandidáta ve frontě. Nejde o lidské ověření, není garantována faktická přesnost. Původní odkaz a název zdroje zůstávají zachovány. Skóre se nevymýšlí. Seznam inovací obsahuje i nízká či nevyhodnocená skóre; TOP 10 řadí podle skóre v týdnu objevení. Nepovolené zdroje a přesné duplikáty se stále nezpracovávají.

Obrázky: sběr z RSS/Atom rozpozná media/enclosure i obrázky v HTML obsahu feedu; při výslovné licenci CC BY nebo CC0 přímo u obrázku a uvedeném autorovi registruje oprávnění automaticky. Další konkrétní autorizované obrázky lze evidovat v `market_radar_image_permissions`. Například přesný oficiální screenshot ročního přehledu Lichess je z [článku](https://lichess.org/@/Lichess/blog/your-2026-lichess-recap/ZL05aZfs); použití vychází z jejich [obecného povolení reprodukce rozhraní](https://lichess.org/contact#help-authorize) a [podmínek](https://lichess.org/terms-of-service), nejde o obecnou licenci marketingových fotek či jiného obsahu. Obrázek se načítá z původního zdroje, s atribucí; při nedostupnosti se zobrazí jedna z devíti lokálně přibalených tematických AI ilustrací s viditelným označením, že nejde o skutečný produkt, nalezené obrázky bez doložené licence lze pouze otevřít odkazem. Přístup k celým článkům a stahování obrázků mimo povolený feed se automaticky nerozšiřuje. Správce může publikovanou inovaci dodatečně skrýt bez smazání uložených dat a oblíbených.

Infrastruktura: [llama.cpp b8480](https://github.com/ggml-org/llama.cpp/releases/tag/b8480), [Qwen3-4B-Instruct-2507 GGUF (Unsloth)](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF), Apache-2.0. Jde o stažení souborů, ne vzdálenou AI analýzu.

## 7. Nasazení

### GitHub Pages

1. V **Settings → Pages → Build and deployment** zvolte **GitHub Actions**.
2. Přidejte Secrets/Variables výše.
3. Sloučte změnu do `main` nebo spusťte **Deploy Application** ručně.
4. Workflow sestaví SPA s cestou `/Dashboard/` a nasadí `dist/`. Název cesty upravte v `vite.config.ts`, pokud se změní název repozitáře.

### Vercel nebo Cloudflare Pages

- Framework: **Vite**; build příkaz `npm run build`; output adresář `dist`.
- Nastavte pouze klientské `VITE_SUPABASE_URL` a `VITE_SUPABASE_ANON_KEY` pro build.
- Pro deployment mimo GitHub Pages nepoužívejte `GITHUB_PAGES=true`.
- Sběr a tvorbu reportů ponechte v GitHub Actions, pokud alternativní host nemá bezpečné plánované serverové úlohy. Serverové secrets nikdy nekopírujte do build proměnných.

## 8. Změna názvu aplikace

Upravte `src/config/brand.ts` (`name`, `shortName`, `logo`, `accent`, `organization`). Titulek stránky v `index.html` můžete upravit současně. Brand v klientských komponentách se čte z centrální konfigurace; změna názvu nevyžaduje úpravu každé obrazovky. Databázový záznam `settings.brand` slouží jako počáteční nastavení.

## 9. Společnosti a zdroje

Nové společnosti přidejte do `public.companies` s typem, oficiálním webem a známými trhy. Nové zdroje přidejte do `public.sources` s `frequency`, typem a způsobem sběru. Před povolením ověřte každou URL samostatně. U nadnárodních značek zakládejte samostatné zdroje pro lokální weby/trhy, pokud jejich dostupnost a podmínky dovolují automatický přístup. Nikdy nezaměňujte HTTP chybu se závěrem, že společnost nic nevydala.

Výchozí skóre 0–100 vychází z vah relevance 30 %, originality 25 %, přínosu pro uživatele 20 %, využitelnosti 15 % a technické realizovatelnosti 10 %. Dopad zodpovědného hraní je samostatná podmínka vhodnosti. Číselné váhy jsou v `settings.score_weights`; lokální AI přepočítává vážené skóre i na databázové straně. Pevný práh 60 bodů byl odstraněn; skóre nyní slouží k řazení, nikoli ke schválení.

## Bezpečnost a oprávnění

- Tabulky interních poznámek jsou chráněny RLS a vyžadují claim `app_metadata.role` s hodnotou `analyst` nebo `admin`; claim nastavujte pouze důvěryhodnou serverovou administrací Supabase.
- `favorites` a `projects` jsou omezené na vlastníka přihlášeného uživatele.
- Sběr a reporty používají service-role klíč pouze v GitHub Actions.
- Veřejné demo karty i grafy jsou výslovně označeny jako ilustrační a nesmějí být považovány za produktové zprávy.
- Feed scraper respektuje `robots.txt`, používá retry s limitem, timeout 15 s, limit 1 MB pro zdrojový obsah a neprochází celý web, pokud nenajde RSS/Atom feed.

## Aktuální rozsah a externí nastavení

Funkční základ zahrnuje responzivní český dashboard, světlo/tmu, základní navigaci, filtrování demonstračních položek, oblíbené položky v aktuálním běhu, detail položky, schéma a počáteční katalog, RSS/Atom sběr, základní klasifikaci, volitelnou vrstvu AI, kontrolu dostupnosti a týdenní report. Vnější systémy se aktivují až po nasazení Supabase, secrets, ověření zdrojů a spuštění workflow.

Přihlášení, profily, schvalování uživatelů, oblíbené položky, automatická publikace inovací a RLS vyžadují spuštění migračních souborů `202612290001_candidate_review_workflow.sql` a `202612300001_roles_profiles_favorites.sql` a ruční nastavení prvního administrátora. Registrace je omezená na doménu `@tipsport.cz`, SMTP a Microsoft SSO se nepoužívají. Živý Supabase nebyl měněn. Správa interních poznámek, kompletní administrace obrázků, automatické sémantické slučování, automatické ověření všech URL, hotový Vercel/Cloudflare workflow a test proti reálným účtům budou dokončeny pouze po konfiguraci a ověření nasazeného prostředí. Loga a produktové obrázky se zobrazí pouze po ověřeném oprávnění.

### Metodika kvality v2

1. První samostatný krok lokálního Qwen modelu rozhoduje o produktovém signálu (nová funkce / přenositelná existující funkce / zpráva / nedostatek podkladů). Kladné rozhodnutí vyžaduje doslovný úryvek ze zdroje, který model vybírá podle ID z nabídky. Program přebírá skutečný text úryvku a databáze dál ověřuje jeho shodu. Neplatný výběr se opakuje, nikoli nevratně vyřadí. Jednoznačné titulky sportovních výsledků se vyřazují i bez běhu modelu.
2. Druhý krok připraví českou analýzu pouze pozitivních nálezů. Následuje krátká jazyková redakce titulku a shrnutí. Název pojmenovává funkci místo doslovného překladu; zachovává jména a ověřuje čísla. Jazyková a obsahová pravidla jsou pomocné filtry, nikoliv záruka bezchybné češtiny ani správnosti klasifikace. Chybný český výstup čeká na automatické opakování, nikoli na lidské schválení.
3. Devět původních AI ilustrací je součástí frontend buildu. Výběr odpovídá produktové kategorii, nikoli přesnému vzhledu konkrétního produktu. Nevyžaduje žádný klíč ani generování při každém běhu. Skutečný obrázek má přednost pouze s doloženým oprávněním; nefunkční URL automaticky přepne na ilustraci.
4. Základní metadata jsou v responzivní mřížce dlaždic. Chybějící údaje zůstávají neuvedené. Podrobná kritéria relevance a váhy zůstávají stávající; rozšířená metodika Tipsportu přijde později.

### Oprava výběru důkazů v2.1 (po PR #5)

Nahrajte změněné soubory do nové větve z aktuální main, otevřete PR, počkejte na obě zelené kontroly a sloučte. Neprovádí se žádná nová migrace schématu. Po nasazení a mimo probíhající AI běhy spusťte jednou `supabase/manual/restore_lichess_recap.sql` v Supabase SQL Editoru. Skript obnovuje pouze výslovně požadovaný oficiální roční přehled Lichess vyřazený pro nedoloženou evidenci. Původní automatickou kartu (pokud existuje) znovu zviditelní se stejným ID a připraví na aktualizaci. Spusťte AI Innovation Analysis na main v režimu publish, batch 5. Pokud se kandidát neobnovil, ověřte jeho stav a uložený text; neresetujte všechny vyřazené kandidáty.

AI nově vybírá identifikátor skutečného úryvku; chyba formátu se opakuje, zatímco zpravodajství zůstává vyřazené. Pro dříve ověřený konkrétní článek Your 2026 Lichess Recap existuje úzká výjimka s uvedením zdroje, která stále vyžaduje skutečný uložený úryvek. Ostatní roční přehledy se standardně posuzují automaticky.
