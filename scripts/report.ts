import { getAdminClient } from "./shared";

const db = getAdminClient();
const timezone = "Europe/Prague";
const dateParts = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
function localMidnightAsUtc(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  const target = Date.UTC(year, month - 1, day, 0, 0);
  let estimate = target;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(estimate));
    const value = (type: string) => Number(parts.find((part) => part.type === type)?.value);
    const shown = Date.UTC(value("year"), value("month") - 1, value("day"), value("hour"), value("minute"));
    estimate += target - shown;
  }
  return new Date(estimate).toISOString();
}

async function main() {
  const nowLocal = dateParts(new Date());
  const [year, month, day] = nowLocal.split("-").map(Number);
  const localToday = new Date(Date.UTC(year, month - 1, day));
  const weekday = localToday.getUTCDay();
  const daysSinceMonday = (weekday + 6) % 7;
  const weekEndDate = new Date(localToday);
  weekEndDate.setUTCDate(localToday.getUTCDate() - daysSinceMonday);
  const weekStartDate = new Date(weekEndDate);
  weekStartDate.setUTCDate(weekEndDate.getUTCDate() - 7);
  const isoDate = (date: Date) => date.toISOString().slice(0, 10);
  const weekStart = isoDate(weekStartDate);
  const weekEnd = isoDate(weekEndDate);
  const from = localMidnightAsUtc(weekStart);
  const to = localMidnightAsUtc(weekEnd);
  const [innovations, candidateCount, checks, companies] = await Promise.all([
    db.from("innovations").select("id,title,summary,company_id,innovation_category_links(innovation_categories(name)),score,verification_status,responsible_gambling_impact,published_at,tipsport_fit").gte("published_at", from).lt("published_at", to).eq("is_relevant", true).in("verification_status", ["confirmed_launch", "announced_future", "existing_feature"]).in("responsible_gambling_impact", ["positive","neutral"]).not("score","is",null).order("score", { ascending: false, nullsFirst: false }).limit(10),
    db.from("innovation_candidates").select("id", { count: "exact", head: true }).gte("discovered_at", from).lt("discovered_at", to),
    db.from("source_checks").select("id,status").gte("checked_at", from).lt("checked_at", to),
    db.from("companies").select("id", { count: "exact", head: true }).eq("is_active", true),
  ]);
  for (const result of [innovations, candidateCount, checks, companies]) if (result.error) throw result.error;
  const selected = (innovations.data ?? []).map(item => {
    const links = item.innovation_category_links as unknown as Array<{ innovation_categories: { name: string } | { name: string }[] | null }>;
    const category = links?.[0]?.innovation_categories;
    return { ...item, category: (Array.isArray(category) ? category[0]?.name : category?.name) ?? "Nezařazeno" };
  });
  const sourceChecks = checks.data ?? [];
  const companyIds = [...new Set(selected.map((item) => item.company_id).filter(Boolean))] as string[];
  const companyRows = companyIds.length ? await db.from("companies").select("id,name").in("id", companyIds) : { data: [], error: null };
  if (companyRows.error) throw companyRows.error;
  const names = new Map((companyRows.data ?? []).map((company) => [company.id, company.name]));
  const categorized = selected.reduce<Record<string, number>>((acc, item) => { const key = item.category ?? "Nezařazeno"; acc[key] = (acc[key] ?? 0) + 1; return acc; }, {});
  const reportData = {
    top_innovations: selected.map((item, index) => ({ ...item, company_name: item.company_id ? names.get(item.company_id) ?? "Neznámá společnost" : "Neznámá společnost", rank: index + 1 })),
    categories: categorized,
    new_candidates: candidateCount.count ?? 0,
    coverage: { total_checks: sourceChecks.length, successful: sourceChecks.filter((row) => row.status === "ok").length, errors: sourceChecks.filter((row) => row.status === "error" || row.status === "blocked").length, tracked_companies: companies.count ?? 0 },
    recommendations: selected.filter((item) => item.responsible_gambling_impact !== "negative" && item.tipsport_fit).slice(0, 5).map((item) => ({ title: item.title, recommendation: item.tipsport_fit })),
  };
  const summary = selected.length
    ? `V období ${weekStart} až ${weekEnd} bylo zaznamenáno ${candidateCount.count ?? 0} kandidátů a ${selected.length} relevantních inovací z evidovaných zdrojů. Report neobsahuje odhadované ani demonstrační položky.`
    : `V období ${weekStart} až ${weekEnd} nebyla v evidovaných datech nalezena potvrzená relevantní inovace. Zkontrolujte rozsah sběru a stav zdrojů; nedostupnost zdroje není důkazem nečinnosti společnosti.`;
  const report = await db.from("weekly_reports").upsert({
    week_start: weekStart, week_end: weekEnd, title: `Týdenní report · ${weekStart} – ${weekEnd}`,
    executive_summary: summary, coverage: reportData.coverage, report_data: reportData, generated_at: new Date().toISOString(),
  }, { onConflict: "week_start,week_end" }).select("id").single();
  if (report.error) throw report.error;
  if (selected.length) {
    const items = selected.map((item, index) => ({ report_id: report.data.id, innovation_id: item.id, section: "top_innovations", rank: index + 1 }));
    const savedItems = await db.from("weekly_report_items").upsert(items, { onConflict: "report_id,innovation_id" });
    if (savedItems.error) throw savedItems.error;
  }
  console.log(JSON.stringify({ weekStart, weekEnd, selectedInnovations: selected.length, candidates: candidateCount.count ?? 0, reportId: report.data.id }, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
