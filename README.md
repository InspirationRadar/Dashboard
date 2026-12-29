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

### Aktualizace existující Market Radar databáze

Pokud už byla původní Market Radar migrace spuštěna, **nepouštějte ji znovu**. V SQL Editoru vytvořte nový dotaz, zkopírujte celý obsah `supabase/migrations/202612290001_candidate_review_workflow.sql` a spusťte jej jednou. Tato přírůstková migrace přidá sloupce a zabezpečení pro kontrolu kandidátů, dovolí prázdné (nevyhodnocené) skóre, doplní údaje o oprávnění k obrázkům a přidá bezpečnou publikační funkci. Existující záznamy nemaže ani neresetuje; nahradí pouze původní veřejnou politiku čtení kandidátů přístupem pro oprávněné účty. Před spuštěním ověřte, že je vybraný správný projekt. Pokud projekt používá jiné nebo částečně upravené schéma, nejprve zkontrolujte rozdíly v Table Editoru a migraci neupravujte spuštěním destruktivních SQL příkazů.

### Rozšíření účtů, rolí, uživatelů a kandidátů

Po úspěšném nasazení předchozích migrací zkopírujte do Supabase SQL Editoru celý obsah `supabase/migrations/202612300001_roles_profiles_favorites.sql` a spusťte jej jednou. Migrace je přírůstková: vytváří profily, stav účtu, auditní tabulku, jednorázové ověřovací kódy a tabulku schválených obrázků; rozšiřuje stavy kandidátů o `deferred` a `duplicate`; nahrazuje veřejné RLS pravidla pravidly pro schválené účty; opravuje publikaci kandidátů tak, aby používala profil a stav schválení místo neověřeného aplikace claimu.

Migrace také vytváří serverový trigger `enforce_tipsport_registration`, který při zápisu uživatele odmítne e-mail mimo přesnou doménu `tipsport.cz`. Tento trigger není náhradou za nezávislé ověření identity — pouze omezuje doménu registrace. Neodstraňuje ani nevypíná existující uživatele.

### Nastavení Supabase Authentication

1. Otevřete **Authentication → Providers → Email**.
2. Vypněte **Confirm email**. Aplikace nepoužívá potvrzovací e-maily ani SMTP.
3. Zapněte registraci přes e-mail a heslo. Povinné potvrzování heslem je kontrolováno frontendem i v serverovém triggeru.
4. Ověřte, že publicací ani ukládáním klíčů nepoužíváte service-role klíč ve frontendových proměnných; klientský build může obsahovat pouze `VITE_SUPABASE_URL` a `VITE_SUPABASE_ANON_KEY`.
5. Ověřte Site URL a Redirect URLs pouze pro skutečné domény aplikace. Aplikace neodesílá registrační potvrzovací odkaz.
6. Nespouštějte `leaked password protection` ani jinou ochranu neověřeně; Supabase ji můžete volitelně zapnout jako dodatečné bezpečnostní nastavení.

### První administrátorský účet

Nový uživatel se registruje přes formulář a dostane stav `pending`. Administrátora zřídí důvěryhodný správce databáze takto:

1. Nechť administrátor projde běžnou registrací pouze z účet `@tipsport.cz`.
2. Otevřete **Authentication → Users**, najděte uživatele a zkopírujte jeho **User UID**.
3. V SQL Editoru nahraďte oba příklady UID níže skutečným UID a spusťte přesně tento ověřovací dotaz:

```sql
select u.id, u.email,
       p.role, p.account_status
from auth.users u
left join public.market_radar_profiles p on p.user_id=u.id
where u.id='00000000-0000-0000-0000-000000000000';
```

Po nezávislém ověření identity správce nastaví účet:

```sql
update public.market_radar_profiles
set role='admin', account_status='active', updated_at=now()
where user_id='00000000-0000-0000-0000-000000000000';

update auth.users
set raw_app_meta_data=coalesce(raw_app_meta_data,'{}'::jsonb)
  || jsonb_build_object('role','admin','account_status','active')
where id='00000000-0000-0000-0000-000000000000';
```

`app_metadata` zde slouží pouze jako synchronizovaný klientský claim; skutečné autorizační rozhodování používá profil a stav účtu v tabulce `market_radar_profiles`. Nový uživatel nikdy automaticky nezíská `admin`. Nezveřejňujte ani neměňte role podle domény e-mailu.

### Ruční ověření a reset hesla

Administrátor vytvoří jednorázový kód v sekci Správa uživatelů. Kód platí 15 minut, je uložen jako SHA-256 hash a po použití se označí jako spotřebovaný. Uživatel kód předá administrátorovi přes známý Teams účet nebo osobně; administrátor nezávisle ověřuje osobu a vlastnictví registrovaného účtu. Poté může účet schválit. Kód se nesmí používat jako jediný důkaz identity.

Zapomenuté heslo neobnovujte podle domény ani automatickým e-mailem. Administrátor může bezpečně vytvořit jednorázový obnovovací postup přes Supabase Admin UI nebo ověřenou resetovací operaci a nikdy nezobrazuje nebo nezískává uživatelské heslo. Uživateli pak přidělí nový jednorázový přístup a vyžádá změnu hesla v profilu aplikace.

### Přihlášení a role pro kontrolu kandidátů

1. V Supabase otevřete **Authentication → Users → Add user** a vytvořte uživatele s e-mailem a heslem. Veřejná registrace v aplikaci není nabízena; účty zakládá správce.
2. Otevřete **SQL Editor → New query** a přidělte roli jednomu konkrétnímu e-mailu (upravte adresu a spusťte jen pro ověřený účet):

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
  || jsonb_build_object('role', 'analyst')
where email = 'analyst@example.com'
returning id, email, raw_app_meta_data ->> 'role' as role;
```

Použijte `admin` místo `analyst` pouze pro účty, které mají mít administrátorskou pravomoc. Role musí být v `app_metadata` (zde `raw_app_meta_data`), nikoli v uživatelsky upravitelném `user_metadata`. Toto oprávnění může měnit pouze důvěryhodný správce v Supabase. Uživatel se pak přihlásí v levém menu **Nové kandidáty** e-mailem a heslem; po změně role se musí odhlásit a znovu přihlásit, aby se obnovil JWT claim. Ostatní přihlášení uživatelé kandidáty neuvidí ani neupraví.

Kandidát musí být ručně klasifikován jako ověřený typ (např. potvrzená novinka nebo existující funkce) a schválen před publikací. Funkce `publish_innovation_candidate` ověří roli i stav, provede zápis inovace a zdroje atomicky a je idempotentní podle `candidate_id`; automatická analýza nikdy sama kandidáta nepublikuje. Skóre se zobrazí jen po vyplnění všech pěti kritérií; váhy zůstávají 30/25/20/15/10. Obrázek se zobrazí pouze po výslovném potvrzení oprávnění a uvedení zdroje a licence/oprávnění. Odkazy z kandidátů jsou omezeny na HTTP(S).

### Připojení aplikace a uložení klíčů

1. V Supabase Dashboard otevřete **Project Settings → API** (v některých verzích rozhraní **Project Settings → API Keys**). Zkopírujte **Project URL** a veřejný **anon/publishable key**. Veřejný klíč je určený pro klientskou aplikaci; přístup k datům omezuje RLS.
2. V lokální kopii projektu vytvořte `.env` z `.env.example` a vyplňte `VITE_SUPABASE_URL` a `VITE_SUPABASE_ANON_KEY`. Soubor `.env` neposílejte do Gitu.
3. Ve stejném nastavení Supabase zobrazte serverový klíč **service_role/secret** pouze pro uložení jako tajemství. Nikdy jej nevkládejte do `.env` proměnných začínajících `VITE_`, do frontendového kódu ani do veřejného repozitáře.
4. V GitHub repozitáři otevřete **Settings → Secrets and variables → Actions**. Přes **New repository secret** přidejte `SUPABASE_URL` a `SUPABASE_SERVICE_ROLE_KEY`. Přes **Variables → New repository variable** přidejte `VITE_SUPABASE_URL` a `VITE_SUPABASE_ANON_KEY`. Volitelné klíče pro vyhledávání a AI nastavte pouze tehdy, pokud dané služby máte nakonfigurované.
5. V GitHub repozitáři otevřete **Settings → Pages → Build and deployment** a jako zdroj zvolte **GitHub Actions**. Workflow `Deploy Application` sestaví a publikuje web při pushi do `main` nebo po ručním spuštění.

Po nasazení lze v administraci zdrojů nastavit ověřeným záznamům `permitted=true` a `is_active=true`. Před aktivací konkrétního webu zkontrolujte jeho podmínky, veřejný způsob přístupu a `robots.txt`. Počáteční seznam obsahuje URL poskytnuté či odvozené pro katalog; aplikace netvrdí, že byly všechny ověřeny nebo že podporují RSS. Konfigurace přes SQL Editor nijak nevyžaduje ani neprovádí odstranění existující databáze.

## 4. GitHub Secrets a variables

V **Settings → Secrets and variables → Actions** vytvořte:

**Secrets**

| Název | Použití |
|---|---|
| `SUPABASE_URL` | URL Supabase pro serverové workflow |
| `SUPABASE_SERVICE_ROLE_KEY` | Serverové workflow; nikdy nepatří do Vite proměnných |
| `SEARCH_API_KEY` | Nepovinný klíč veřejného vyhledávacího API |
| `AI_API_KEY` | Nepovinný klíč API kompatibilního s OpenAI Chat Completions |

**Variables**

| Název | Použití |
|---|---|
| `VITE_SUPABASE_URL` | Veřejné URL Supabase pro dashboard |
| `VITE_SUPABASE_ANON_KEY` | Veřejný anon/publishable klíč (RLS je povinné) |
| `SEARCH_API_URL` | Volitelný endpoint vyhledávacího API podporující `q` a `count` a odpověď `webPages.value` nebo `results` |
| `SEARCH_API_KEY_HEADER` | Volitelná hlavička API klíče, výchozí `Ocp-Apim-Subscription-Key` |
| `AI_API_URL` | Volitelný endpoint Chat Completions |
| `AI_MODEL` | Název modelu podporujícího JSON výstup |
| `MONITOR_USER_AGENT` | Identifikovatelný User-Agent s kontaktním/organizačním odkazem |

Vyhledávání a AI jsou volitelné. Bez nich sběrač pouze hledá veřejně dostupné RSS/Atom kanály a základní klasifikátor nechá položky jako neověřené kandidáty. API klíče nikdy nezapisujte do repozitáře ani do `VITE_*` proměnných.

## 5. GitHub Actions

Workflowy jsou v `.github/workflows/` a všechny podporují ruční spuštění přes `workflow_dispatch`:

- **Daily Source Collection** — každý den; kontroluje povolené zdroje denní frekvence.
- **Weekly Innovation Candidate Collection** — pondělí; týdenní/měsíční zdroje a nepovinné vyhledávací API.
- **AI Innovation Analysis** — denně; volitelná AI analýza, bez API zůstává základní klasifikace.
- **Weekly Report Generation** — pondělí v 7:00 `Europe/Prague`; dva UTC triggery pokrývají letní/zimní čas, běží pouze lokálně odpovídající trigger. Report je idempotentní podle týdenního období.
- **Source Health Check** — úterý; kontrola dostupnosti aktivních, povolených zdrojů.
- **Deploy Application** — sestavení a publikace na GitHub Pages při pushi do `main` nebo ručně.

Sběr načítá jen zdroje označené `is_active=true` **a** `permitted=true`, respektuje `robots.txt`, omezuje počet opakování a velikost odpovědi a pro HTML stránky hledá pouze RSS/Atom autodiscovery. Bez nalezeného feedu nescrapuje celý web. CAPTCHA, přihlášení ani geografické blokace neobchází. Vyhledávací API je samostatná volitelná integrace; ověřte jeho licenci a kvóty.

## 6. První monitoring

1. Nejprve ověřte konkrétní URL, její feed/API, podmínky použití a `robots.txt`.
2. V Supabase nastavte schválené řádky `sources.permitted=true` a `sources.is_active=true` (ostatní ponechte vypnuté).
3. V GitHubu otevřete **Actions → Daily Source Collection → Run workflow**.
4. Zkontrolujte výstup běhu, tabulky `monitoring_runs`, `source_checks` a `innovation_candidates`.
5. Základní klasifikace pouze vytváří neověřené kandidáty. Před publikací do `innovations` je nutné doložit zdroj a ověřit, že text skutečně popisuje novinku.

Sběrač nevytváří potvrzené inovace automaticky. AI analýza je také pouze podklad pro ověření, nikoliv zdroj pravdy. URL/content hash deduplikují stejné kandidáty; propojení několika článků pod jednu inovaci je datovým modelem připravené přes `innovation_sources`, ale automatické sémantické slučování vyžaduje lidské potvrzení.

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

Výchozí skóre 0–100 vychází z vah relevance 30 %, originality 25 %, přínosu pro uživatele 20 %, využitelnosti 15 % a technické realizovatelnosti 10 %. Dopad zodpovědného hraní je samostatná podmínka vhodnosti. Číselné váhy jsou v `settings.score_weights`; workflow aktuálně ukládá AI skóre pouze jako analytický podklad a samo nevytváří publikovanou inovaci.

## Bezpečnost a oprávnění

- Tabulky interních poznámek jsou chráněny RLS a vyžadují claim `app_metadata.role` s hodnotou `analyst` nebo `admin`; claim nastavujte pouze důvěryhodnou serverovou administrací Supabase.
- `favorites` a `projects` jsou omezené na vlastníka přihlášeného uživatele.
- Sběr a reporty používají service-role klíč pouze v GitHub Actions.
- Veřejné demo karty i grafy jsou výslovně označeny jako ilustrační a nesmějí být považovány za produktové zprávy.
- Feed scraper respektuje `robots.txt`, používá retry s limitem, timeout 15 s, limit 1 MB pro zdrojový obsah a neprochází celý web, pokud nenajde RSS/Atom feed.

## Aktuální rozsah a externí nastavení

Funkční základ zahrnuje responzivní český dashboard, světlo/tmu, základní navigaci, filtrování demonstračních položek, oblíbené položky v aktuálním běhu, detail položky, schéma a počáteční katalog, RSS/Atom sběr, základní klasifikaci, volitelnou vrstvu AI, kontrolu dostupnosti a týdenní report. Vnější systémy se aktivují až po nasazení Supabase, secrets, ověření zdrojů a spuštění workflow.

Přihlášení, profily, schvalování uživatelů, oblíbené položky, práce s kandidáty a nová RLS vyžadují spuštění migračních souborů `202612290001_candidate_review_workflow.sql` a `202612300001_roles_profiles_favorites.sql` a ruční nastavení prvního administrátora. Registrace je omezená na doménu `@tipsport.cz`, SMTP a Microsoft SSO se nepoužívají. Živý Supabase nebyl měněn. Správa interních poznámek, kompletní administrace obrázků, automatické sémantické slučování, automatické ověření všech URL, hotový Vercel/Cloudflare workflow a test proti reálným účtům budou dokončeny pouze po konfiguraci a ověření nasazeného prostředí. Loga a produktové obrázky se zobrazí pouze po ověřeném oprávnění.
