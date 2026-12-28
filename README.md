# Repository state

The application and RSS importer have been removed. GitHub Pages is republished as a blank document; repository Actions variables and the service-role secret have been removed. The repository and Pages settings remain.

## Supabase

The repository reset does not change the hosted Supabase project. To remove the project data and schema, run [`supabase/reset.sql`](supabase/reset.sql) once in that project's SQL Editor. It drops only `public.user_innovation_state`, `public.innovations`, `public.innovation_sources`, and `public.monitor_status`, including imported news and per-user read state. It does not remove Supabase Auth users or project settings.

The script uses no `CASCADE`; if an unrelated database object depends on one of these tables, the transaction fails rather than deleting that object. The SQL has not been run, so hosted data is not yet confirmed deleted.

The current blank Pages artifact is preserved. The repository deploy workflow will be removed after this blank document is published.
