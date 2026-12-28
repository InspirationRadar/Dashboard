import { createHash } from "node:crypto";
import { getAdminClient, fetchRespectingRobots, monitoringRunStatus, parseFeed, readLimitedText, relevanceCategory, sleep, type SourceRow } from "./shared";

const db = getAdminClient();
const mode = process.argv[2] === "weekly" ? "weekly" : "daily";
const allowedTypes = mode === "daily" ? ["industry_media", "sports_media", "company_product"] : undefined;
const searchQueries = [
  "sports prediction games new product social leagues fan engagement",
  "sports betting product innovation gamification loyalty product launch",
  "sports technology startup fantasy competition fan engagement",
  "free-to-play sports pick'em games new feature tournament",
  "sports betting innovación juegos predicción participación aficionados",
  "innovation paris jeux prédiction sport compétition sociale",
  "innovazione sport giochi pronostici competizioni fantasy",
  "innowacje sportowe gry typerskie konkursy społeczność",
  "Sportwetten Innovation Tippspiele Fantasy Wettbewerb",
  "inovação desporto jogos previsão competição",
  "inovación deportiva juegos de predicción competición",
  "inovație sport jocuri predicție concursuri",
  "στοιχηματισμός καινοτομία παιχνίδια πρόβλεψης αθλητισμός",
];
const terms = /\b(sports betting|prediction game|pick.?em|fantasy|survivor|loyalty|gamification|community|fan engagement|product launch|new feature|sports innovation|free.?to.?play|responsible gambling|sports startup|competition|contest|leaderboard|challenge|mission|concurso|competici[oó]n|pron[oó]stico|juego de predicci[oó]n|pari sportif|pr[eé]diction|pronostic|gioco di pronostici|scommesse sportive|innovazione sportiva|tipowanie|konkurs|typowanie sportowe|innowacje sportowe|Sportwetten|Tippspiel|Wettbewerb|Vorhersagespiel|inova[cç][aã]o esportiva|jogo de previs[aã]o|concorr[eê]ncia|concursuri|predic[tț]ie|inova[tț]ie sportiv[aă]|πρόβλεψη|διαγωνισμ|καινοτομ[ίι]α)\b/i;
const bodyLimit = 1_000_000;

async function getText(response: Response) {
  return readLimitedText(response, bodyLimit);
}

async function getFeed(source: SourceRow) {
  const target = new URL(source.url);
  const { response, url: finalUrl } = await fetchRespectingRobots(target.toString(), { headers: { "user-agent": process.env.MONITOR_USER_AGENT ?? "MarketRadar/1.0 (+https://github.com/InspirationRadar/Dashboard)", accept: "application/atom+xml, application/rss+xml, application/xml, text/xml, text/html;q=0.8" } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const responseType = response.headers.get("content-type") ?? "";
  const body = await getText(response);
  if (/xml|rss|atom/i.test(responseType) || /<rss\b|<feed\b/i.test(body.slice(0, 2000))) return { entries: parseFeed(body, finalUrl), status: response.status, feed: finalUrl };
  const links = [...body.matchAll(/<link\b[^>]*>/gi)].map(([tag]) => tag);
  const discovered = links.find((tag) => /rel=["']alternate["']/i.test(tag) && /type=["']application\/(rss|atom)\+xml["']/i.test(tag))?.match(/href=["']([^"']+)["']/i)?.[1];
  if (!discovered) return { entries: [], status: response.status, feed: null };
  const feedUrl = new URL(discovered, finalUrl).toString();
  const { response: feedResponse, url: finalFeedUrl } = await fetchRespectingRobots(feedUrl, { headers: { "user-agent": process.env.MONITOR_USER_AGENT ?? "MarketRadar/1.0 (+https://github.com/InspirationRadar/Dashboard)", accept: "application/atom+xml, application/rss+xml, application/xml, text/xml" } });
  if (!feedResponse.ok) throw new Error(`RSS HTTP ${feedResponse.status}`);
  return { entries: parseFeed(await getText(feedResponse), finalFeedUrl), status: feedResponse.status, feed: finalFeedUrl };
}

async function addCandidates(source: SourceRow, entries: ReturnType<typeof parseFeed>) {
  let count = 0;
  for (const entry of entries) {
    const text = `${entry.title} ${entry.content}`;
    if (!terms.test(text) && !relevanceCategory(text)) continue;
    const category = relevanceCategory(text);
    const contentHash = createHash("sha256").update(text.toLowerCase().replace(/\s+/g, " ").trim()).digest("hex");
    const result = await db.from("innovation_candidates").insert({
      source_id: source.id,
      company_id: source.company_id,
      title: entry.title.slice(0, 500),
      url: entry.url,
      content_hash: contentHash,
      content_text: entry.content,
      published_at: entry.publishedAt,
      category,
      classification: "unverified_candidate",
      classification_reason: category ? `Základní jazykové třídění: ${category}; čeká na ověření.` : "Shoda s obecným produktovým slovníkem; čeká na ověření.",
    });
    if (result.error && result.error.code !== "23505") throw result.error;
    if (!result.error) count += 1;
  }
  return count;
}

async function collectSearchDiscovery() {
  const endpoint = process.env.SEARCH_API_URL;
  const key = process.env.SEARCH_API_KEY;
  if (!endpoint || !key) return 0;
  let total = 0;
  const selectedQueries = searchQueries;
  for (const query of selectedQueries) {
    const url = new URL(endpoint);
    url.searchParams.set("q", query);
    url.searchParams.set("count", "10");
    const headers = new Headers({ accept: "application/json", "user-agent": process.env.MONITOR_USER_AGENT ?? "MarketRadar/1.0" });
    headers.set(process.env.SEARCH_API_KEY_HEADER ?? "Ocp-Apim-Subscription-Key", key);
    const { response } = await fetchRespectingRobots(url.toString(), { headers });
    if (!response.ok) throw new Error(`Vyhledávací API HTTP ${response.status}`);
    const data: any = await response.json();
    const items = data.webPages?.value ?? data.results ?? [];
    for (const item of items) {
      const itemUrl = String(item.url ?? item.link ?? "");
      if (!/^https?:\/\//i.test(itemUrl)) continue;
      const title = String(item.name ?? item.title ?? "Produktová novinka").slice(0, 500);
      const content = String(item.snippet ?? item.description ?? "").slice(0, 8000);
      if (!terms.test(`${title} ${content}`) && !relevanceCategory(`${title} ${content}`)) continue;
      const hash = createHash("sha256").update(`${title} ${content}`.toLowerCase().replace(/\s+/g, " ").trim()).digest("hex");
      const inserted = await db.from("innovation_candidates").insert({
        title, url: itemUrl, content_hash: hash, content_text: content,
        published_at: item.dateLastCrawled ? new Date(item.dateLastCrawled).toISOString() : null,
        category: relevanceCategory(`${title} ${content}`), classification: "unverified_candidate",
        classification_reason: `Vyhledávací API; zdroj je kandidátní a potřebuje ruční ověření. Dotaz: ${query}`,
      });
      if (inserted.error && inserted.error.code !== "23505") throw inserted.error;
      if (!inserted.error) total += 1;
    }
    await sleep(1000);
  }
  return total;
}

async function main() {
  const run = await db.from("monitoring_runs").insert({ run_type: mode === "daily" ? "daily_source_collection" : "weekly_candidate_collection", status: "running" }).select("id").single();
  if (run.error) throw run.error;
  const runId = run.data.id;
  const query = db.from("sources").select("id,name,url,company_id,is_active,permitted,source_type,frequency,acquisition_method").eq("is_active", true).eq("permitted", true);
  if (mode === "daily") query.in("source_type", allowedTypes!).eq("frequency", "daily");
  if (mode === "weekly") query.in("frequency", ["weekly", "monthly"]);
  const result = await query;
  if (result.error) throw result.error;
  const sources = result.data as SourceRow[];
  let candidates = 0;
  let errors = 0;
  for (const source of sources) {
    const started = Date.now();
    try {
      const { entries, status, feed } = await getFeed(source);
      const found = await addCandidates(source, entries);
      candidates += found;
      const savedCheck = await db.from("source_checks").insert({ source_id: source.id, monitoring_run_id: runId, status: "ok", http_status: status, items_found: found, error_message: feed ? null : "Veřejný RSS/Atom kanál nebyl automaticky objeven; stránka nebyla dále scrapována.", duration_ms: Date.now() - started });
      if (savedCheck.error) throw savedCheck.error;
      const updatedSource = await db.from("sources").update({ last_status: "ok", last_checked_at: new Date().toISOString(), last_success_at: new Date().toISOString(), last_error: feed ? null : "RSS kanál nenalezen; neproběhlo scrapování celé stránky." }).eq("id", source.id);
      if (updatedSource.error) throw updatedSource.error;
    } catch (error) {
      errors += 1;
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[${source.name}] ${message}`);
      const blocked = message.includes("robots.txt") || message.includes("zakazuje");
      const savedCheck = await db.from("source_checks").insert({ source_id: source.id, monitoring_run_id: runId, status: blocked ? "blocked" : "error", items_found: 0, error_message: message.slice(0, 1000), duration_ms: Date.now() - started });
      if (savedCheck.error) console.error(`[${source.name}] Chyba při ukládání kontroly zdroje: ${savedCheck.error.message}`);
      const updatedSource = await db.from("sources").update({ last_status: blocked ? "blocked" : "error", last_checked_at: new Date().toISOString(), last_error: message.slice(0, 1000) }).eq("id", source.id);
      if (updatedSource.error) console.error(`[${source.name}] Chyba při ukládání stavu zdroje: ${updatedSource.error.message}`);
    }
    await sleep(300);
  }
  if (mode === "weekly") {
    try { candidates += await collectSearchDiscovery(); }
    catch (error) { errors += 1; console.error(`Search discovery: ${error instanceof Error ? error.message : String(error)}`); }
  }
  const status = monitoringRunStatus(sources.length, errors);
  const finish = await db.from("monitoring_runs").update({ status, finished_at: new Date().toISOString(), sources_checked: sources.length, candidates_found: candidates, errors, details: { mode, demo_records_created: 0, active_permitted_sources: sources.length } }).eq("id", runId);
  if (finish.error) throw finish.error;
  console.log(JSON.stringify({ runId, mode, sourcesChecked: sources.length, candidatesFound: candidates, errors, note: sources.length ? undefined : "Žádné zdroje nemají současně is_active=true a permitted=true; nebyla provedena žádná kontrola." }, null, 2));
  if (sources.length === 0) console.warn("Žádné zdroje nejsou povoleny. Před povolením ověřte dostupnost, robots.txt a podmínky používání.");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
