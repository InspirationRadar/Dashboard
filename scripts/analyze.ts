import { getAdminClient } from "./shared";
import { assess, companyOptions, infer, modelName, type Candidate, type Company } from "./local-analysis";

const mode = process.env.MARKET_RADAR_AI_MODE ?? "smoke";
const batch = Math.max(1, Math.min(20, Number.parseInt(process.env.MARKET_RADAR_AI_BATCH ?? "5", 10) || 5));

async function smoke() {
  const candidate: Candidate = {
    id: "smoke", title: "Testovací firma uvedla novou komunitní funkci",
    content_text: "Testovací firma uvedla v pondělí novou bezplatnou funkci pro sdílení sportovních tipů mezi přáteli. Uživatelé si mohou vytvořit soukromou skupinu, nezávislou na sázkách. Příklad je syntetický.",
    url: "https://example.invalid/news/community", company_id: "smoke", published_at: new Date().toISOString(),
  };
  const companies = [{ id: "smoke", name: "Testovací firma", company_type: "Startup" }];
  const categories = ["Komunita", "Soutěže", "Zodpovědné hraní"];
  const raw = await infer(candidate, companies, categories);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Model nevrátil JSON objekt.");
  const assessment = assess(raw, candidate, companies, categories);
  if (!assessment.analysis.summary) throw new Error("Model nevrátil české shrnutí.");
  console.log(JSON.stringify({ mode, model: modelName, inference: "ok", synthetic: true, assessment }, null, 2));
}

async function main() {
  if (mode === "smoke") return smoke();
  if (mode !== "preview" && mode !== "publish") throw new Error("Neplatný režim AI.");
  const db = getAdminClient();
  const [result, companyResult, categoryResult] = await Promise.all([
    db.from("innovation_candidates").select("id,title,url,content_text,published_at,company_id,source_id,sources(is_active,permitted)").eq("triage_status", "pending").eq("local_analysis_state", "queued").is("ai_analysis", null).is("reviewed_at", null).not("source_id","is",null).order("discovered_at", { ascending: true }).limit(batch),
    db.from("companies").select("id,name,company_type").eq("is_active", true).limit(1000),
    db.from("innovation_categories").select("name"),
  ]);
  if (result.error || companyResult.error || categoryResult.error) throw new Error("Načtení fronty nebo katalogu selhalo: " + (result.error?.message ?? companyResult.error?.message ?? categoryResult.error?.message));
  const catalog = companyResult.data as Company[];
  const categories = categoryResult.data.map(c => c.name);
  let published = 0, exceptions = 0, failures = 0, skipped = 0;
  for (const candidate of result.data) {
    // Embedded relationship shape may be either an object or an array.
    const relation = candidate.sources as unknown;
    const source = (Array.isArray(relation) ? relation[0] : relation) as {is_active:boolean;permitted:boolean} | null;
    if (!source?.is_active || !source.permitted) { skipped++; continue; }
    try {
      const options = companyOptions(candidate, catalog);
      const raw = await infer(candidate, options, categories);
      const decision = assess(raw, candidate, options, categories);
      if (mode === "preview") {
        console.log(JSON.stringify({ candidateId: candidate.id, wouldPublish: decision.publish, score: decision.analysis.score, reason: decision.reason }));
        if (decision.publish) published++; else exceptions++;
        continue;
      }
      if (decision.publish && decision.companyId) {
        const saved = await db.rpc("market_radar_publish_local_candidate", { p_candidate_id: candidate.id, p_company_id: decision.companyId, p_analysis: decision.analysis });
        if (saved.error) throw new Error(saved.error.message);
        published++;
      } else {
        const saved = await db.from("innovation_candidates").update({
          local_analysis_state: "exception", local_analyzed_at: new Date().toISOString(), classification: decision.analysis.classification,
          classification_reason: decision.reason, category: decision.analysis.category, ai_analysis: decision.analysis,
          relevance_reason: decision.reason,
        }).eq("id", candidate.id).eq("triage_status", "pending").eq("local_analysis_state", "queued").is("ai_analysis", null).is("reviewed_at",null);
        if (saved.error) throw new Error(saved.error.message);
        exceptions++;
      }
    } catch (error) {
      // Keep operational failures queued; a single failed candidate cannot prevent the others from running.
      console.error("Selhala analýza kandidáta", candidate.id, error instanceof Error ? error.message.split("\n")[0].slice(0, 250) : "neznámá chyba");
      failures++;
    }
  }
  console.log(JSON.stringify({ mode, model: modelName, selected: result.data.length, publishedOrProposed: published, exceptions, failures, skipped }, null, 2));
  if (failures) process.exitCode = 1;
}
main().catch(error => { console.error(error instanceof Error ? error.message.split("\n")[0] : "Lokální analýza selhala."); process.exitCode = 1; });
