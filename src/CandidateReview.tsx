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
  triage_status: "pending" | "accepted" | "rejected" | "promoted";
  ai_analysis: Record<string, any> | null;
  relevance_score: number | null;
  relevance_reason: string | null;
  is_interesting: boolean;
  companies: { name: string; company_type: string } | null;
  sources: { name: string; url: string } | null;
};

type Dimension = { score: string; rationale: string; uncertainty: string };
type ReviewDraft = {
  category: string;
  classification: string;
  relevanceReason: string;
  productImageUrl: string;
  productImageSourceUrl: string;
  productImageAttribution: string;
  productImageLicense: string;
  imageUsageConfirmed: boolean;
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
  const image = Array.isArray(candidate.ai_analysis?.product_images) ? candidate.ai_analysis?.product_images[0] : null;
  return {
    category: candidate.category ?? "",
    classification: candidate.classification,
    relevanceReason: candidate.relevance_reason ?? "",
    productImageUrl: candidate.ai_analysis?.product_image_url ?? image?.url ?? "",
    productImageSourceUrl: candidate.ai_analysis?.product_image_source_url ?? image?.source_url ?? "",
    productImageAttribution: candidate.ai_analysis?.product_image_attribution ?? image?.attribution ?? "",
    productImageLicense: candidate.ai_analysis?.product_image_license ?? image?.license ?? "",
    imageUsageConfirmed: candidate.ai_analysis?.product_image_usage_confirmed === true || image?.usage_confirmed === true,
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

function isAuthorized(user: User | null) {
  const role = user?.app_metadata?.role;
  return role === "analyst" || role === "admin";
}

function safeHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : "";
  } catch {
    return "";
  }
}

export function CandidateReview({ user, onPublished }: { user: User | null; onPublished: () => void }) {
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

  const load = async () => {
    if (!supabase || !isAuthorized(user)) return;
    setLoading(true);
    setError("");
    const [candidateResult, categoryResult] = await Promise.all([
      supabase.from("innovation_candidates")
        .select("id,title,url,content_text,published_at,discovered_at,category,classification,classification_reason,triage_status,ai_analysis,relevance_score,relevance_reason,is_interesting,companies(name,company_type),sources(name,url)")
        .in("triage_status", ["pending", "accepted", "rejected"])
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

  useEffect(() => { void load(); }, [user?.id, user?.app_metadata?.role]);

  const pendingCount = useMemo(() => candidates.filter((candidate) => candidate.triage_status === "pending").length, [candidates]);
  const visible = useMemo(() => candidates.filter((candidate) =>
    (!companyFilter || candidate.companies?.name === companyFilter)
    && (!categoryFilter || candidate.category === categoryFilter)
    && (!sinceFilter || candidate.discovered_at.slice(0, 10) >= sinceFilter)
    && (!relevanceFilter || (candidate.relevance_score ?? -1) >= Number(relevanceFilter))
    && (statusFilter === "all" || candidate.triage_status === statusFilter),
  ), [candidates, companyFilter, categoryFilter, sinceFilter, relevanceFilter, statusFilter]);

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

  const setStatus = async (candidate: Candidate, status: "accepted" | "rejected") => {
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
    }).eq("id", candidate.id);
    if (result.error) {
      setError(result.error.message);
    } else {
      setNotice(status === "accepted" ? "Kandidát schválen. Po ověření lze publikovat." : "Kandidát zamítnut.");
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
    if (draft.imageUsageConfirmed && (!safeHttpUrl(draft.productImageUrl) || !safeHttpUrl(draft.productImageSourceUrl) || !draft.productImageLicense.trim())) {
      setError("Pro zobrazení obrázku potvrďte oprávnění a uveďte bezpečnou URL obrázku, jeho zdroj a licenci/oprávnění.");
      return false;
    }
    const oldAnalysis = candidate.ai_analysis ?? {};
    const result = await supabase.from("innovation_candidates").update({
      category: draft.category || null,
      classification: draft.classification,
      relevance_score: score ?? candidate.relevance_score,
      relevance_reason: draft.relevanceReason.trim() || null,
      ai_analysis: {
        ...oldAnalysis,
        product_image_url: draft.productImageUrl.trim() || null,
        product_image_source_url: draft.productImageSourceUrl.trim() || null,
        product_image_attribution: draft.productImageAttribution.trim() || null,
        product_image_license: draft.productImageLicense.trim() || null,
        product_image_usage_confirmed: draft.imageUsageConfirmed,
        product_images: draft.imageUsageConfirmed ? [{
          url: draft.productImageUrl.trim(),
          source_url: draft.productImageSourceUrl.trim(),
          attribution: draft.productImageAttribution.trim() || null,
          license: draft.productImageLicense.trim(),
          usage_confirmed: true,
        }] : [],
        ...(score === null ? {} : {
          score,
          score_type: "manual",
          score_breakdown: Object.fromEntries(dimensions.map(({ key }) => {
            const item = draft.dimensions[key];
            return [key, { score: Number(item.score), rationale: item.rationale.trim(), uncertainty: item.uncertainty.trim() }];
          })),
        }),
      },
    }).eq("id", candidate.id);
    if (result.error) {
      setError(result.error.message);
      return false;
    }
    setNotice(score === null ? "Úpravy uloženy bez změny dosavadního skóre." : `Úpravy uloženy · relevance ${score}/100.`);
    await load();
    return true;
  };

  const toggleInteresting = async (candidate: Candidate) => {
    if (!supabase) return;
    const result = await supabase.from("innovation_candidates").update({ is_interesting: !candidate.is_interesting }).eq("id", candidate.id);
    if (result.error) setError(result.error.message);
    else await load();
  };

  const publish = async (candidate: Candidate) => {
    if (!supabase) return;
    setBusy(candidate.id);
    setError("");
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
  if (!isAuthorized(user)) return <div className="page-enter"><div className="page-heading compact"><div><div className="eyebrow"><span className="eyebrow-dot" /> KONTROLA SIGNÁLŮ</div><h1>Nově nalezené inovace – k ověření</h1></div></div><div className="demo-banner"><LockKeyhole size={17} /> Účet {user.email ?? ""} nemá roli analyst ani admin. Přístup musí přidělit správce v Supabase Auth.</div></div>;

  return <div className="page-enter">
    <div className="page-heading compact"><div><div className="eyebrow"><span className="eyebrow-dot" /> KONTROLA SIGNÁLŮ</div><h1>Nově nalezené inovace – k ověření</h1><p className="page-subtitle">Neověřené výsledky monitoringu. Publikace vyžaduje kontrolu zdroje, klasifikaci a schválení.</p></div><span className="soft-badge">{pendingCount} čeká na kontrolu</span></div>
    <div className="candidate-filter panel">
      <label>Společnost<select value={companyFilter} onChange={(event) => setCompanyFilter(event.target.value)}><option value="">Všechny</option>{companies.map((name) => <option key={name}>{name}</option>)}</select></label>
      <label>Kategorie<select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="">Všechny</option>{categories.map((name) => <option key={name}>{name}</option>)}</select></label>
      <label>Nalezeno od<input type="date" value={sinceFilter} onChange={(event) => setSinceFilter(event.target.value)} /></label>
      <label>Min. relevance<input type="number" min="0" max="100" placeholder="bez filtru" value={relevanceFilter} onChange={(event) => setRelevanceFilter(event.target.value)} /></label>
      <label>Stav<select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="pending">Čeká na kontrolu</option><option value="accepted">Schválené</option><option value="rejected">Zamítnuté</option><option value="all">Vše</option></select></label>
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
            <div className="candidate-topline"><span className={cn("candidate-state", `candidate-state-${candidate.triage_status}`)}>{candidate.triage_status === "pending" ? "Čeká na kontrolu" : candidate.triage_status === "accepted" ? "Schváleno" : "Zamítnuto"}</span><span>{candidate.companies?.company_type ?? "Nezařazeno"}</span></div>
            <h2>{candidate.title}</h2>
            <p>{analysis.summary || candidate.content_text || "Monitoring uložil název a původní odkaz; obsah článku nebyl dostupný."}</p>
            <div className="candidate-meta"><span>{candidate.companies?.name ?? "Společnost neurčena"}</span><span>·</span><span>{candidate.category ?? "Bez kategorie"}</span><span>·</span><span>Publikováno {candidate.published_at ? formatDate(candidate.published_at) : "neuvedeno"}</span><span>·</span><span>Nalezeno {formatDate(candidate.discovered_at)}</span></div>
            <div className="candidate-meta"><span>{candidate.relevance_score === null ? "Zatím nevyhodnoceno" : `Relevance ${candidate.relevance_score}/100`}</span><span>·</span><span>{candidate.classification_reason ?? "Shoda s produktovým slovníkem; vyžaduje lidské ověření."}</span></div>
            <div className="candidate-links">{candidate.sources?.name && <span>{candidate.sources.name}</span>}{safeHttpUrl(candidate.url) && <a href={safeHttpUrl(candidate.url)} target="_blank" rel="noreferrer">Otevřít původní článek <ExternalLink size={12} /></a>}{candidate.sources?.url && safeHttpUrl(candidate.sources.url) && candidate.sources.url !== candidate.url && <a href={safeHttpUrl(candidate.sources.url)} target="_blank" rel="noreferrer">Otevřít zdroj <ExternalLink size={12} /></a>}</div>
          </div>
          <div className="candidate-actions"><button className={cn("icon-btn", candidate.is_interesting && "candidate-liked")} aria-label={candidate.is_interesting ? "Odebrat označení zajímavé" : "Označit jako zajímavé"} onClick={() => void toggleInteresting(candidate)}><Heart size={16} fill={candidate.is_interesting ? "currentColor" : "none"} /></button><button className="btn-secondary compact-btn" onClick={() => { setExpanded(expandedRow ? null : candidate.id); if (!drafts[candidate.id]) setDrafts((old) => ({ ...old, [candidate.id]: getDraft(candidate) })); }}>{expandedRow ? "Skrýt detail" : "Detail a úprava"}</button></div>
        </div>
        {expandedRow && <div className="candidate-review">
          <div className="candidate-review-grid"><label className="form-field"><span>Produktová kategorie</span><select value={draft.category} onChange={(event) => updateDraft(candidate, { category: event.target.value })}><option value="">Nezařazeno</option>{categories.map((name) => <option key={name}>{name}</option>)}</select></label><label className="form-field"><span>Klasifikace ověření</span><select value={draft.classification} onChange={(event) => updateDraft(candidate, { classification: event.target.value })}>{classifications.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label></div>
          <label className="form-field"><span>Důvod relevance / poznámka k ověření</span><textarea rows={2} value={draft.relevanceReason} onChange={(event) => updateDraft(candidate, { relevanceReason: event.target.value })} placeholder="Uveďte oporu ve zdroji nebo nejistotu." /></label>
          <div className="candidate-review-grid"><label className="form-field"><span>Produktový obrázek (volitelné)</span><input type="url" placeholder="https://…" value={draft.productImageUrl} onChange={(event) => updateDraft(candidate, { productImageUrl: event.target.value })} /></label><label className="form-field"><span>Zdroj obrázku</span><input type="url" placeholder="Odkaz na stránku s obrázkem" value={draft.productImageSourceUrl} onChange={(event) => updateDraft(candidate, { productImageSourceUrl: event.target.value })} /></label><label className="form-field"><span>Autor / atribuce</span><input value={draft.productImageAttribution} onChange={(event) => updateDraft(candidate, { productImageAttribution: event.target.value })} /></label><label className="form-field"><span>Licence / oprávnění k použití</span><input value={draft.productImageLicense} onChange={(event) => updateDraft(candidate, { productImageLicense: event.target.value })} /></label></div><label className="candidate-permission"><input type="checkbox" checked={draft.imageUsageConfirmed} onChange={(event) => updateDraft(candidate, { imageUsageConfirmed: event.target.checked })} /> Mám ověřené oprávnění zobrazit tento obrázek.</label>
          <h3 className="candidate-score-heading">Hodnocení relevance · vážené skóre {score === null ? "zatím nevyhodnoceno" : `${score}/100`}</h3>
          <div className="candidate-score-grid">{dimensions.map((dimension) => <label className="score-dimension" key={dimension.key}><span>{dimension.label} <b>{dimension.weight} %</b></span><input aria-label={`${dimension.label} skóre`} type="number" min="0" max="100" placeholder="—" value={draft.dimensions[dimension.key].score} onChange={(event) => updateDraft(candidate, { dimensions: { ...draft.dimensions, [dimension.key]: { ...draft.dimensions[dimension.key], score: event.target.value } } })} /><textarea aria-label={`${dimension.label} zdůvodnění`} rows={2} placeholder="Zdůvodnění" value={draft.dimensions[dimension.key].rationale} onChange={(event) => updateDraft(candidate, { dimensions: { ...draft.dimensions, [dimension.key]: { ...draft.dimensions[dimension.key], rationale: event.target.value } } })} /><input aria-label={`${dimension.label} nejistota`} placeholder="Nejistota (volitelné)" value={draft.dimensions[dimension.key].uncertainty} onChange={(event) => updateDraft(candidate, { dimensions: { ...draft.dimensions, [dimension.key]: { ...draft.dimensions[dimension.key], uncertainty: event.target.value } } })} /></label>)}</div>
          <p className="candidate-rg-note"><ShieldCheck size={14} /> Zodpovědné hraní se posuzuje samostatně, není součástí váženého skóre.</p>
          <div className="candidate-review-actions"><button className="btn-secondary compact-btn" disabled={busy === candidate.id} onClick={() => void saveReview(candidate)}><Save size={14} /> Uložit úpravy</button>{candidate.triage_status !== "accepted" && <button className="btn-secondary compact-btn" disabled={busy === candidate.id} onClick={() => void setStatus(candidate, "accepted")}><Check size={14} /> Schválit</button>}{candidate.triage_status !== "rejected" && <button className="btn-secondary compact-btn" disabled={busy === candidate.id} onClick={() => void setStatus(candidate, "rejected")}><X size={14} /> Zamítnout</button>}{candidate.triage_status === "accepted" && <button className="btn-primary compact-btn" disabled={busy === candidate.id || draft.classification === "unverified_candidate" || draft.classification === "irrelevant"} onClick={() => void publish(candidate)}><ShieldCheck size={14} /> {busy === candidate.id ? "Publikuji…" : "Publikovat ověřenou inovaci"}</button>}</div>
        </div>}
      </article>;
    })}</div>
  </div>;
}
