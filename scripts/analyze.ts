import { getAdminClient } from "./shared";
import { assess, companyOptions, concreteUrl, infer, modelName, type Candidate, type Company } from "./local-analysis";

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
  if (assessment.analysis.summary_quality !== "generated") throw new Error("Model nevrátil české shrnutí.");
  console.log(JSON.stringify({ mode, model: modelName, inference: "ok", synthetic: true, assessment }, null, 2));
}

async function main() {
  if (mode === "smoke") return smoke();
  if (mode !== "preview" && mode !== "publish") throw new Error("Neplatný režim AI.");
  const db = getAdminClient();
  const [result, refreshResult, companyResult, categoryResult] = await Promise.all([
    db.from("innovation_candidates").select("id,title,url,content_text,published_at,company_id,category,source_id,sources!inner(is_active,permitted)").eq("triage_status", "pending").in("local_analysis_state", ["queued","exception"]).eq("sources.is_active",true).eq("sources.permitted",true).is("reviewed_at", null).not("source_id","is",null).order("discovered_at", { ascending: true }).limit(batch),
    db.from("innovation_candidates").select("id,title,url,content_text,published_at,company_id,category,source_id,sources!inner(is_active,permitted)").eq("triage_status","promoted").eq("local_analysis_state","published").eq("sources.is_active",true).eq("sources.permitted",true).or(`ai_analysis->>language.is.null,and(ai_analysis->>summary_quality.eq.unavailable,local_analyzed_at.lt.${new Date(Date.now()-86400000).toISOString()})`).order("local_analyzed_at",{ascending:true}).limit(batch),
    db.from("companies").select("id,name,company_type").eq("is_active", true).limit(1000),
    db.from("innovation_categories").select("name"),
  ]);
  if (result.error || refreshResult.error || companyResult.error || categoryResult.error) throw new Error("Načtení fronty nebo katalogu selhalo: " + (result.error?.message ?? refreshResult.error?.message ?? companyResult.error?.message ?? categoryResult.error?.message));
  const catalog = companyResult.data as Company[];
  const categories = categoryResult.data.map(c => c.name);
  let published = 0, incompleteSummaries = 0, failures = 0, skipped = 0;
  const selected=[...result.data,...refreshResult.data].filter(candidate=>!!concreteUrl(candidate.url)).slice(0,batch);
  for (const candidate of selected) {
    // Embedded relationship shape may be either an object or an array.
    const relation = candidate.sources as unknown;
    const source = (Array.isArray(relation) ? relation[0] : relation) as {is_active:boolean;permitted:boolean} | null;
    if (!source?.is_active || !source.permitted) { skipped++; continue; }
    try {
      const options = companyOptions(candidate, catalog);
      const raw = await infer(candidate, options, categories);
      const decision = assess(raw, candidate, options, categories);
      if (!decision.publish) { skipped++; continue; }
      if (decision.analysis.summary_quality !== "generated") incompleteSummaries++;
      if (mode === "preview") {
        console.log(JSON.stringify({candidateId:candidate.id,wouldPublish:true,score:decision.analysis.score,summaryQuality:decision.analysis.summary_quality}));
      } else {
        const saved=await db.rpc("market_radar_publish_local_candidate",{p_candidate_id:candidate.id,p_company_id:decision.companyId,p_analysis:decision.analysis});
        if(saved.error) throw new Error(saved.error.message);
      }
      published++;
    } catch (error) {
      // Keep operational failures queued; a single failed candidate cannot prevent the others from running.
      console.error("Selhala analýza kandidáta", candidate.id, error instanceof Error ? error.message.split("\n")[0].slice(0, 250) : "neznámá chyba");
      failures++;
    }
  }
  console.log(JSON.stringify({ mode, model: modelName, selected: selected.length, publishedOrProposed: published, incompleteSummaries, failures, skipped }, null, 2));
  if (failures) process.exitCode = 1;
}
main().catch(error => { console.error(error instanceof Error ? error.message.split("\n")[0] : "Lokální analýza selhala."); process.exitCode = 1; });
