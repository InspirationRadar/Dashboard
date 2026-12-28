import { getAdminClient, fetchRespectingRobots, monitoringRunStatus, type SourceRow } from "./shared";

const db = getAdminClient();

async function main() {
  const run = await db.from("monitoring_runs").insert({ run_type: "source_health_check", status: "running" }).select("id").single();
  if (run.error) throw run.error;
  const query = await db.from("sources").select("id,name,url,company_id,is_active,permitted,source_type,frequency,acquisition_method").eq("is_active", true).eq("permitted", true);
  if (query.error) throw query.error;
  let errors = 0;
  for (const source of query.data as SourceRow[]) {
    const started = Date.now();
    try {
      const { response } = await fetchRespectingRobots(source.url, {
        method: "HEAD",
        headers: { "user-agent": process.env.MONITOR_USER_AGENT ?? "MarketRadar/1.0 (+https://github.com/InspirationRadar/Dashboard)" },
      });
      const status = response.ok ? "ok" : response.status === 401 || response.status === 403 ? "blocked" : "error";
      if (status !== "ok") errors += 1;
      const message = status === "blocked" ? "Přístup vyžaduje oprávnění; zdroj nebyl obcházen." : status === "error" ? `HTTP ${response.status}` : null;
      const savedCheck = await db.from("source_checks").insert({ source_id: source.id, monitoring_run_id: run.data.id, status, http_status: response.status, error_message: message, duration_ms: Date.now() - started });
      if (savedCheck.error) throw savedCheck.error;
      const updatedSource = await db.from("sources").update({ last_status: status, last_checked_at: new Date().toISOString(), last_success_at: status === "ok" ? new Date().toISOString() : undefined, last_error: message }).eq("id", source.id);
      if (updatedSource.error) throw updatedSource.error;
      if (message) console.warn(`[${source.name}] ${message}`);
    } catch (error) {
      errors += 1;
      const message = error instanceof Error ? error.message : String(error);
      const status = message.includes("robots.txt") || message.includes("zakazuje") ? "blocked" : "error";
      const savedCheck = await db.from("source_checks").insert({ source_id: source.id, monitoring_run_id: run.data.id, status, error_message: message.slice(0, 1000), duration_ms: Date.now() - started });
      if (savedCheck.error) console.error(`[${source.name}] Chyba při ukládání kontroly zdroje: ${savedCheck.error.message}`);
      const updatedSource = await db.from("sources").update({ last_status: status, last_checked_at: new Date().toISOString(), last_error: message.slice(0, 1000) }).eq("id", source.id);
      if (updatedSource.error) console.error(`[${source.name}] Chyba při ukládání stavu zdroje: ${updatedSource.error.message}`);
      console.error(`[${source.name}] ${message}`);
    }
  }
  const { error } = await db.from("monitoring_runs").update({
    status: monitoringRunStatus(query.data.length, errors),
    finished_at: new Date().toISOString(),
    sources_checked: query.data.length,
    errors,
    details: { active_permitted_sources: query.data.length },
  }).eq("id", run.data.id);
  if (error) throw error;
  console.log(`Health check: ${query.data.length} zdrojů, ${errors} chyb.`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
