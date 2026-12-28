import { getAdminClient, relevanceCategory } from "./shared";

const db = getAdminClient();
const apiUrl = process.env.AI_API_URL;
const apiKey = process.env.AI_API_KEY;
const model = process.env.AI_MODEL;

async function main() {
  const result = await db.from("innovation_candidates").select("id,title,url,content_text,category,company_id,published_at").eq("triage_status", "pending").order("discovered_at", { ascending: true }).limit(50);
  if (result.error) throw result.error;
  if (!result.data.length) {
    console.log("Není co analyzovat.");
    return;
  }
  let analyzed = 0;
  for (const candidate of result.data) {
    if (!apiUrl || !apiKey || !model) {
      const category = candidate.category ?? relevanceCategory(`${candidate.title} ${candidate.content_text ?? ""}`);
      const update = await db.from("innovation_candidates").update({
        category,
        classification: "unverified_candidate",
        classification_reason: category ? `Základní klasifikace podle klíčových výrazů (${category}); vyžaduje lidské ověření.` : "Bez jazykového modelu nelze spolehlivě určit kategorii; čeká na ruční kontrolu.",
        ai_analysis: null,
      }).eq("id", candidate.id);
      if (update.error) throw update.error;
      analyzed += 1;
      continue;
    }
    const response = await fetch(apiUrl, {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: "Analyzuj pouze předložený zdrojový text. Nevymýšlej funkce, data, zemi, vydání, přínosy, screenshoty ani související zdroje. Nerozšiřuj informace z názvu URL. Chybějící údaje vrať jako null nebo prázdný řetězec. Za potvrzenou novinku považuj jen explicitně popsané doložené uvedení; jinak vyber unverified_candidate. Vrať pouze validní JSON s poli classification (confirmed_launch|announced_future|existing_feature|older_product|unverified_candidate|irrelevant), title, company, company_type, category, market, published_at, released_at, summary, description, how_it_works, what_is_original, problem_solved, user_benefit, tipsport_fit, implementation_effort, responsible_gambling_impact, score (0-100 nebo null), evidence_urls (pole URL pouze z textu). Všechna volná textová pole piš česky. Hodnocení zodpovědného hraní musí být samostatné a opatrné." },
          { role: "user", content: JSON.stringify({ title: candidate.title, source_url: candidate.url, published_at: candidate.published_at, text: (candidate.content_text ?? "").slice(0, 7000) }) },
        ],
      }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!response.ok) throw new Error(`AI API HTTP ${response.status}: ${(await response.text()).slice(0, 500)}`);
    const data: any = await response.json();
    const raw = data.choices?.[0]?.message?.content;
    if (typeof raw !== "string") throw new Error("AI API nevrátila analyzovatelný obsah.");
    let analysis: Record<string, unknown>;
    try { analysis = JSON.parse(raw); } catch { throw new Error(`AI API vrátila neplatný JSON pro kandidáta ${candidate.id}.`); }
    const classes = ["confirmed_launch", "announced_future", "existing_feature", "older_product", "unverified_candidate", "irrelevant"];
    const classification = classes.includes(String(analysis.classification)) ? String(analysis.classification) : "unverified_candidate";
    const numericScore = typeof analysis.score === "number" && Number.isFinite(analysis.score) ? Math.min(100, Math.max(0, Math.round(analysis.score))) : null;
    const update = await db.from("innovation_candidates").update({
      category: typeof analysis.category === "string" ? analysis.category.slice(0, 100) : candidate.category,
      classification,
      classification_reason: "AI analýza založená na textu a URL uvedeného zdroje; před publikací ověřit.",
      ai_analysis: { ...analysis, score: numericScore, verification_status: classification, source_url: candidate.url, model },
    }).eq("id", candidate.id);
    if (update.error) throw update.error;
    if (classification !== "irrelevant" && String(analysis.company_type ?? "").toLowerCase().includes("startup") && typeof analysis.company === "string" && analysis.company.trim()) {
      const startup = await db.from("startup_candidates").insert({
        name: analysis.company.trim().slice(0, 200),
        source_url: candidate.url,
        website: null,
        market: typeof analysis.market === "string" ? analysis.market.slice(0, 100) : null,
        relevance_reason: `Kandidát odvozený z tohoto zdroje, čeká na ruční ověření: ${String(analysis.summary ?? "").slice(0, 800)}`,
        review_status: "candidate",
      });
      if (startup.error && startup.error.code !== "23505") throw startup.error;
    }
    analyzed += 1;
  }
  console.log(`Analyzováno ${analyzed} kandidátů. AI zapnuta: ${Boolean(apiUrl && apiKey && model)}.`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
