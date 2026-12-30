import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { Check, ExternalLink, Heart, LockKeyhole, Save, ShieldCheck, X } from "lucide-react";
import { supabase } from "./lib/supabase";
import { cn, formatDate } from "./lib/utils";
import { calculateWeightedRelevance, relevanceDimensions } from "./lib/scoring";

type Candidate = {
  id: string;
  title: string;
  url: string;
  content_text: string | null;
  published_at: string | null;
  discovered_at: string;
  category: string | null;
  classification: string;
  classification_reason: string | null;
  triage_status: "pending" | "accepted" | "rejected" | "promoted" | "deferred" | "duplicate";
  ai_analysis: Record<string, any> | null;
  relevance_score: number | null;
  relevance_reason: string | null;
  is_interesting: boolean;
  companies: { name: string; company_type: string } | null;
  sources: { name: string; url: string } | null;
};

type Dimension = { score: string; rationale: string; uncertainty: string };
type DraftImage = { url: string; source_url: string; attribution: string; license: string; usage_confirmed: boolean };
const emptyImage = (): DraftImage => ({url:"",source_url:"",attribution:"",license:"",usage_confirmed:false});
type ReviewDraft = {
  title: string;
  sourceUrl: string;
  summary: string;
  description: string;
  howItWorks: string;
  originality: string;
  userBenefit: string;
  tipsportFit: string;
  responsibleImpact: string;
  category: string;
  classification: string;
  relevanceReason: string;
  images: DraftImage[];
  dimensions: Record<string, Dimension>;
};

const dimensions = relevanceDimensions;
const classifications = [
  ["unverified_candidate", "Neověřený kandidát"],
  ["confirmed_launch", "Potvrzená novinka"],
  ["announced_future", "Ohlášená budoucí funkce"],
  ["existing_feature", "Existující funkce"],
  ["older_product", "Starší produkt"],
  ["irrelevant", "Nerelevantní"],
];
function getDraft(candidate: Candidate): ReviewDraft {
  const saved = candidate.ai_analysis?.score_breakdown ?? {};
  const analysis = candidate.ai_analysis ?? {};
  const images: DraftImage[] = Array.isArray(analysis.product_images) && analysis.product_images.length
    ? analysis.product_images.filter((image: any) => image && typeof image === "object").map((image: any) => ({
      url: typeof image.url === "string" ? image.url : "",
      source_url: typeof image.source_url === "string" ? image.source_url : "",
      attribution: typeof image.attribution === "string" ? image.attribution : "",
      license: typeof image.license === "string" ? image.license : "",
      usage_confirmed: image.usage_confirmed === true,
    })) : analysis.product_image_url ? [{
      url: analysis.product_image_url, source_url: analysis.product_image_source_url ?? "",
      attribution: analysis.product_image_attribution ?? "", license: analysis.product_image_license ?? "",
      usage_confirmed: analysis.product_image_usage_confirmed === true,
    }] : [];
  return {
    title: candidate.title,
    sourceUrl: candidate.url,
    summary: candidate.ai_analysis?.summary ?? "",
    description: candidate.ai_analysis?.description ?? candidate.content_text ?? "",
    howItWorks: candidate.ai_analysis?.how_it_works ?? "",
    originality: candidate.ai_analysis?.what_is_original ?? "",
    userBenefit: candidate.ai_analysis?.user_benefit ?? "",
    tipsportFit: candidate.ai_analysis?.tipsport_fit ?? "",
    responsibleImpact: candidate.ai_analysis?.responsible_gambling_impact ?? "not_assessed",
    category: candidate.category ?? "",
    classification: candidate.classification,
    relevanceReason: candidate.relevance_reason ?? "",
    images,
    dimensions: Object.fromEntries(dimensions.map(({ key }) => {
      const value = saved[key] ?? {};
      return [key, {
        score: value.score == null ? "" : String(value.score),
        rationale: typeof value.rationale === "string" ? value.rationale : "",
        uncertainty: typeof value.uncertainty === "string" ? value.uncertainty : "",
      }];
    })) as ReviewDraft["dimensions"],
  };
}

function getOverallScore(items: Record<string, Dimension>) {
  return calculateWeightedRelevance(Object.fromEntries(dimensions.map(({ key }) => [key, items[key]?.score])));
}

function safeHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : "";
  } catch {
    return "";
  }
}

export function CandidateReview({ user, role, onPublished }: { user: User | null; role?: string; onPublished: () => void }) {
  const authorized = !!user && (role === "admin" || role === "analyst");
  const canPublish = role === "admin";
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [companies, setCompanies] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, ReviewDraft>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [companyFilter, setCompanyFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [sinceFilter, setSinceFilter] = useState("");
  const [relevanceFilter, setRelevanceFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("pending");
  const [sourceFilter,setSourceFilter]=useState("");

  const load = async () => {
    if (!supabase || !authorized) return;
    setLoading(true);
    setError("");
    const [candidateResult, categoryResult] = await Promise.all([
      supabase.from("innovation_candidates")
        .select("id,title,url,content_text,published_at,discovered_at,category,classification,classification_reason,triage_status,ai_analysis,relevance_score,relevance_reason,is_interesting,companies(name,company_type),sources(name,url)")
        .in("triage_status", ["pending", "accepted", "rejected", "deferred", "duplicate"])
        .order("discovered_at", { ascending: false })
        .limit(500),
      supabase.from("innovation_categories").select("name").order("name"),
    ]);
    if (candidateResult.error || categoryResult.error) {
      const message = [candidateResult.error?.message, categoryResult.error?.message].filter(Boolean).join("; ");
      setError(message);
      console.error("Candidate review query failed:", message);
    } else {
      const rows = (candidateResult.data ?? []) as unknown as Candidate[];
      setCandidates(rows);
      setCategories((categoryResult.data ?? []).map((item) => item.name));
      setCompanies([...new Set(rows.map((item) => item.companies?.name).filter((name): name is string => Boolean(name)))].sort());
    }
    setLoading(false);
  };

  useEffect(() => { void load(); }, [authorized]);

  const pendingCount = useMemo(() => candidates.filter((candidate) => candidate.triage_status === "pending").length, [candidates]);
  const visible = useMemo(() => candidates.filter((candidate) =>
    (!companyFilter || candidate.companies?.name === companyFilter)
    && (!categoryFilter || candidate.category === categoryFilter)
    && (!sourceFilter || candidate.sources?.name === sourceFilter)
    && (!sinceFilter || candidate.discovered_at.slice(0, 10) >= sinceFilter)
    && (!relevanceFilter || (candidate.relevance_score ?? -1) >= Number(relevanceFilter))
    && (statusFilter === "all" || candidate.triage_status === statusFilter),
  ), [candidates, companyFilter, categoryFilter, sourceFilter, sinceFilter, relevanceFilter, statusFilter]);
  const sources = useMemo(() => [...new Set(candidates.map((candidate)=>candidate.sources?.name).filter((name): name is string=>Boolean(name)))].sort(),[candidates]);

  const signIn = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase) return;
    setAuthBusy(true);
    setAuthError("");
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) setAuthError(signInError.message);
    setAuthBusy(false);
  };

  const updateDraft = (candidate: Candidate, update: Partial<ReviewDraft>) => {
    setDrafts((existing) => ({
      ...existing,
      [candidate.id]: { ...(existing[candidate.id] ?? getDraft(candidate)), ...update },
    }));
  };

  const setStatus = async (candidate: Candidate, status: "accepted" | "rejected" | "deferred" | "duplicate") => {
    if (!supabase || !user) return;
    const draft = drafts[candidate.id] ?? getDraft(candidate);
    if (status === "accepted" && (!draft.classification || draft.classification === "unverified_candidate" || draft.classification === "irrelevant")) {
      setError("Před schválením vyberte ověřený typ novinky.");
      return;
    }
    setBusy(candidate.id);
    setError("");
    if (status === "accepted" && !(await saveReview(candidate))) {
      setBusy(null);
      return;
    }
    const result = await supabase.from("innovation_candidates").update({
      triage_status: status,
      category: draft.category || null,
      classification: draft.classification,
      classification_reason: candidate.classification_reason,
    }).eq("id", candidate.id).select("id").single();
    if (result.error) {
      setError(result.error.message);
    } else {
      setNotice(status === "accepted" ? "Kandidát schválen. Po ověření lze publikovat." : status === "rejected" ? "Kandidát zamítnut." : status === "deferred" ? "Kandidát byl odložen." : "Kandidát byl označen jako duplicita.");
      await load();
    }
    setBusy(null);
  };

  const saveReview = async (candidate: Candidate): Promise<boolean> => {
    if (!supabase) return false;
    const draft = drafts[candidate.id] ?? getDraft(candidate);
    const score = getOverallScore(draft.dimensions);
    if (score === null && dimensions.some(({ key }) => draft.dimensions[key].score !== "")) {
      setError("Vyplňte dílčí skóre všech pěti kritérií hodnotou 0–100, nebo všechna pole skóre vymažte.");
      return false;
    }
    if (draft.images.some(image => image.usage_confirmed && (!safeHttpUrl(image.url) || !safeHttpUrl(image.source_url) || !image.license.trim()))) {
      setError("U každého schváleného obrázku uveďte platnou URL, konkrétní zdroj a licenci/oprávnění.");
      return false;
    }
    const images = draft.images.filter(image => image.url.trim() || image.source_url.trim() || image.license.trim() || image.attribution.trim()).map(image => ({
      ...image, url: image.url.trim(), source_url: image.source_url.trim(), attribution: image.attribution.trim(), license: image.license.trim(),
    }));
    const primary = images.find(image => image.usage_confirmed);
    if (!safeHttpUrl(draft.sourceUrl) || !draft.title.trim()) {
      setError("Před publikací je nutný název a konkrétní platná HTTP(S) URL původního zdroje.");
      return false;
    }
    const oldAnalysis = candidate.ai_analysis ?? {};
    const result = await supabase.from("innovation_candidates").update({
      title: draft.title.trim(),
      url: safeHttpUrl(draft.sourceUrl),
      category: draft.category || null,
      classification: draft.classification,
      relevance_score: score,
      relevance_reason: draft.relevanceReason.trim() || null,
      ai_analysis: {
        ...oldAnalysis,
        summary: draft.summary.trim(),
        description: draft.description.trim(),
        how_it_works: draft.howItWorks.trim(),
        what_is_original: draft.originality.trim(),
        user_benefit: draft.userBenefit.trim(),
        tipsport_fit: draft.tipsportFit.trim(),
        responsible_gambling_impact: draft.responsibleImpact,
        product_image_url: primary?.url ?? null,
        product_image_source_url: primary?.source_url ?? null,
        product_image_attribution: primary?.attribution ?? null,
        product_image_license: primary?.license ?? null,
        product_image_usage_confirmed: Boolean(primary),
        product_images: images,
        ...(score === null ? { score: null, score_type: null, score_breakdown: null } : {
          score,
          score_type: "manual",
          score_breakdown: Object.fromEntries(dimensions.map(({ key }) => {
            const item = draft.dimensions[key];
            return [key, { score: Number(item.score), rationale: item.rationale.trim(), uncertainty: item.uncertainty.trim() }];
          })),
        }),
      },
    }).eq("id", candidate.id).select("id").single();
    if (result.error) {
      setError(result.error.message);
      return false;
    }
    setNotice(score === null ? "Úpravy uloženy bez vyplněného skóre." : `Úpravy uloženy · relevance ${score}/100.`);
    await load();
    return true;
  };

  const toggleInteresting = async (candidate: Candidate) => {
    if (!supabase) return;
    const result = await supabase.from("innovation_candidates").update({ is_interesting: !candidate.is_interesting }).eq("id", candidate.id).select("id").single();
    if (result.error) setError(result.error.message);
    else await load();
  };

  const publish = async (candidate: Candidate) => {
    if (!supabase || !canPublish) return;
    const draft = drafts[candidate.id] ?? getDraft(candidate);
    const approvedImages = draft.images.filter(image => image.usage_confirmed);
    if (approvedImages.length && !window.confirm("Potvrzujete, že jste ověřili zdroj a oprávnění ke všem " + approvedImages.length + " schváleným obrázkům?")) return;
    setBusy(candidate.id);
    setError("");
    if (!(await saveReview(candidate))) { setBusy(null); return; }
    const { error: publishError } = await supabase.rpc("publish_innovation_candidate", { candidate_id: candidate.id });
    if (publishError) setError(publishError.message);
    else {
      setNotice("Ověřená inovace byla publikována.");
      setExpanded(null);
      await load();
      onPublished();
    }
    setBusy(null);
  };

  if (!supabase) return <div className="page-enter"><div className="page-heading compact"><div><div className="eyebrow"><span className="eyebrow-dot" /> KONTROLA SIGNÁLŮ</div><h1>Nově nalezené inovace – k ověření</h1></div></div><div className="demo-banner">Pro přihlášení a načtení kandidátů nejprve nakonfigurujte Supabase.</div></div>;
  if (!user) return <div className="page-enter"><div className="page-heading compact"><div><div className="eyebrow"><span className="eyebrow-dot" /> KONTROLA SIGNÁLŮ</div><h1>Nově nalezené inovace – k ověření</h1><p className="page-subtitle">Přihlaste se pomocí účtu, kterému správce přidělil roli analyst nebo admin.</p></div></div><form className="panel auth-card" onSubmit={(event) => void signIn(event)}><LockKeyhole size={21} /><label className="form-field"><span>E-mail</span><input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label><label className="form-field"><span>Heslo</span><input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>{authError && <p className="error-text">{authError}</p>}<button className="btn-primary" disabled={authBusy}>{authBusy ? "Přihlašuji…" : "Přihlásit"}</button></form></div>;
  if (!authorized) return <div className="page-enter"><div className="page-heading compact"><div><div className="eyebrow"><span className="eyebrow-dot" /> KONTROLA SIGNÁLŮ</div><h1>Nově nalezené inovace – k ověření</h1></div></div><div className="demo-banner"><LockKeyhole size={17} /> Účet {user.email ?? ""} nemá schválenou roli analytika nebo administrátora.</div></div>;

  return <div className="page-enter">
    <div className="page-heading compact"><div><div className="eyebrow"><span className="eyebrow-dot" /> KONTROLA SIGNÁLŮ</div><h1>Kontrola výjimek</h1><p className="page-subtitle">Nové signály čekající na AI a případy, které AI nemůže bezpečně publikovat. Výjimky lze ručně upravit, odložit nebo schválit.</p></div><span className="soft-badge">{pendingCount} čeká na kontrolu</span></div>
    <div className="candidate-filter panel">
      <label>Společnost<select value={companyFilter} onChange={(event) => setCompanyFilter(event.target.value)}><option value="">Všechny</option>{companies.map((name) => <option key={name}>{name}</option>)}</select></label>
      <label>Kategorie<select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="">Všechny</option>{categories.map((name) => <option key={name}>{name}</option>)}</select></label>
      <label>Zdroj<select value={sourceFilter} onChange={(event)=>setSourceFilter(event.target.value)}><option value="">Všechny</option>{sources.map((name)=><option key={name}>{name}</option>)}</select></label>
      <label>Nalezeno od<input type="date" value={sinceFilter} onChange={(event) => setSinceFilter(event.target.value)} /></label>
      <label>Min. relevance<input type="number" min="0" max="100" placeholder="bez filtru" value={relevanceFilter} onChange={(event) => setRelevanceFilter(event.target.value)} /></label>
      <label>Stav<select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="pending">Čeká na kontrolu</option><option value="accepted">Schválené</option><option value="rejected">Zamítnuté</option><option value="deferred">Odloženo</option><option value="duplicate">Duplicitní</option><option value="all">Vše</option></select></label>
    </div>
    {error && <div className="demo-banner candidate-error">{error}</div>}
    {notice && <div className="candidate-notice"><Check size={15} />{notice}<button onClick={() => setNotice("")} aria-label="Zavřít oznámení"><X size={14} /></button></div>}
    {loading && <div className="panel candidate-empty">Načítám kandidáty…</div>}
    {!loading && visible.length === 0 && <div className="panel candidate-empty">Žádní kandidáti neodpovídají filtrům.</div>}
    <div className="candidate-list">{visible.map((candidate) => {
      const draft = drafts[candidate.id] ?? getDraft(candidate);
      const score = getOverallScore(draft.dimensions);
      const expandedRow = expanded === candidate.id;
      const analysis = candidate.ai_analysis ?? {};
      return <article className="panel candidate-card" key={candidate.id}>
        <div className="candidate-main">
          <div className="candidate-source-mark">{candidate.companies?.name?.slice(0, 2).toUpperCase() ?? "?"}</div>
          <div className="candidate-copy">
            <div className="candidate-topline"><span className={cn("candidate-state", `candidate-state-${candidate.triage_status}`)}>{candidate.triage_status === "pending" ? "Čeká na kontrolu" : candidate.triage_status === "accepted" ? "Schváleno" : candidate.triage_status === "rejected" ? "Zamítnuto" : candidate.triage_status === "deferred" ? "Odloženo" : candidate.triage_status === "duplicate" ? "Duplicitní" : "Publikováno"}</span><span>{candidate.companies?.company_type ?? "Nezařazeno"}</span></div>
            <h2>{candidate.title}</h2>
            <p>{analysis.summary || candidate.content_text || "Monitoring uložil název a původní odkaz; obsah článku nebyl dostupný."}</p>
            <div className="candidate-meta"><span>{candidate.companies?.name ?? "Společnost neurčena"}</span><span>·</span><span>{candidate.category ?? "Bez kategorie"}</span><span>·</span><span>Publikováno {candidate.published_at ? formatDate(candidate.published_at) : "neuvedeno"}</span><span>·</span><span>Nalezeno {formatDate(candidate.discovered_at)}</span></div>
            <div className="candidate-meta"><span>{candidate.relevance_score === null ? "Zatím nevyhodnoceno" : `Relevance ${candidate.relevance_score}/100`}</span><span>·</span><span>{candidate.classification_reason ?? "Shoda s produktovým slovníkem; vyžaduje lidské ověření."}</span></div>
            <div className="candidate-links">{candidate.sources?.name && <span>{candidate.sources.name}</span>}{safeHttpUrl(candidate.url) && <a href={safeHttpUrl(candidate.url)} target="_blank" rel="noreferrer">Otevřít původní článek <ExternalLink size={12} /></a>}{candidate.sources?.url && safeHttpUrl(candidate.sources.url) && candidate.sources.url !== candidate.url && <a href={safeHttpUrl(candidate.sources.url)} target="_blank" rel="noreferrer">Otevřít zdroj <ExternalLink size={12} /></a>}</div>
          </div>
          <div className="candidate-actions"><button className={cn("icon-btn", candidate.is_interesting && "candidate-liked")} aria-label={candidate.is_interesting ? "Odebrat označení zajímavé" : "Označit jako zajímavé"} onClick={() => void toggleInteresting(candidate)}><Heart size={16} fill={candidate.is_interesting ? "currentColor" : "none"} /></button><button className="btn-secondary compact-btn" onClick={() => { setExpanded(expandedRow ? null : candidate.id); if (!drafts[candidate.id]) setDrafts((old) => ({ ...old, [candidate.id]: getDraft(candidate) })); }}>{expandedRow ? "Skrýt detail" : "Detail a úprava"}</button></div>
        </div>
        {expandedRow && <div className="candidate-review">
          <div className="candidate-review-grid">
            <label className="form-field"><span>Název inovace</span><input value={draft.title} onChange={(event)=>updateDraft(candidate,{title:event.target.value})}/></label>
            <label className="form-field"><span>Konkrétní původní zdroj (článek/produkt)</span><input type="url" value={draft.sourceUrl} onChange={(event)=>updateDraft(candidate,{sourceUrl:event.target.value})}/></label>
          </div>
          <label className="form-field"><span>Stručný souhrn</span><textarea rows={2} value={draft.summary} onChange={(event)=>updateDraft(candidate,{summary:event.target.value})}/></label>
          <label className="form-field"><span>Podrobný popis fungování</span><textarea rows={3} value={draft.description} onChange={(event)=>updateDraft(candidate,{description:event.target.value})}/></label>
          <div className="candidate-review-grid">
            <label className="form-field"><span>Jak mechanika funguje</span><textarea rows={3} value={draft.howItWorks} onChange={(event)=>updateDraft(candidate,{howItWorks:event.target.value})}/></label>
            <label className="form-field"><span>V čem je originální</span><textarea rows={3} value={draft.originality} onChange={(event)=>updateDraft(candidate,{originality:event.target.value})}/></label>
            <label className="form-field"><span>Přínos pro uživatele</span><textarea rows={3} value={draft.userBenefit} onChange={(event)=>updateDraft(candidate,{userBenefit:event.target.value})}/></label>
            <label className="form-field"><span>Potenciální využití v Tipsportu</span><textarea rows={3} value={draft.tipsportFit} onChange={(event)=>updateDraft(candidate,{tipsportFit:event.target.value})}/></label>
          </div>
          <label className="form-field"><span>Dopad na zodpovědné hraní</span><select value={draft.responsibleImpact} onChange={(event)=>updateDraft(candidate,{responsibleImpact:event.target.value})}><option value="positive">Pozitivní</option><option value="neutral">Neutrální</option><option value="review_required">Vyžaduje posouzení</option><option value="negative">Rizikový dopad</option><option value="not_assessed">Neuposuzeno</option></select></label>
          <div className="candidate-review-grid"><label className="form-field"><span>Produktová kategorie</span><select value={draft.category} onChange={(event) => updateDraft(candidate, { category: event.target.value })}><option value="">Nezařazeno</option>{categories.map((name) => <option key={name}>{name}</option>)}</select></label><label className="form-field"><span>Klasifikace ověření</span><select value={draft.classification} onChange={(event) => updateDraft(candidate, { classification: event.target.value })}>{classifications.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label></div>
          <label className="form-field"><span>Důvod relevance / poznámka k ověření</span><textarea rows={2} value={draft.relevanceReason} onChange={(event) => updateDraft(candidate, { relevanceReason: event.target.value })} placeholder="Uveďte oporu ve zdroji nebo nejistotu." /></label>
          <h3 className="candidate-score-heading">Produktové obrázky a screenshoty</h3>
          <p>Každý obrázek se zveřejní pouze s potvrzeným oprávněním a uvedeným zdrojem.</p>
          {draft.images.map((image, index) => {
            const change = (patch: Partial<DraftImage>) => updateDraft(candidate, {images: draft.images.map((row, i) => i === index ? {...row, ...patch} : row)});
            return <div key={index} className="candidate-image-editor">
              <div className="candidate-review-grid">
                <label className="form-field"><span>URL obrázku</span><input type="url" value={image.url} onChange={event => change({url:event.target.value,usage_confirmed:false})}/></label>
                <label className="form-field"><span>Zdroj obrázku</span><input type="url" value={image.source_url} onChange={event => change({source_url:event.target.value,usage_confirmed:false})}/></label>
                <label className="form-field"><span>Autor / atribuce</span><input value={image.attribution} onChange={event => change({attribution:event.target.value,usage_confirmed:false})}/></label>
                <label className="form-field"><span>Licence / oprávnění</span><input value={image.license} onChange={event => change({license:event.target.value,usage_confirmed:false})}/></label>
              </div>
              <label className="candidate-permission"><input type="checkbox" checked={image.usage_confirmed} onChange={event => change({usage_confirmed:event.target.checked})}/> Mám ověřené oprávnění zobrazit tento obrázek.</label>
              <button className="btn-secondary compact-btn" onClick={()=>updateDraft(candidate,{images:draft.images.filter((_,i)=>i!==index)})}>Odebrat obrázek</button>
            </div>;
          })}
          <button className="btn-secondary compact-btn" onClick={()=>updateDraft(candidate,{images:[...draft.images,emptyImage()]})}>+ Přidat obrázek</button>
          <h3 className="candidate-score-heading">Hodnocení relevance · vážené skóre {score === null ? "zatím nevyhodnoceno" : `${score}/100`}</h3>
          <div className="candidate-score-grid">{dimensions.map((dimension) => <label className="score-dimension" key={dimension.key}><span>{dimension.label} <b>{dimension.weight} %</b></span><input aria-label={`${dimension.label} skóre`} type="number" min="0" max="100" placeholder="—" value={draft.dimensions[dimension.key].score} onChange={(event) => updateDraft(candidate, { dimensions: { ...draft.dimensions, [dimension.key]: { ...draft.dimensions[dimension.key], score: event.target.value } } })} /><textarea aria-label={`${dimension.label} zdůvodnění`} rows={2} placeholder="Zdůvodnění" value={draft.dimensions[dimension.key].rationale} onChange={(event) => updateDraft(candidate, { dimensions: { ...draft.dimensions, [dimension.key]: { ...draft.dimensions[dimension.key], rationale: event.target.value } } })} /><input aria-label={`${dimension.label} nejistota`} placeholder="Nejistota (volitelné)" value={draft.dimensions[dimension.key].uncertainty} onChange={(event) => updateDraft(candidate, { dimensions: { ...draft.dimensions, [dimension.key]: { ...draft.dimensions[dimension.key], uncertainty: event.target.value } } })} /></label>)}</div>
          <p className="candidate-rg-note"><ShieldCheck size={14} /> Zodpovědné hraní se posuzuje samostatně, není součástí váženého skóre.</p>
          <div className="candidate-review-actions">
            <button className="btn-secondary compact-btn" disabled={busy===candidate.id} onClick={()=>void saveReview(candidate)}><Save size={14}/>Uložit úpravy</button>
            {candidate.triage_status !== "accepted" && <button className="btn-secondary compact-btn" disabled={busy===candidate.id} onClick={()=>void setStatus(candidate,"accepted")}><Check size={14}/>Schválit</button>}
            {candidate.triage_status !== "rejected" && <button className="btn-secondary compact-btn" disabled={busy===candidate.id} onClick={()=>void setStatus(candidate,"rejected")}><X size={14}/>Zamítnout</button>}
            <button className="btn-secondary compact-btn" disabled={busy===candidate.id} onClick={()=>void setStatus(candidate,"deferred")}>Odložit</button>
            <button className="btn-secondary compact-btn" disabled={busy===candidate.id} onClick={()=>void setStatus(candidate,"duplicate")}>Označit duplicitu</button>
            {canPublish && candidate.triage_status === "accepted" && <button className="btn-primary compact-btn" disabled={busy===candidate.id || draft.classification==="unverified_candidate" || draft.classification==="irrelevant"} onClick={()=>void publish(candidate)}><ShieldCheck size={14}/>{busy===candidate.id?"Publikuji…":"Upravit a publikovat"}</button>}
          </div>
        </div>}
      </article>;
    })}</div>
  </div>;
}
