# Reset repozitáře

Repozitář GitHub `InspirationRadar/Dashboard` zůstává zachován, aplikace Orbit a její RSS import byly odstraněny. GitHub Pages nyní publikuje pouze stručné oznámení o resetu.

## Supabase

Reset repozitáře sám o sobě nemění externí projekt Supabase. Požadovaná data a schéma lze jednorázově odstranit spuštěním [`supabase/reset.sql`](supabase/reset.sql) v SQL Editoru příslušného projektu. Skript odstraňuje pouze tabulky `user_innovation_state`, `innovations`, `innovation_sources` a `monitor_status` v `public` schématu, včetně importovaných novinek a osobních stavů přečtení. Neodstraňuje uživatele Supabase Auth ani nastavení projektu.

Skript nepoužívá `CASCADE`: pokud na některou tabulku odkazuje cizí databázový objekt, transakce selže místo odstranění dalších objektů. Supabase nebylo z tohoto repozitáře změněno; data jsou smazána až po úspěšném spuštění skriptu.

## GitHub nastavení

GitHub Pages zůstává nakonfigurované a nasazuje pouze statické oznámení ze složky `site`. Akční proměnné a tajné hodnoty repozitáře nebyly čteny ani měněny.
