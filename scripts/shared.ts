import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type SourceRow = {
  id: string;
  name: string;
  url: string;
  company_id: string | null;
  is_active: boolean;
  permitted: boolean;
  source_type: string;
  frequency: string;
  acquisition_method: string;
};

let client: SupabaseClient | null = null;
export function getAdminClient() {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Nastavte SUPABASE_URL a SUPABASE_SERVICE_ROLE_KEY.");
  client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function monitoringRunStatus(sourcesChecked: number, errors: number) {
  return sourcesChecked > 0 && errors === 0 ? "completed" : "partial";
}

export async function readLimitedText(response: Response, maxBytes: number) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        throw new Error(`Odpověď překročila bezpečný limit ${maxBytes} B.`);
      }
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}

export async function fetchWithRetry(url: string, init: RequestInit = {}, maxAttempts = 3) {
  let lastError: unknown = new Error("Požadavek se nezdařil.");
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      const response = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000), redirect: init.redirect ?? "follow" });
      if (response.status < 500 && response.status !== 429) return response;
      const retryAfter = Number(response.headers.get("retry-after"));
      await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 20_000) : 500 * (2 ** attempt));
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
      if (attempt < maxAttempts - 1) await sleep(500 * (2 ** attempt));
    }
  }
  throw lastError;
}

export async function fetchRespectingRobots(url: string, init: RequestInit = {}) {
  let current = new URL(url);
  for (let redirects = 0; redirects <= 5; redirects += 1) {
    const policy = await robotsAllowed(current.toString());
    if (!policy.allowed) throw new Error(policy.reason);
    await sleep(policy.delayMs);
    const response = await fetchWithRetry(current.toString(), { ...init, redirect: "manual" });
    if (![301, 302, 303, 307, 308].includes(response.status)) return { response, url: current.toString() };
    const location = response.headers.get("location");
    await response.body?.cancel();
    if (!location) return { response, url: current.toString() };
    current = new URL(location, current);
  }
  throw new Error("Zdroj překročil limit pěti přesměrování.");
}

type RobotsRule = { allow: boolean; path: string };
type RobotsPolicy = { rules: RobotsRule[]; crawlDelay: number; denied: boolean };
export function parseRobotsTxt(text: string, userAgent = process.env.MONITOR_USER_AGENT ?? "MarketRadar/1.0") {
  const groups: Array<{ agents: string[]; rules: RobotsRule[]; crawlDelay: number }> = [];
  let agents: string[] = [];
  let rules: RobotsRule[] = [];
  let crawlDelay = 1000;
  const flush = () => {
    if (agents.length) groups.push({ agents, rules, crawlDelay });
    agents = [];
    rules = [];
    crawlDelay = 1000;
  };
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.split("#", 1)[0].trim();
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (field === "user-agent") {
      if (rules.length) flush();
      agents.push(value.toLowerCase());
    } else if (agents.length && (field === "allow" || field === "disallow") && value) {
      rules.push({ allow: field === "allow", path: value });
    } else if (agents.length && field === "crawl-delay") {
      const seconds = Number(value);
      if (Number.isFinite(seconds) && seconds >= 0) crawlDelay = Math.min(Math.max(seconds * 1000, 1000), 30_000);
    }
  }
  flush();
  const agent = userAgent.toLowerCase().split(/[\s/]/, 1)[0];
  const matchingGroups = groups.filter((group) => group.agents.some((entry) => entry === "*" || agent.startsWith(entry)));
  const specific = matchingGroups.filter((group) => group.agents.some((entry) => entry !== "*" && agent.startsWith(entry)));
  const selected = specific.length ? specific : matchingGroups;
  return {
    rules: selected.flatMap((group) => group.rules),
    crawlDelay: Math.max(1000, ...selected.map((group) => group.crawlDelay)),
  };
}

function ruleMatches(pattern: string, path: string) {
  const endAnchored = pattern.endsWith("$");
  const source = pattern.replace(/\$$/, "").replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${source}${endAnchored ? "$" : ""}`).test(path);
}
export function robotsPathAllowed(rules: RobotsRule[], path: string) {
  const matches = rules.filter((rule) => ruleMatches(rule.path, path)).sort((a, b) => b.path.replace(/[*$]/g, "").length - a.path.replace(/[*$]/g, "").length || Number(b.allow) - Number(a.allow));
  return matches[0]?.allow ?? true;
}

const robotsCache = new Map<string, RobotsPolicy>();
export async function checkRobots(target: URL) {
  const origin = target.origin;
  let policy = robotsCache.get(origin);
  if (!policy) {
    const robotsUrl = new URL("/robots.txt", origin).toString();
    try {
      const response = await fetchWithRetry(robotsUrl, { headers: { "user-agent": process.env.MONITOR_USER_AGENT ?? "MarketRadar/1.0 (+https://github.com/InspirationRadar/Dashboard)" } }, 2);
      if (response.status === 404) {
        policy = { rules: [], crawlDelay: 1000, denied: false };
      } else if (!response.ok) {
        policy = { rules: [], crawlDelay: 1000, denied: true };
      } else {
        const text = await readLimitedText(response, 200_000);
        policy = { ...parseRobotsTxt(text), denied: false };
      }
    } catch {
      policy = { rules: [], crawlDelay: 1000, denied: true };
    }
    robotsCache.set(origin, policy);
  }
  if (policy.denied) return { allowed: false, delayMs: policy.crawlDelay, reason: "Nelze bezpečně načíst robots.txt; zdroj byl přeskočen." };
  const path = `${target.pathname}${target.search}`;
  const allowed = robotsPathAllowed(policy.rules, path);
  return { allowed, delayMs: policy.crawlDelay, reason: allowed ? "" : "Přístup zakazuje robots.txt." };
}

export function parseFeed(xml: string, feedUrl: string) {
  const entries = xml.match(/<(?:item|entry)\b[\s\S]*?<\/(?:item|entry)>/gi) ?? [];
  return entries.map((entry) => {
    const value = (tag: string) => entry.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"))?.[1]?.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim() ?? "";
    const href = [...entry.matchAll(/<link\b[^>]*>/gi)].map(([tag])=>tag).find(tag=>! /\brel=["'](?:enclosure|self|related|via)["']/i.test(tag))?.match(/\bhref=["']([^"']+)["']/i)?.[1];
    const plain = (input: string) => input.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16))).replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code))).replace(/\s+/g, " ").trim();
    const rawLink = href ?? value("link");
    let url = "";
    if (rawLink) {
      try { url = new URL(plain(rawLink), feedUrl).toString(); } catch { /* malformed feed link: omit entry */ }
    }
    const content = plain(value("description") || value("content:encoded") || value("content") || value("summary"));
    const date = value("pubDate") || value("published") || value("updated") || value("dc:date");
    const publishedAt = date && !Number.isNaN(Date.parse(plain(date))) ? new Date(plain(date)).toISOString() : null;
    const imageUrls: string[] = [];
    const imagePermissions: Array<{image_url:string;source_url:string;attribution:string;license:string}> = [];
    const imageUrl = (raw:string) => {
      try {
        const image=new URL(plain(raw),url || feedUrl);
        return image.protocol==="https:" && !image.username && !image.password ? image.toString() : "";
      } catch { return ""; }
    };
    const remember=(raw:string)=>{const u=imageUrl(raw);if(u&&!imageUrls.includes(u))imageUrls.push(u);return u;};
    for (const [tag] of entry.matchAll(/<(?:media:thumbnail|media:content|enclosure|link)\b[^>]*>/gi)) {
      if (/^<(?:enclosure|link)\b/i.test(tag) && !/type=["']image\//i.test(tag)) continue;
      if (/^<link\b/i.test(tag) && !/rel=["']enclosure["']/i.test(tag)) continue;
      if (/^<media:content\b/i.test(tag) && !/(?:medium=["']image["']|type=["']image\/)/i.test(tag)) continue;
      const raw=tag.match(/\b(?:url|href)=["']([^"']+)["']/i)?.[1];
      if(raw)remember(raw);
    }
    // Images in RSS/Atom article HTML are discovery hints, not permission to embed them.
    const html=[value("description"),value("content:encoded"),value("content"),value("summary")].join(" ")
      .replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"');
    for (const [tag] of html.matchAll(/<img\b[^>]*>/gi)) {
      const raw=tag.match(/\bsrc=["']([^"']+)["']/i)?.[1];
      if(raw)remember(raw);
    }
    // An explicit license scoped to a specific media:content image is accepted only with
    // named credit and a CC BY or CC0 URL. Feed/article-level metadata is not sufficient.
    for(const [,attrs,body] of entry.matchAll(/<media:content\b([^>]*?)(?<!\/)>([\s\S]*?)<\/media:content>/gi)){
      if(!/(?:medium=["']image["']|type=["']image\/)/i.test(attrs))continue;
      const raw=attrs.match(/\burl=["']([^"']+)["']/i)?.[1];
      const license=body.match(/<media:license\b[^>]*href=["']([^"']+)["']/i)?.[1];
      const credit=plain(body.match(/<media:credit\b[^>]*>([\s\S]*?)<\/media:credit>/i)?.[1]??"");
      if(!raw||!license||!credit||!/^https:\/\/creativecommons\.org\/(?:licenses\/by\/(?:2\.0|2\.5|3\.0|4\.0)|publicdomain\/zero\/1\.0)\/?$/i.test(license))continue;
      const u=remember(raw);
      if(u && url)imagePermissions.push({image_url:u,source_url:url,attribution:credit.slice(0,200),license});
    }
    return { title: plain(value("title")) || "Bez názvu", url, content: content.slice(0, 1400), publishedAt, imageUrls: imageUrls.slice(0,8), imagePermissions: imagePermissions.slice(0,4) };
  }).filter((entry) => /^https?:\/\//i.test(entry.url));
}

export function relevanceCategory(text: string) {
  const normalized = text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const categories: Array<[string, RegExp]> = [
    ["Zodpovědné hraní", /responsible gambl|safer gambl|responsible play|safe play|deposit limit|self-exclusion|responsible gaming|zodpovedne hran|bezpecne hran/],
    ["Fantasy sporty", /fantasy sports|fantasy league|fantasy competition|fantasy game|fantasy platform/],
    ["Survivor a eliminace", /survivor|elimination|last player standing|knockout tournament/],
    ["Predikční hry", /prediction game|pick.?em|free.?to.?play|sports prediction|predictor game|predikcni hra|tipovaci hra|typerska hra|pronostic sport/],
    ["Soutěže", /competition|contest|tournament|leaderboard|prize draw|concurso|competicion|wettbewerb|concours|concorso|konkurs|concurs|soutez|turnaj|zebricek|διαγωνισ/],
    ["Komunita", /community|social feed|social betting|private league|friends league|comunidad|communaut[eé]|comunit[aà]|spo[lł]eczno[sś][cć]|gemeinschaft|comunidade|comunitate|komunit|socialni funkce|κοινότητ/],
    ["Výzvy", /challenge|mission|quest|group goal|team goal|desafio|desaf[ií]o|d[eé]fi|sfida|wyzwanie|herausforderung|provocare|vyzv|mise|ukol|πρόκλησ/],
    ["Věrnostní programy", /loyalty|rewards program|loyalty program|points scheme|vernostni program/],
    ["Bonusy", /bonus mechanic|welcome offer|reward mechanic|promotional offer/],
    ["Personalizace", /personaliz|recommendation|tailored offer|individualised content/],
    ["Gamifikace", /gamification|achievement|badge|streak|game mechanic/],
    ["Sběratelské prvky", /collectible|collectables|digital collectibles|trading card/],
    ["Inovativní UX/UI", /redesign|new interface|user experience|product update|app update|new feature|product launch/],
  ];
  return categories.find(([, pattern]) => pattern.test(normalized))?.[0] ?? null;
}

export async function robotsAllowed(url: string) {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return { allowed: false, delayMs: 1000, reason: "Nepodporovaný protokol." };
  return checkRobots(parsed);
}
