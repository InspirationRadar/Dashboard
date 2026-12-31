import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  Activity, ArrowUpRight, Bell, Bookmark, Bot, Building2, CalendarDays, Check,
  ChevronDown, ChevronRight, CircleHelp, Compass, ExternalLink, FileBarChart2, Filter,
  Globe2, Heart, LayoutDashboard, Lightbulb, ListFilter, LockKeyhole, LogOut, Menu, Moon, MoreHorizontal, Plus,
  Radar, Search, Settings, ShieldCheck, Sparkles, Sun, Tag, Target, TrendingUp, Users, X,
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { brand } from "./config/brand";
import { AuthScreen, PendingAccount } from "./AuthScreen";
import { UserManagement } from "./UserManagement";
import { demoCompanies, demoInnovations } from "./data/demo";
import { supabase } from "./lib/supabase";
import type { Company, Innovation, Source } from "./lib/types";
import { cn, formatDate } from "./lib/utils";
import { illustrationForCategory } from "./lib/illustrations";

const navigation = [
  { section: "PŘEHLED", items: [{ label: "Přehled", icon: LayoutDashboard }, { label: "Produktové inovace", icon: Lightbulb }, { label: "Konkurence", icon: Building2 }, { label: "Startupy", icon: Sparkles }, { label: "Technologičtí dodavatelé", icon: Bot }, { label: "Inspirace mimo obor", icon: Compass }, { label: "Trendy", icon: TrendingUp }, { label: "Týdenní reporty", icon: FileBarChart2 }] },
  { section: "KNIHOVNA", items: [{ label: "Oblíbené", icon: Bookmark }, { label: "Sledované zdroje", icon: Globe2 }] },
];
const categories = [
  { name: "Soutěže", color: "#e64837", bg: "#fff0ed" }, { name: "Tipovací hry", color: "#da7739", bg: "#fff1e8" },
  { name: "Vícekolové soutěže", color: "#bd5c48", bg: "#fff0eb" }, { name: "Survivor a eliminace", color: "#8a4db3", bg: "#f7effb" },
  { name: "Komunita", color: "#6d4ae8", bg: "#f1edff" }, { name: "Sociální funkce", color: "#7151ca", bg: "#f1edff" },
  { name: "Personalizace", color: "#c27a17", bg: "#fff5e3" }, { name: "Bonusy", color: "#dd624c", bg: "#fff0ed" },
  { name: "Věrnostní programy", color: "#d08a27", bg: "#fff6e6" }, { name: "Výzvy", color: "#008ca2", bg: "#e5f7fa" },
  { name: "Gamifikace", color: "#258c68", bg: "#e9f7f1" }, { name: "Sběratelské prvky", color: "#d94f84", bg: "#fff0f5" },
  { name: "Fantasy sporty", color: "#2474cc", bg: "#eaf3ff" }, { name: "Predikční hry", color: "#4c76b7", bg: "#eef3fb" },
  { name: "Fanouškovské aplikace", color: "#358caa", bg: "#e8f7fb" }, { name: "Inovativní UX/UI", color: "#75839a", bg: "#edf0f4" },
  { name: "Zodpovědné hraní", color: "#536174", bg: "#edf0f4" },
];
type CategoryOption = { name: string; color: string; bg: string };
const chartData = [
  { week: "1. 12.", value: 18 }, { week: "8. 12.", value: 26 }, { week: "15. 12.", value: 22 },
  { week: "22. 12.", value: 34 }, { week: "29. 12.", value: 29 }, { week: "5. 1.", value: 43 },
  { week: "12. 1.", value: 37 }, { week: "19. 1.", value: 52 },
];
const sampleSources = [
  ["BettingStartups", "https://www.bettingstartups.com/", "Média"],
  ["SBC News", "https://sbcnews.co.uk/", "Média"],
  ["iGaming Business", "https://igamingbusiness.com/", "Média"],
  ["SportsPro", "https://www.sportspro.com/", "Sport"],
  ["Product Hunt", "https://www.producthunt.com/", "Startupy"],
  ["Y Combinator", "https://www.ycombinator.com/companies", "Startupy"],
  ["Strava Stories", "https://stories.strava.com/", "Mimo obor"],
  ["Duolingo Blog", "https://blog.duolingo.com/", "Mimo obor"],
];
const periods = ["Posledních 7 dní", "Posledních 30 dní", "Poslední 3 měsíce", "Poslední rok", "Vlastní období"];
function readFavorites() {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem("radar-favorites") ?? "[]");
    return Array.isArray(saved) && saved.every((item) => typeof item === "string") ? saved : [];
  } catch {
    return [];
  }
}

function Logo({ name, initials, color, logoUrl, logoApproved = false, size = "md" }: { name: string; initials?: string; color?: string; logoUrl?: string | null; logoApproved?: boolean; size?: "sm" | "md" | "lg" }) {
  const [imageFailed, setImageFailed] = useState(false);
  const letters = initials ?? name.split(/[\s.]/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return <div className={cn("company-logo shrink-0", size === "sm" && "h-8 w-8 text-[13px]", size === "lg" && "h-12 w-12 text-sm")} style={{ "--logo-color": color ?? "#41506a" } as CSSProperties}>{logoUrl && logoApproved && !imageFailed ? <img src={logoUrl} alt={`${name} – logo`} loading="lazy" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} /> : letters}</div>;
}
const dateLabel = (item: Innovation) => item.id.startsWith("demo-") ? "Demo · bez data" : item.published_at ? formatDate(item.published_at) : "Datum neuvedeno";
const classificationLabel = (value:string) => ({confirmed_launch:"Uvedení podle zdroje",announced_future:"Oznámená novinka",existing_feature:"Existující funkce",older_product:"Starší produkt",unverified_candidate:"Nedostatečně doloženo",irrelevant:"Nízká souvislost s tématem"} as Record<string,string>)[value] ?? value;
const safeHttpUrl = (value?: string | null) => {
  if (!value) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : "";
  } catch {
    return "";
  }
};

function App() {
  const [page, setPage] = useState("Přehled");
  const [period, setPeriod] = useState(periods[0]);
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("Vše");
  const [dark, setDark] = useState(localStorage.getItem("radar-theme") === "dark");
  const [mobileNav, setMobileNav] = useState(false);
  const [selected, setSelected] = useState<Innovation | null>(null);
  const [favorites, setFavorites] = useState<string[]>(() => supabase ? [] : readFavorites());
  const [innovations, setInnovations] = useState<Innovation[]>(supabase ? [] : demoInnovations);
  const [topWeek, setTopWeek] = useState<Innovation[]>([]);
  const [companies, setCompanies] = useState<Company[]>(supabase ? [] : demoCompanies);
  const [profileError,setProfileError]=useState("");
  const [profileRevision,setProfileRevision]=useState(0);
  const [session, setSession] = useState<Session | null>(null);
  const [dataRevision, setDataRevision] = useState(0);
  const [categoryCatalog, setCategoryCatalog] = useState<CategoryOption[]>(categories);
  const [dbReady, setDbReady] = useState(false);
  const [dataError, setDataError] = useState("");
  const [monitorStats, setMonitorStats] = useState<{ innovations: number; companies: number; sources: number; okSources: number; failedSources: number; startups: number; latestRun: { run_type: string; started_at: string; status: string; sources_checked: number; candidates_found: number; errors: number } | null } | null>(null);
  const [toast, setToast] = useState("");
  const [sourceSearch, setSourceSearch] = useState("");
  const [profile, setProfile] = useState<{ user_id: string; role: "user"|"analyst"|"admin"; account_status: "pending"|"active"|"rejected"|"blocked"; first_name: string; last_name: string; email: string }|null>(null);
  const [profileMenu, setProfileMenu] = useState(false);
  const [pendingUserCount,setPendingUserCount]=useState(0);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("radar-theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    document.title = brand.name;
    document.documentElement.style.setProperty("--brand-accent", brand.accent);
  }, []);
  useEffect(() => { if (!supabase) localStorage.setItem("radar-favorites", JSON.stringify(favorites)); else localStorage.removeItem("radar-favorites"); }, [favorites]);
  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) console.error("Supabase session lookup failed:", error.message);
      setSession(data?.session ?? null);
    });
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, currentSession) => setSession(currentSession));
    return () => authListener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let cancelled=false;
    setProfileError("");
    if (!session?.user) { setProfile(null); return; }
    const uid=session.user.id;
    const refresh=async()=>{
      const {data,error}=await supabase!.from("market_radar_profiles")
        .select("user_id,role,account_status,first_name,last_name,email").eq("user_id",uid).maybeSingle();
      if(cancelled)return;
      if(error||!data){setProfile(null);setProfileError(error?.message??"Profil nebyl nalezen.");}
      else {setProfile(data as typeof profile);setProfileError("");}
    };
    void refresh();
    const timer=window.setInterval(()=>void refresh(),15000);
    return ()=>{cancelled=true;window.clearInterval(timer);};
  }, [session?.user?.id,profileRevision]);

  const approved=!!session?.user && profile?.user_id===session.user.id && profile.account_status==="active";
  useEffect(()=>{
    if(!supabase)return;
    if(!approved){setFavorites([]);setInnovations([]);setTopWeek([]);setCompanies([]);setMonitorStats(null);setSelected(null);setDbReady(false);setPage("Přehled");setProfileMenu(false);}
  },[approved,session?.user?.id]);

  useEffect(() => {
    if (!supabase || !session?.user || !approved) return;
    let cancelled=false;
    void supabase.from("favorites").select("innovation_id").eq("user_id",session.user.id)
      .then(({ data, error }) => {
        if(cancelled)return;
        if (error) console.error("Favorites lookup failed:", error.message);
        else setFavorites((data ?? []).map((row) => row.innovation_id));
      });
    return ()=>{cancelled=true;};
  }, [session?.user?.id, approved]);

  useEffect(()=>{
    if(!supabase || !approved || profile?.role !== "admin") {setPendingUserCount(0);return;}
    void supabase.from("market_radar_profiles").select("user_id",{count:"exact",head:true}).eq("account_status","pending")
      .then(({count,error})=>{if(error)console.error("Pending user count failed:",error.message);else setPendingUserCount(count??0);});
  },[profile?.role,approved,page,dataRevision]);

  useEffect(() => {
    let cancelled=false;
    const load = async () => {
      if (!supabase || !approved) return;
      const age = period === "Posledních 30 dní" ? 30 : period === "Poslední 3 měsíce" ? 90 : period === "Poslední rok" ? 365 : 7;
      const since = period === "Vlastní období" ? null : new Date(Date.now() - age * 86_400_000).toISOString();
      const innovationSelection = "*, companies(name,company_type,country,logo_url,logo_usage_confirmed), innovation_sources(sources(name,url),candidate_id), innovation_category_links(innovation_categories(name)),innovation_images(id,url,source_url,attribution,license,usage_confirmed,approval_status)";
      let innovationQuery = supabase.from("innovations").select(innovationSelection, { count: "exact" }).eq("is_relevant", true).order("discovered_at", { ascending: false }).order("id", {ascending:true});
      if (page === "Oblíbené") {
        innovationQuery = innovationQuery.in("id", favorites.length ? favorites : ["00000000-0000-0000-0000-000000000000"]);
      } else if (since && page === "Přehled") innovationQuery = innovationQuery.gte("discovered_at", since);
      const topQuery = supabase.from("innovations").select(innovationSelection).eq("is_relevant", true)
        .gte("discovered_at", new Date(Date.now() - 7 * 86_400_000).toISOString())
        .in("responsible_gambling_impact", ["positive","neutral"]).not("score","is",null)
        .order("score", { ascending: false, nullsFirst: false }).order("discovered_at", { ascending: false }).limit(10);
      const loadInnovations = async () => {
        const first=await innovationQuery.range(0,199);
        if(first.error||!first.data)return first;
        const rows=[...first.data];
        // Stable ordering and pagination keep historical entries available beyond 100 rows.
        for(let offset=200;offset<(first.count??0)&&!cancelled;offset+=200){
          const next=await innovationQuery.range(offset,offset+199);
          if(next.error)return next;
          rows.push(...(next.data??[]));
        }
        return {...first,data:rows};
      };
      const [innovationResult, topResult, companyResult, sourceResult, okSourceResult, failedResult, startupResult, runResult, categoryResult] = await Promise.all([
        loadInnovations(), topQuery,
        supabase.from("companies").select("id,name,company_type,country,website,logo_url,logo_usage_confirmed", { count: "exact" }).eq("is_active", true).limit(500),
        supabase.from("sources").select("id", { count: "exact", head: true }).eq("is_active", true).eq("permitted", true),
        supabase.from("sources").select("id", { count: "exact", head: true }).eq("is_active", true).eq("permitted", true).eq("last_status", "ok"),
        supabase.from("sources").select("id", { count: "exact", head: true }).eq("is_active", true).eq("permitted", true).in("last_status", ["error", "blocked"]),
        supabase.from("startup_candidates").select("id", { count: "exact", head: true }).eq("review_status", "candidate"),
        supabase.from("monitoring_runs").select("run_type,started_at,status,sources_checked,candidates_found,errors").order("started_at", { ascending: false }).limit(1).maybeSingle(),
        supabase.from("innovation_categories").select("name,color").order("name"),
      ]);
      if(cancelled)return;
      const errors = [innovationResult.error, topResult.error, companyResult.error, sourceResult.error, okSourceResult.error, failedResult.error, startupResult.error, runResult.error, categoryResult.error].filter(Boolean);
      if (errors.length) {
        console.error("Supabase dashboard query failed:", errors);
        setDbReady(false);setInnovations([]);setTopWeek([]);setCompanies([]);
        setDataError(errors.map((error) => error?.message).join("; "));
        return;
      }
      setDataError("");
      const mapInnovation = (item: any): Innovation => {
        const category = item.innovation_category_links?.[0]?.innovation_categories?.name ?? "Nezařazeno";
        const sourceRows = (item.innovation_sources ?? []).flatMap((link: any) => link.sources ? [{ name: link.sources.name, url: link.sources.url, published_at: item.published_at }] : []);
        const approvedImages = (item.innovation_images ?? [])
          .filter((image: any)=>image.approval_status==="approved" && image.usage_confirmed && !!image.license && !!safeHttpUrl(image.url))
          .map((image: any)=>({url:image.url,source_url:image.source_url,attribution:image.attribution,license:image.license,usage_confirmed:true}));
        const directUrl = safeHttpUrl(item.source_url);
        const directSources = directUrl ? [{name:"Původní článek / produkt",url:directUrl,published_at:item.published_at}] : [];
        const supplementary = sourceRows.filter((row: {url:string})=>safeHttpUrl(row.url)!==directUrl);
        return {
          id: item.id, title: item.title, company: item.companies?.name ?? sourceRows[0]?.name ?? "Neznámá společnost",
          company_type: item.companies?.company_type ?? "Ostatní", category,
          market: item.market ?? "Neuvedeno", country: item.companies?.country ?? null, published_at: item.published_at ?? "", discovered_at: item.discovered_at ?? null,
          original_source_title:item.original_source_title ?? null, image_reference_urls:Array.isArray(item.image_reference_urls)?item.image_reference_urls.filter((url:unknown)=>typeof url==="string"&&safeHttpUrl(url)):[],
          summary: item.summary ?? "", description: item.description ?? "", tipsport_fit: item.tipsport_fit ?? "Zatím nevyhodnoceno.",
          how_it_works: item.how_it_works, what_is_original: item.what_is_original, problem_solved: item.problem_solved, user_benefit: item.user_benefit,
          implementation_effort: item.implementation_effort, responsible_gambling_impact: item.responsible_gambling_impact,
          score_breakdown: item.score_breakdown ?? {}, score: item.score ?? null, verification_status: item.verification_status ?? "Kandidát", publication_method: item.publication_method === "local_ai" ? "local_ai" : "manual",
          source_url: directUrl, source_name: "Původní článek / produkt",
          sources: [...directSources, ...supplementary.map((row: {name:string;url:string;published_at?:string})=>({...row,name:"Doplňkový zdroj: "+row.name}))],
          product_image_url: approvedImages[0]?.url ?? (item.product_image_usage_confirmed && item.product_image_license ? safeHttpUrl(item.product_image_url) : null),
          product_image_usage_confirmed: approvedImages.length>0 || (!!item.product_image_usage_confirmed && !!item.product_image_license && !!safeHttpUrl(item.product_image_url)),
          product_image_source_url: item.product_image_source_url,
          product_image_attribution: item.product_image_attribution,
          product_image_license: item.product_image_license,
          product_images: approvedImages,
          initials: (item.companies?.name ?? sourceRows[0]?.name ?? "??").slice(0, 2).toUpperCase(), color: "#65748b",
          logo_url: item.companies?.logo_url, logo_usage_confirmed: item.companies?.logo_usage_confirmed === true,
        };
      };
      setInnovations((innovationResult.data ?? []).map(mapInnovation));
      setTopWeek((topResult.data ?? []).map(mapInnovation));
      setCompanies((companyResult.data ?? []) as Company[]);
      setCategoryCatalog((categoryResult.data ?? []).map((item: { name: string; color: string }) => ({ name: item.name, color: item.color, bg: "#f1f3f6" })));
      setMonitorStats({
        innovations: innovationResult.count ?? 0,
        companies: companyResult.count ?? 0,
        sources: sourceResult.count ?? 0,
        okSources: okSourceResult.count ?? 0,
        failedSources: failedResult.count ?? 0,
        startups: startupResult.count ?? 0,
        latestRun: runResult.data,
      });
      setDbReady(true);
    };
    void load();
    return ()=>{cancelled=true;};
  }, [period, dataRevision, approved, session?.user?.id, page, favorites]);

  const filtered = useMemo(() => innovations.filter((item) => {
    const matchesText = `${item.title} ${item.company} ${item.summary} ${item.category}`.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = activeCategory === "Vše" || item.category === activeCategory;
    const matchesFavorite = page !== "Oblíbené" || favorites.includes(item.id);
    const matchesType = (page !== "Konkurence" || ["Sázková kancelář","Mateřská skupina"].includes(item.company_type)) && (page !== "Startupy" || item.company_type === "Startup") && (page !== "Technologičtí dodavatelé" || item.company_type === "Technologický dodavatel") && (page !== "Inspirace mimo obor" || item.company_type === "Inspirace mimo obor");
    return matchesText && matchesCategory && matchesFavorite && matchesType;
  }), [innovations, search, activeCategory, favorites, page]);

  const toggleFavorite = (id: string) => {
    const removing = favorites.includes(id);
    setFavorites((previous) => removing ? previous.filter((item) => item !== id) : [...previous, id]);
    if (supabase && session?.user && profile?.account_status === "active") {
      void (removing
        ? supabase.from("favorites").delete().eq("user_id",session.user.id).eq("innovation_id",id)
        : supabase.from("favorites").insert({ user_id: session.user.id, innovation_id: id })
      ).then(({ error }) => {
        if (error) { console.error("Favorite update failed:", error.message); setFavorites((previous) => removing ? [...previous, id] : previous.filter((item) => item !== id)); }
      });
    }
  };
  const hideInnovation = async (id: string) => {
    if (!supabase || profile?.role !== "admin" || !window.confirm("Skrýt tuto inovaci z běžných přehledů? Data, oblíbené ani archiv reportů se nesmažou.")) return;
    const { error } = await supabase.rpc("market_radar_set_innovation_visibility", { p_innovation_id: id, p_visible: false });
    if (error) { notice("Skrytí se nezdařilo: " + error.message); return; }
    setSelected(null); setDataRevision(value => value + 1); notice("Inovace byla skryta.");
  };
  const notice = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 2600); };
  const handlePage = (label: string) => { setPage(label); setMobileNav(false); setActiveCategory("Vše"); };

  if (supabase && !session) {
    return <AuthScreen onAuthenticated={() => void supabase?.auth.getSession().then(({ data }) => setSession(data.session))} />;
  }
  if (supabase && session && (!profile || profile.user_id!==session.user.id)) {
    return <main className="auth-page"><section className="auth-shell panel"><p>{profileError ? "Účet nelze načíst: "+profileError : "Načítám stav oprávnění…"}</p><button className="btn-secondary" onClick={()=>setProfileRevision(v=>v+1)}>Zkusit znovu</button><button className="btn-secondary" onClick={()=>void supabase?.auth.signOut()}>Odhlásit</button></section></main>;
  }
  if (supabase && session && profile && profile.account_status!=="active") {
    return <PendingAccount key={session.user.id} status={profile.account_status} onRefresh={()=>setProfileRevision(v=>v+1)}/>;
  }

  return (
    <div className="app-shell">
      {mobileNav && <button aria-label="Zavřít navigaci" className="nav-scrim" onClick={() => setMobileNav(false)} />}
      <aside className={cn("sidebar", mobileNav && "sidebar-open")}>
        <div className="brand-lockup"><div className="brand-symbol" aria-label={brand.shortName}>{brand.logo ? <img src={brand.logo} alt="" className="h-full w-full rounded-[inherit] object-contain" /> : <Radar size={22} strokeWidth={2.2} />}</div><div className="min-w-0"><div className="brand-name">{brand.name}</div><div className="brand-sub">{brand.organization}</div></div><button className="icon-btn ml-auto lg:hidden" onClick={() => setMobileNav(false)} aria-label="Zavřít menu"><X size={18} /></button></div>
        <div className="workspace-pill"><span className="workspace-dot" /> Tipsport <ChevronDown size={14} className="ml-auto text-slate-400" /></div>
        <nav className="nav-scroll">
          {navigation.map((group) => <div key={group.section} className="nav-group"><div className="nav-label">{group.section}</div>{group.items.map(({ label, icon: Icon }) => <button key={label} onClick={() => handlePage(label)} className={cn("nav-item", page === label && "nav-item-active")}><Icon size={17} strokeWidth={1.8} /><span>{label}</span>{label === "Produktové inovace" && dbReady && <span className="nav-count">{monitorStats?.innovations ?? 0}</span>}</button>)}</div>)}
          {profile?.role === "admin" && <div className="nav-group"><div className="nav-label">ADMINISTRACE</div><button onClick={() => handlePage("Správa uživatelů")} className={cn("nav-item", page === "Správa uživatelů" && "nav-item-active")}><Users size={17}/><span>Správa uživatelů</span>{pendingUserCount>0&&<span className="nav-count">{pendingUserCount}</span>}</button></div>}
          <div className="nav-group"><div className="nav-label">SPRÁVA</div><button onClick={() => handlePage("Nastavení")} className={cn("nav-item", page === "Nastavení" && "nav-item-active")}><Settings size={17} /><span>Nastavení</span></button></div>
        </nav>
        <div className="sidebar-bottom"><div className="monitor-status"><span className={cn("status-pulse", (!monitorStats?.latestRun || monitorStats.latestRun.status !== "completed") && "status-pulse-idle")} /><div><div className="text-[15px] font-semibold text-slate-700 dark:text-slate-200">{monitorStats?.latestRun ? monitorStats.latestRun.status === "completed" ? "Monitoring dokončen" : monitorStats.latestRun.status === "partial" ? "Částečný monitoring" : monitorStats.latestRun.status === "running" ? "Monitoring probíhá" : "Monitoring vyžaduje kontrolu" : "Monitoring čeká na běh"}</div><div className="mt-0.5 text-[13px] text-slate-400">{monitorStats?.latestRun ? `Poslední běh · ${formatDate(monitorStats.latestRun.started_at)}` : "Počáteční nastavení není hotové"}</div></div></div><button onClick={() => notice("Nápověda je v README.md.")} className="nav-item text-slate-500"><CircleHelp size={17} /><span>Nápověda a podpora</span></button></div>
      </aside>

      <main className="main-pane">
        <header className="topbar"><button className="icon-btn lg:hidden" onClick={() => setMobileNav(true)} aria-label="Otevřít navigaci"><Menu size={19} /></button><div className="breadcrumb"><span>Market intelligence</span><ChevronRight size={14} /><strong>{page}</strong></div><div className="topbar-actions"><div className="global-search"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Hledat inovace, firmy..." aria-label="Hledat inovace a firmy" /><kbd>⌘ K</kbd></div><button aria-label="Přepnout režim" className="icon-btn theme-toggle" onClick={() => setDark(!dark)}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button><button className="icon-btn notification-btn" aria-label="Notifikace" onClick={() => notice("Nemáte žádná nová upozornění.")}><Bell size={18} /><span /></button>{session ? <div className="profile-menu-wrap"><button className="user-avatar session-avatar" title={session.user.email ?? "Profil"} aria-label="Otevřít profil" onClick={() => setProfileMenu(!profileMenu)}>{`${profile?.first_name?.[0] ?? ""}${profile?.last_name?.[0] ?? ""}` || "TP"}</button>{profileMenu&&<div className="profile-menu"><b>{profile?.first_name} {profile?.last_name}</b><span>{profile?.email}</span><small>{profile?.role==="admin"?"Administrátor":profile?.role==="analyst"?"Analytik":"Běžný uživatel"}</small><button onClick={()=>handlePage("Oblíbené")}><Heart size={14}/>Oblíbené inovace</button><button onClick={async()=>{const password=window.prompt("Nové heslo (min. 8 znaků):"); if(password&&password.length>=8&&supabase){const {error}=await supabase.auth.updateUser({password});notice(error?error.message:"Heslo bylo změněno.");}}}><LockKeyhole size={14}/>Změnit heslo</button><button onClick={()=>void supabase?.auth.signOut()}><LogOut size={14}/>Odhlásit</button></div>}</div> : <div className="user-avatar">TP</div>}</div></header>
        <div className="content-area">
          {page === "Přehled" && <Dashboard innovations={innovations} topWeek={topWeek} companies={companies} dbReady={dbReady} dataError={dataError} stats={monitorStats} period={period} setPeriod={setPeriod} onPage={handlePage} onSelect={setSelected} onFavorite={toggleFavorite} favorites={favorites} onNotice={notice} categoryOptions={categoryCatalog} />}
          {["Produktové inovace", "Oblíbené", "Konkurence", "Startupy", "Technologičtí dodavatelé", "Inspirace mimo obor", "Trendy"].includes(page) && <InnovationList title={page === "Konkurence" ? "Inovace konkurence" : page} items={filtered} category={activeCategory} setCategory={setActiveCategory} onSelect={setSelected} favorites={favorites} onFavorite={toggleFavorite} categoryOptions={categoryCatalog} demoMode={!dbReady} />}
          {page === "Správa uživatelů" && profile?.role === "admin" && <UserManagement onChanged={()=>{setDataRevision(v=>v+1);setProfileRevision(v=>v+1);}} />}
          {page === "Konkurence" && <DirectoryPage title="Sledované konkurenční společnosti" subtitle="Sledované sázkové kanceláře a jejich mateřské skupiny." companies={companies.filter((c) => c.company_type === "Sázková kancelář")} />}
          {page === "Sledované zdroje" && <SourcesPage search={sourceSearch} setSearch={setSourceSearch} onNotice={notice} />}
          {page === "Týdenní reporty" && <ReportsPage onNotice={notice} />}
          {page === "Nastavení" && <SettingsPage onNotice={notice} />}
          {selected && <InnovationModal item={selected} onHide={profile?.role === "admin" ? hideInnovation : undefined} onClose={() => setSelected(null)} onFavorite={toggleFavorite} isFavorite={favorites.includes(selected.id)} onNotice={notice} categoryOptions={categoryCatalog} />}
          {toast && <div className="toast"><Check size={16} />{toast}</div>}
        </div>
        <footer className="app-footer"><span><span className={cn("status-dot", dataError && "status-dot-error")} /> {dataError ? "Chyba při načítání Supabase" : dbReady ? "Připojeno k Supabase" : "Demonstrační režim · Supabase není připojeno"}</span><span>{brand.organization} <span className="mx-1.5">·</span> v1.0</span></footer>
      </main>
    </div>
  );
}

function Dashboard({ innovations, topWeek, companies, dbReady, dataError, stats, period, setPeriod, onPage, onSelect, onFavorite, favorites, onNotice, categoryOptions }: {
  innovations: Innovation[]; topWeek: Innovation[]; companies: Company[]; dbReady: boolean; dataError: string; stats: { innovations: number; companies: number; sources: number; okSources: number; failedSources: number; startups: number; latestRun: { run_type: string; started_at: string; status: string; sources_checked: number; candidates_found: number; errors: number } | null } | null; period: string; setPeriod: (period: string) => void; onPage: (page: string) => void;
  onSelect: (item: Innovation) => void; onFavorite: (id: string) => void; favorites: string[]; onNotice: (message: string) => void; categoryOptions: CategoryOption[];
}) {
  const demoCategoryData = [{ name: "Soutěže", value: 28 }, { name: "Komunita", value: 21 }, { name: "Gamifikace", value: 18 }, { name: "Personalizace", value: 14 }, { name: "Ostatní", value: 19 }];
  const realCategoryData = innovations.reduce<Array<{ name: string; value: number }>>((result, item) => {
    const category = result.find((entry) => entry.name === item.category);
    if (category) category.value += 1;
    else result.push({ name: item.category, value: 1 });
    return result;
  }, []);
  const categoryData = dbReady ? realCategoryData : demoCategoryData;
  const chartColors = ["#e44131", "#7352db", "#36a37c", "#e7a334", "#dce1e8"];
  const lastRun = stats?.latestRun;
  const runName = lastRun?.run_type === "daily_source_collection" ? "Denní sběr zdrojů" : lastRun?.run_type === "weekly_candidate_collection" ? "Týdenní sběr kandidátů" : lastRun?.run_type === "source_health_check" ? "Kontrola zdrojů" : lastRun?.run_type === "weekly_report" ? "Týdenní report" : "Monitoring";
  const sourceSuccessPercent = stats?.sources ? Math.round((stats.okSources / stats.sources) * 100) : 0;
  return <div className="page-enter">
    <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-dot" /> MARKET INTELLIGENCE</div><h1>Dobrý den, produktový týme <span className="heading-wave">✳</span></h1><p className="page-subtitle">Inspirace, která může posunout další produkt Tipsportu.</p></div><div className="heading-actions"><button className="btn-secondary" onClick={() => onNotice("Export přehledu bude dostupný po připojení databáze.")}><CalendarDays size={15} /> <span className="hidden sm:inline">{new Intl.DateTimeFormat("cs-CZ", { day: "numeric", month: "long", year: "numeric" }).format(new Date())}</span></button><button className="btn-primary" onClick={() => onPage("Produktové inovace")}><Plus size={16} /> Prozkoumat inovace</button></div></div>
    {!dbReady && <div className="demo-banner"><div className="demo-banner-icon"><CircleHelp size={17} /></div><div><strong>{dataError ? "Databázi se nepodařilo načíst" : "Ukázkový režim"}</strong><span> {dataError || "Zobrazené položky a grafy jsou demonstrační, nejde o ověřené produktové novinky. Připojte Supabase a spusťte monitoring pro vlastní data."}</span></div><button onClick={() => onPage("Nastavení")}>Nastavit zdroje <ChevronRight size={14} /></button></div>}
    <div className="period-row"><div className="text-[15px] font-semibold text-slate-600 dark:text-slate-300">Přehled aktivity</div><div className="period-select-wrap"><CalendarDays size={14} /><select value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Zvolit období">{periods.map((option) => <option key={option}>{option}</option>)}</select><ChevronDown size={13} /></div></div>
    <div className="stats-grid">
      <StatCard label="Nové inovace" value={dbReady ? String(stats?.innovations ?? 0) : "24"} change={dbReady ? "záznamů" : "demo"} icon={Lightbulb} tone="red" detail={dbReady ? `za ${period.toLowerCase()}` : "demonstrační hodnota"} />
      <StatCard label="Sledované společnosti" value={dbReady ? String(stats?.companies ?? companies.length) : "—"} change={dbReady ? "aktivních" : "demo"} icon={Building2} tone="purple" detail={dbReady ? "v databázi" : "připojte databázi"} />
      <StatCard label="Aktivní zdroje" value={dbReady ? String(stats?.sources ?? 0) : "—"} change={dbReady ? "povolených" : "demo"} icon={Globe2} tone="blue" detail={dbReady ? `${stats?.failedSources ?? 0} chybových` : "ověřte před zapnutím"} />
      <StatCard label="Kandidáti startupů" value={dbReady ? String(stats?.startups ?? 0) : "—"} change={dbReady ? "nalezeno" : "demo"} icon={Sparkles} tone="green" detail={dbReady ? "z monitorovaných zdrojů" : "připojte databázi"} />
    </div>
    <div className="dashboard-grid">
      <section className="panel trend-panel"><div className="panel-header"><div><h2>Objevené inovace</h2><p>{dbReady ? "Časová řada se naplní z uložených monitoringů" : "Vývoj v čase · demonstrační data"}</p></div><button aria-label="Další možnosti grafu" className="icon-btn subtle"><MoreHorizontal size={19} /></button></div>{!dbReady && <div className="chart-legend"><span className="legend-dot" /> Nalezené kandidáty <span className="ml-auto text-xs text-slate-400">ilustrační období</span></div>}<div className="line-chart">{dbReady ? <div className="chart-empty">{innovations.length ? "Historická řada se připravuje z uložených reportů." : "Po prvním sběru zde bude trend nalezených inovací."}</div> : <ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{ top: 10, right: 6, left: -23, bottom: 0 }}><defs><linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#e44131" stopOpacity={0.15} /><stop offset="95%" stopColor="#e44131" stopOpacity={0} /></linearGradient></defs><CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 4" /><XAxis dataKey="week" axisLine={false} tickLine={false} tick={{ fontSize: 13, fill: "var(--chart-text)" }} dy={10} /><YAxis axisLine={false} tickLine={false} tick={{ fontSize: 13, fill: "var(--chart-text)" }} /><Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 15 }} /><Area type="monotone" dataKey="value" stroke="#e44131" strokeWidth={2.5} fill="url(#areaGradient)" activeDot={{ r: 5, fill: "#e44131", stroke: "white", strokeWidth: 3 }} /></AreaChart></ResponsiveContainer>}</div><div className="chart-footnote"><span><span className="footnote-line" /> {dbReady ? "Bez archivovaných týdenních řad" : "Toto jsou ilustrační hodnoty"}</span><button onClick={() => onPage("Trendy")}>Zobrazit trendy <ChevronRight size={13} /></button></div></section>
      <section className="panel categories-panel"><div className="panel-header"><div><h2>Trendy podle kategorií</h2><p>{dbReady ? "Z načtených inovací" : "Ukázkové rozložení témat"}</p></div><button aria-label="Filtrovat trendy" className="icon-btn subtle" onClick={() => onPage("Trendy")}><ListFilter size={17} /></button></div><div className="category-chart-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={categoryData} innerRadius={56} outerRadius={78} paddingAngle={4} dataKey="value" stroke="none">{categoryData.map((item, index) => <Cell key={item.name} fill={chartColors[index % chartColors.length]} />)}</Pie><Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 15 }} /><text x="50%" y="47%" textAnchor="middle" className="donut-total">{dbReady ? innovations.length : 48}</text><text x="50%" y="59%" textAnchor="middle" className="donut-caption">celkem</text></PieChart></ResponsiveContainer></div><div className="category-legend">{categoryData.slice(0, 4).map(({ name, value }, index) => <div key={name}><span><i style={{ background: chartColors[index % chartColors.length] }} />{name}</span><b>{dbReady ? value : `${value} %`}</b></div>)}</div></section>
    </div>
    <div className="section-heading"><div><div className="section-title-row"><h2>{dbReady ? "TOP 10 inovací týdne" : "Ukázkové produktové mechaniky"}</h2>{!dbReady && <span className="soft-badge">UKÁZKA</span>}</div><p>{dbReady ? "Nejvýše hodnocené objevy za posledních 7 dní · bezpečnostní dopad posouzen" : "Ilustrační koncepty, nikoli zprávy z trhu"}</p></div><button className="text-link" onClick={() => onPage("Produktové inovace")}>Všechny inovace <ChevronRight size={14} /></button></div>
    <div className="innovation-grid">{(dbReady ? topWeek : innovations.slice(0,3)).map((item, index) => <InnovationCard key={item.id} item={item} rank={index + 1} onSelect={onSelect} onFavorite={onFavorite} isFavorite={favorites.includes(item.id)} categoryOptions={categoryOptions} />)}</div>{dbReady && topWeek.length===0 && <div className="source-footer">Zatím žádné bodované inovace vhodné pro TOP 10.</div>}
    <div className="bottom-grid"><section className="panel latest-panel"><div className="panel-header"><div><h2>Nejnovější objevy</h2><p>{dbReady ? "Poslední uložené inovace" : "Demonstrační koncepty bez ověřených zdrojů"}</p></div><button className="text-link" onClick={() => onPage("Produktové inovace")}>Zobrazit vše <ChevronRight size={13} /></button></div><div className="latest-list">{innovations.slice(0, 4).map((item) => <button className="latest-row" key={item.id} onClick={() => onSelect(item)}><Logo name={item.company} initials={item.initials} color={item.color} size="sm" /><span className="latest-info"><b>{item.title}</b><small>{item.company} <span>·</span> {item.category}</small></span><span className="latest-date">{dateLabel(item)}</span><ChevronRight size={14} className="latest-arrow" /></button>)}</div>{dbReady && innovations.length === 0 && <div className="source-footer">V tomto období nejsou uložené žádné inovace.</div>}</section>
      <section className="panel activity-panel"><div className="panel-header"><div><h2>Monitoring zdrojů</h2><p>Stav posledního zaznamenaného běhu</p></div><div className={cn("health-chip", (!lastRun || lastRun.status !== "completed") && "health-chip-pending")}><span />{dbReady ? lastRun ? lastRun.status === "completed" ? "Dokončeno" : lastRun.status === "partial" ? "Částečně" : lastRun.status === "running" ? "Probíhá" : "Chyba" : "Čeká na běh" : "Demo"}</div></div><div className="run-card"><div className="run-icon"><Activity size={17} /></div><div><b>{dbReady && lastRun ? runName : "Monitoring"}</b><small>{dbReady && lastRun ? `${formatDate(lastRun.started_at)} · ${lastRun.sources_checked} zdrojů · ${lastRun.errors} chyb` : dbReady ? "Zatím není zaznamenán žádný běh" : "Skutečný monitoring není nakonfigurován"}</small></div>{dbReady && lastRun && <span className={cn("run-success", lastRun.status !== "completed" && "run-warning")}>{lastRun.status === "completed" ? <Check size={13} /> : <Activity size={13} />}{lastRun.status === "completed" ? "Hotovo" : lastRun.status === "partial" ? "Částečně" : lastRun.status === "running" ? "Probíhá" : "Chyba"}</span>}</div><div className="health-stats"><div><span>{dbReady ? "Úspěšné zdroje" : "Povolené zdroje"}</span><b>{dbReady ? stats?.okSources ?? 0 : "—"} <small>/ {dbReady ? stats?.sources ?? 0 : "—"}</small></b><div className="progress-track"><span style={{ width: dbReady ? `${sourceSuccessPercent}%` : "0%" }} /></div></div><div><span>Kandidáti v posledním běhu</span><b>{dbReady && lastRun ? lastRun.candidates_found : "—"}</b><small className="health-time">{dbReady ? `${stats?.failedSources ?? 0} zdrojů s chybou` : "Po připojení databáze"}</small></div></div><button className="panel-bottom-link" onClick={() => onPage("Sledované zdroje")}>Zobrazit povolené zdroje <ChevronRight size={14} /></button></section></div>
    <div className="responsible-note"><ShieldCheck size={15} /><span>Zodpovědné hraní je součástí každého hodnocení. Mechaniky podporující nadměrné hraní nezobrazujeme jako doporučenou inspiraci.</span><button onClick={() => onNotice("Metodika odpovědného hodnocení je připravena v nastavení.")}>Jak hodnotíme</button></div>
  </div>;
}

function StatCard({ label, value, change, icon: Icon, tone, detail }: { label: string; value: string; change: string; icon: typeof Lightbulb; tone: string; detail: string }) {
  return <div className="stat-card"><div className="stat-card-top"><span>{label}</span><div className={`stat-icon stat-${tone}`}><Icon size={17} /></div></div><div className="stat-value">{value}</div><div className="stat-meta"><span className="stat-change"><ArrowUpRight size={13} /> {change}</span><span>{detail}</span></div></div>;
}

function IllustratedVisual({ item }: {item:Innovation}) {
  return <figure className="ai-illustration">
    <img src={illustrationForCategory(item.category)} alt={`Tematická ilustrace: ${item.category}`} loading="lazy"/>
    <figcaption>Ilustrační obrázek vytvořený AI · nejde o skutečný produkt</figcaption>
  </figure>;
}
function ProductVisual({item,image}:{item:Innovation;image?:string|null}) {
  const [failed,setFailed]=useState(false);
  useEffect(()=>setFailed(false),[image]);
  return <div className="innovation-visual">{image&&!failed
    ? <img src={image} alt={`Produktová ukázka: ${item.title}`} loading="lazy" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>
    : <IllustratedVisual item={item}/>}</div>;
}
function ProductImage({image,item,index}:{image:NonNullable<Innovation["product_images"]>[number];item:Innovation;index:number}) {
  const [failed,setFailed]=useState(false);
  useEffect(()=>setFailed(false),[image.url]);
  if(failed)return <div><IllustratedVisual item={item}/><p className="image-unavailable">Originální obrázek se nepodařilo načíst. <a href={safeHttpUrl(image.source_url) || safeHttpUrl(image.url)} target="_blank" rel="noreferrer">Otevřít u zdroje <ExternalLink size={13}/></a></p></div>;
  return <figure className="verified-product-image"><a href={safeHttpUrl(image.url)} target="_blank" rel="noreferrer" title="Zvětšit obrázek"><img src={safeHttpUrl(image.url)} alt={`Produktová ukázka ${index+1}`} loading="lazy" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/></a><figcaption>Produktový obrázek · {image.attribution || "Autor neuveden"} · {image.license || "Licence neuvedena"}{safeHttpUrl(image.source_url)&&<> · <a href={safeHttpUrl(image.source_url)} target="_blank" rel="noreferrer">Zdroj obrázku</a></>}</figcaption></figure>;
}

function InnovationCard({ item, rank, onSelect, onFavorite, isFavorite, categoryOptions }: { item: Innovation; rank?: number; onSelect: (item: Innovation) => void; onFavorite: (id: string) => void; isFavorite: boolean; categoryOptions: CategoryOption[] }) {
  const category = categoryOptions.find((entry) => entry.name === item.category) ?? { name: item.category || "Nezařazeno", color: "#75839a", bg: "#edf0f4" };
  const isDemo = item.id.startsWith("demo-");
  const image = item.product_images?.find((entry) => entry.usage_confirmed && entry.license && safeHttpUrl(entry.url))?.url
    ?? (item.product_image_usage_confirmed && item.product_image_license && safeHttpUrl(item.product_image_url) ? item.product_image_url : null);
  return <article className="innovation-card"><div className="innovation-card-top"><div className="company-info"><Logo name={item.company} initials={item.initials} color={item.color} logoUrl={item.logo_url} logoApproved={item.logo_usage_confirmed} /><div><b>{item.company}</b><small>{item.company_type}</small></div></div><div className="card-top-right">{rank && <span className="rank-badge">{isDemo ? "Ukázka" : `#${rank} týdne`}</span>}<button aria-label={isFavorite ? "Odebrat z oblíbených" : "Přidat do oblíbených"} className={cn("icon-btn bookmark-btn", isFavorite && "is-favorite")} onClick={() => onFavorite(item.id)}><Heart size={16} fill={isFavorite ? "currentColor" : "none"} /></button></div></div><ProductVisual item={item} image={image}/><button className="card-title-button" onClick={() => onSelect(item)}><h3>{item.title}</h3></button><p className="innovation-summary">{item.summary || "Shrnutí zatím nebylo doplněno."}</p><div className="innovation-tags"><span className="category-tag" style={{ "--tag-color": category.color, "--tag-bg": category.bg } as CSSProperties}>{item.category}</span><span className="market-tag"><Globe2 size={12} /> {item.market}</span>{isDemo && <span className="demo-tag">Demo</span>}{item.publication_method === "local_ai" && <span className="market-tag"><Sparkles size={12}/>Analyzováno AI</span>}</div><div className="card-bottom"><span className="date-label">{dateLabel(item)}</span>{!isDemo && item.score !== null && <span className="relevance-score"><Target size={14} /><b>{item.score}</b><small>/100</small></span>}{!isDemo && item.score === null && <span className="unevaluated-score">Zatím nevyhodnoceno</span>}<button className="card-open" aria-label="Otevřít detail" onClick={() => onSelect(item)}><ChevronRight size={16} /></button></div></article>;
}

function InnovationList({ title, items, category, setCategory, onSelect, favorites, onFavorite, categoryOptions, demoMode }: { title: string; items: Innovation[]; category: string; setCategory: (category: string) => void; onSelect: (item: Innovation) => void; favorites: string[]; onFavorite: (id: string) => void; categoryOptions: CategoryOption[]; demoMode: boolean }) {
  const [sort,setSort]=useState("Nejnovější");
  const sorted=useMemo(()=>sort==="Nejvyšší relevance"?[...items].sort((a,b)=>(b.score??-1)-(a.score??-1)):items,[items,sort]);
  return <div className="page-enter"><div className="page-heading compact"><div><div className="eyebrow"><span className="eyebrow-dot" /> INTELIGENCE</div><h1>{title}</h1><p className="page-subtitle">Signály z produktů, trhu a komunit po celém světě.</p></div><button className="btn-secondary" onClick={() => window.print()}><Filter size={15} /> Filtrovat a exportovat</button></div>{demoMode && <div className="demo-banner slim"><div className="demo-banner-icon"><CircleHelp size={16} /></div><div><strong>Demonstrační obsah.</strong> Tato ukázka není záznamem skutečného monitoringu.</div></div>}<div className="filter-toolbar"><div className="filter-label"><ListFilter size={15} /> Kategorie</div><div className="filter-chips"><button className={cn("filter-chip", category === "Vše" && "selected")} onClick={() => setCategory("Vše")}>Vše <span>{items.length}</span></button>{categoryOptions.map((item) => <button key={item.name} className={cn("filter-chip", category === item.name && "selected")} onClick={() => setCategory(category === item.name ? "Vše" : item.name)}>{item.name}</button>)}</div><select className="sort-select" aria-label="Řadit inovace" value={sort} onChange={e=>setSort(e.target.value)}><option>Nejnovější</option><option>Nejvyšší relevance</option></select></div><div className="list-result-row"><span><b>{items.length}</b> {items.length === 1 ? "položka" : "položek"}</span><span>Skóre relevance se zobrazí pouze u vyhodnocených záznamů</span></div>{items.length ? <div className="innovation-grid list-grid">{sorted.map((item) => <InnovationCard key={item.id} item={item} onSelect={onSelect} onFavorite={onFavorite} isFavorite={favorites.includes(item.id)} categoryOptions={categoryOptions} />)}</div> : <div className="empty-state"><Search size={25} /><b>Žádné odpovídající položky</b><span>Zkuste změnit vyhledávání nebo filtr.</span></div>}</div>;
}

function DirectoryPage({ title, subtitle, companies }: { title: string; subtitle: string; companies: Company[] }) {
  const [query, setQuery] = useState("");
  const filtered = companies.filter((company) => company.name.toLowerCase().includes(query.toLowerCase()));
  return <div className="page-enter"><div className="page-heading compact"><div><div className="eyebrow"><span className="eyebrow-dot" /> MAPA TRHU</div><h1>{title}</h1><p className="page-subtitle">{subtitle}</p></div><button className="btn-primary"><Plus size={15} /> Přidat společnost</button></div><div className="demo-banner slim"><div className="demo-banner-icon"><CircleHelp size={16} /></div><div>Adresář ukazuje ukázkové profily. Kompletní seed firem je připraven pro Supabase migraci.</div></div><div className="panel directory-panel"><div className="directory-toolbar"><div className="global-search embedded"><Search size={15} /><input placeholder="Hledat společnost..." value={query} onChange={(e) => setQuery(e.target.value)} /></div><span className="muted-caption">{filtered.length} společností</span></div><div className="directory-list">{filtered.map((company, i) => <div className="directory-row" key={company.id}><Logo name={company.name} size="md" color={["#145e45", "#47a357", "#5a9aeb", "#7373c0"][i % 4]} /><div className="directory-info"><b>{company.name}</b><small>{company.company_type} {company.parent_name ? `· ${company.parent_name}` : ""}</small></div><span className="market-tag"><Globe2 size={12} /> {company.country ?? "Více trhů"}</span><div className="directory-activity"><span className="status-dot" /> Aktivní</div><button className="icon-btn subtle" aria-label={`Otevřít profil ${company.name}`}><ChevronRight size={16} /></button></div>)}</div></div></div>;
}

function SourcesPage({ search, setSearch, onNotice }: { search: string; setSearch: (value: string) => void; onNotice: (message: string) => void }) {
  const [sources, setSources] = useState<Source[]>([]);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [error, setError] = useState("");
  useEffect(() => {
    if (!supabase) return;
    void supabase.from("sources").select("id,name,url,source_type,is_active,permitted,priority,frequency,last_status,last_checked_at,last_success_at,last_error")
      .order("name").limit(500).then(({ data, error: resultError }) => {
        if (resultError) setError(resultError.message);
        else setSources((data ?? []) as Source[]);
        setLoading(false);
      });
  }, []);
  const displaySources: Source[] = supabase ? sources : sampleSources.map(([name, url, source_type]) => ({
    id: name, name, url, source_type, is_active: false, permitted: false, last_status: "unverified",
  }));
  const rows = displaySources.filter(({ name, url }) => `${name} ${url}`.toLowerCase().includes(search.toLowerCase()));
  const sourceTypes: Record<string, string> = { industry_media: "Média", sports_media: "Sportovní média", startup_database: "Databáze startupů", conference: "Konference", ux_source: "UX/UI", company_product: "Produktový web" };
  return <div className="page-enter"><div className="page-heading compact"><div><div className="eyebrow"><span className="eyebrow-dot" /> SPRÁVA MONITORINGU</div><h1>Sledované zdroje</h1><p className="page-subtitle">Veřejné weby, média a produktové kanály pro sběr signálů.</p></div><button className="btn-primary" onClick={() => onNotice("Zdroje se zatím přidávají přes schválenou Supabase administraci.")}><Plus size={15} /> Přidat zdroj</button></div><div className="demo-banner slim"><div className="demo-banner-icon"><ShieldCheck size={16} /></div><div>Každý zdroj ověřte před aktivací; nepovolené weby se nesbírají. Monitoring respektuje robots.txt a neobchází přístupová omezení.</div></div>{error && <div className="demo-banner slim"><div className="demo-banner-icon"><CircleHelp size={16} /></div><div>Seznam zdrojů se nepodařilo načíst: {error}</div></div>}<div className="panel source-panel"><div className="source-toolbar"><div className="global-search embedded"><Search size={15} /><input placeholder="Hledat zdroj..." value={search} onChange={(e) => setSearch(e.target.value)} /></div><button className="btn-secondary compact-btn" onClick={() => onNotice("Spusťte workflow Source Health Check v GitHub Actions.")}><Activity size={14} /> Zkontrolovat vše</button></div><div className="source-table-wrap"><table className="source-table"><thead><tr><th>Zdroj</th><th>Typ</th><th>URL</th><th>Monitoring</th><th>Poslední kontrola</th><th>Poslední chyba</th><th></th></tr></thead><tbody>{rows.map((source) => { const status = !source.permitted ? "Nepovoleno" : !source.is_active ? "Pozastaveno" : source.last_status === "ok" ? "Funkční" : source.last_status === "error" || source.last_status === "blocked" ? "Chyba" : "Čeká na kontrolu"; return <tr key={source.id}><td><div className="source-name"><span className="source-favicon">{source.name.slice(0, 1)}</span><b>{source.name}</b></div></td><td><span className="source-type">{sourceTypes[source.source_type] ?? source.source_type}</span></td><td><a href={source.url} target="_blank" rel="noreferrer">{source.url.replace(/^https?:\/\//, "").replace(/\/$/, "")} <ExternalLink size={11} /></a></td><td>{status === "Funkční" ? <span className="directory-activity"><span className="status-dot" /> {status}</span> : <span className="status-pending"><span /> {status}</span>}</td><td className="text-muted">{source.last_checked_at ? formatDate(source.last_checked_at) : "Dosud nekontrolováno"}</td><td className="text-muted">{source.last_error ?? "—"}</td><td><button className="icon-btn subtle" aria-label={`Otestovat ${source.name}`} onClick={() => onNotice("Test zdroje spustíte přes workflow Source Health Check.")}><MoreHorizontal size={17} /></button></td></tr>; })}</tbody></table></div>{loading && <div className="source-footer">Načítám katalog zdrojů…</div>}{!loading && <div className="source-footer">Zobrazeno {rows.length} {supabase ? "zdrojů v katalogu" : "ukázkových zdrojů"} <span>·</span> Nové zdroje je nutné ověřit před povolením</div>}</div></div>;
}

function ReportsPage({ onNotice }: { onNotice: (message: string) => void }) {
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [error, setError] = useState("");
  useEffect(() => {
    if (!supabase) return;
    void supabase.from("weekly_reports").select("id,week_start,week_end,title,executive_summary,coverage,report_data,generated_at")
      .order("week_start", { ascending: false }).limit(52).then(({ data, error: resultError }) => {
        if (resultError) setError(resultError.message);
        else setReports(data ?? []);
        setLoading(false);
      });
  }, []);
  const downloadCsv = (report: any) => {
    const items = report.report_data?.top_innovations ?? [];
    const rows = [["Název", "Společnost", "Kategorie", "Skóre", "Ověření"], ...items.map((item: any) => [item.title, item.company_name, item.category, item.score, item.verification_status])];
    const csv = `\uFEFF${(rows as unknown[][]).map((row) => row.map((cell: unknown) => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(",")).join("\r\n")}`;
    const href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = href;
    link.download = `market-radar-${report.week_start}.csv`;
    link.click();
    URL.revokeObjectURL(href);
  };
  return <div className="page-enter"><div className="page-heading compact"><div><div className="eyebrow"><span className="eyebrow-dot" /> TÝDENNÍ PŘEHLED</div><h1>Týdenní reporty</h1><p className="page-subtitle">Archiv pravidelných reportů pro produktový tým.</p></div><button className="btn-secondary" onClick={() => onNotice("Report se generuje workflow v pondělí v 7:00 Europe/Prague.")}><CalendarDays size={15} /> Další report · pondělí 7:00</button></div>{!supabase && <div className="demo-banner slim"><div className="demo-banner-icon"><CircleHelp size={16} /></div><div>Archiv se zobrazí po připojení Supabase a vytvoření prvního týdenního reportu.</div></div>}{error && <div className="demo-banner slim"><div className="demo-banner-icon"><CircleHelp size={16} /></div><div>Reporty se nepodařilo načíst: {error}</div></div>}{loading && <div className="panel report-empty"><div className="report-icon"><Activity size={22} /></div><h2>Načítám archiv reportů</h2></div>}{!loading && reports.length === 0 && <div className="panel report-empty"><div className="report-icon"><FileBarChart2 size={22} /></div><h2>Zatím tu nejsou žádné reporty</h2><p>Po spuštění monitoringu se reporty budou archivovat tady. Každý report obsahuje nalezené a AI vyhodnocené novinky a stav zdrojů; chybějící výsledky se nedoplňují smyšleným obsahem.</p><div className="report-actions"><button className="btn-primary" onClick={() => onNotice("Nastavte VITE_SUPABASE_URL a secrets dle README.")}>Nastavit monitoring <ChevronRight size={14} /></button></div></div>}{reports.length > 0 && <div className="report-list">{reports.map((report) => <article className="panel report-entry" key={report.id}><div className="report-entry-head"><div className="report-icon small"><FileBarChart2 size={17} /></div><div className="report-entry-title"><b>{report.title}</b><small>Vytvořeno {formatDate(report.generated_at)} · {report.report_data?.top_innovations?.length ?? 0} vybraných inovací</small></div><button className="btn-secondary compact-btn" onClick={() => downloadCsv(report)}>Export CSV</button><button className="btn-secondary compact-btn" onClick={() => window.print()}>Tisk / PDF</button></div><p className="report-summary">{report.executive_summary}</p><div className="report-coverage"><span><Check size={13} /> {report.coverage?.successful ?? 0} úspěšných kontrol</span><span><Activity size={13} /> {report.coverage?.errors ?? 0} chyb</span><span><Building2 size={13} /> {report.coverage?.tracked_companies ?? 0} sledovaných společností</span></div>{report.report_data?.top_innovations?.length > 0 && <div className="report-items">{report.report_data.top_innovations.slice(0, 10).map((item: any, index: number) => <div className="report-item" key={`${report.id}-${item.id}`}><span className="report-rank">{index + 1}</span><b>{item.title}</b><span>{item.company_name}</span><span className="relevance-score"><Target size={13} />{item.score}<small>/100</small></span></div>)}</div>}</article>)}</div>}</div>;
}

function SettingsPage({ onNotice }: { onNotice: (message: string) => void }) {
  return <div className="page-enter"><div className="page-heading compact"><div><div className="eyebrow"><span className="eyebrow-dot" /> PREFERENCE PRACOVNÍHO PROSTORU</div><h1>Nastavení</h1><p className="page-subtitle">Nastavení aplikace, zdrojů a hodnoticí metodiky.</p></div></div><div className="settings-layout"><div className="settings-nav"><button className="settings-nav-active"><Settings size={15} /> Obecné</button><button><Tag size={15} /> Hodnocení a kritéria</button><button><Globe2 size={15} /> Monitoring zdrojů</button><button><Users size={15} /> Tým a oprávnění</button><button><ShieldCheck size={15} /> Zodpovědné hraní</button></div><div className="settings-sections"><section className="panel settings-card"><div className="settings-card-heading"><div><h2>Identita aplikace</h2><p>Název a základní vizuální identita se nastavují centrálně.</p></div><span className="soft-badge">BRAND CONFIG</span></div><label className="form-field"><span>Název aplikace</span><input value={brand.name} readOnly /></label><label className="form-field"><span>Organizace</span><input value={brand.organization} readOnly /></label><div className="settings-help">Změňte hodnoty v <code>src/config/brand.ts</code> a znovu sestavte aplikaci.</div></section><section className="panel settings-card"><div className="settings-card-heading"><div><h2>Hodnoticí kritéria</h2><p>Výchozí váhy pro orientační skóre relevance.</p></div><button className="btn-secondary compact-btn" onClick={() => onNotice("Úprava vah bude ukládána do tabulky settings po připojení databáze.")}>Upravit váhy</button></div>{[["Relevance pro Tipsport", "30 %"], ["Originalita", "25 %"], ["Přínos pro uživatele", "20 %"], ["Využitelnost v projektech", "15 %"], ["Technická realizovatelnost", "10 %"]].map(([label, value]) => <div className="weight-row" key={label}><span>{label}</span><b>{value}</b><div className="weight-track"><i style={{ width: value }} /></div></div>)}<div className="settings-help"><ShieldCheck size={14} /> Dopad na zodpovědné hraní se vyhodnocuje samostatně jako podmínka vhodnosti.</div></section><section className="panel settings-card"><div className="settings-card-heading"><div><h2>Databáze a AI</h2><p>Lokální AI, Supabase. Frontend nikdy nepoužívá service-role klíč.</p></div><span className={cn("connection-pill", supabase && "connected")}>{supabase ? "Supabase připojeno" : "Nepřipojeno"}</span></div><div className="settings-help">AI analýza běží lokálně v GitHub Actions bez externí AI API. Konkrétní produktové funkce se publikují automaticky. Běžné zprávy a signály bez doložené funkce se nezobrazují; ruční schvalování inovací není nutné.</div></section></div></div></div>;
}

function InnovationModal({ item, onHide, onClose, onFavorite, isFavorite, onNotice, categoryOptions }: { item: Innovation; onHide?: (id: string) => void; onClose: () => void; onFavorite: (id: string) => void; isFavorite: boolean; onNotice: (message: string) => void; categoryOptions: CategoryOption[] }) {
  useEffect(() => { const close = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", close); return () => window.removeEventListener("keydown", close); }, [onClose]);
  const category = categoryOptions.find((entry) => entry.name === item.category) ?? { name: item.category || "Nezařazeno", color: "#75839a", bg: "#edf0f4" };
  const isDemo = item.id.startsWith("demo-");
  const images = (item.product_images ?? []).filter((image) => image.usage_confirmed && image.license && safeHttpUrl(image.url));
  if (!images.length && item.product_image_usage_confirmed && safeHttpUrl(item.product_image_url) && item.product_image_license) {
    images.push({ url: item.product_image_url!, source_url: item.product_image_source_url, attribution: item.product_image_attribution, license: item.product_image_license, usage_confirmed: true });
  }
  const scoreLabels: Record<string, string> = { tipsport_relevance: "Relevance pro Tipsport · 30 %", originality: "Originalita · 25 %", user_benefit: "Přínos pro uživatele · 20 %", project_fit: "Využitelnost v projektech · 15 %", technical_feasibility: "Technická realizovatelnost · 10 %" };
  return <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><section className="innovation-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-topline"><span className="eyebrow"><span className="eyebrow-dot" /> DETAIL INOVACE</span>{onHide && !isDemo && <button className="btn-secondary compact-btn" onClick={()=>void onHide(item.id)}>Skrýt inovaci</button>}<button className="icon-btn" onClick={onClose} aria-label="Zavřít detail"><X size={19} /></button></div><div className="modal-company"><Logo name={item.company} initials={item.initials} color={item.color} logoUrl={item.logo_url} logoApproved={item.logo_usage_confirmed} size="lg" /><div><b>{item.company}</b><span>{item.company_type} · {item.market || "Trh neuveden"}</span></div></div><h2 id="modal-title">{item.title}</h2><div className="modal-meta"><span className="category-tag" style={{ "--tag-color": category.color, "--tag-bg": category.bg } as CSSProperties}>{category.name}</span><span>{item.published_at ? formatDate(item.published_at) : "Datum zveřejnění neuvedeno"}</span><span className="verification-tag"><span /> {item.publication_method === "local_ai" ? "Automatická AI analýza" : classificationLabel(item.verification_status)}</span>{!isDemo && item.score !== null && <span className="relevance-score"><Target size={14} /><b>{item.score}</b><small>/100</small></span>}{!isDemo && item.score === null && <span className="unevaluated-score">Zatím nevyhodnoceno</span>}</div>{isDemo && <div className="modal-demo-note"><CircleHelp size={15} /><span>Demonstrační mechanika bez tvrzení o existujícím produktu. Všechna produktová a tržní data jsou pouze ukázková.</span></div>}
    <div className="modal-section"><h3>Základní informace</h3>
      <dl className="innovation-facts">
        {[
          {label:"Společnost",value:item.company,icon:Building2},
          {label:"Země původu",value:item.country,icon:Globe2},
          {label:"Typ společnosti / produktu",value:item.company_type,icon:Tag},
          {label:"Trh",value:item.market,icon:Compass},
          {label:"Stav",value:classificationLabel(item.verification_status),icon:Activity},
          {label:"Produktová kategorie",value:item.category,icon:Lightbulb},
          {label:"Datum objevení",value:item.discovered_at?formatDate(item.discovered_at):null,icon:CalendarDays},
          {label:"Publikace zdroje",value:item.published_at?formatDate(item.published_at):null,icon:CalendarDays},
        ].map(({label,value,icon:Icon})=><div key={label} className="innovation-fact"><span className="fact-icon"><Icon size={18}/></span><div><dt>{label}</dt><dd>{value||"Neuvedeno"}</dd></div></div>)}
      </dl>
      {item.original_source_title && item.original_source_title!==item.title && <p className="original-title"><span>Původní název</span>{item.original_source_title}</p>}
      {safeHttpUrl(item.source_url)&&<a className="btn-primary origin-source-button" href={safeHttpUrl(item.source_url)} target="_blank" rel="noreferrer">Otevřít původní zdroj <ExternalLink size={14}/></a>}
    </div>
    <div className="modal-section"><h3>Stručné shrnutí</h3><p>{item.summary || "Zatím nedoloženo."}</p></div>
    <div className="modal-section"><h3>Vizuální ukázka</h3>
      {images.length ? <div className="product-gallery">{images.map((image,index)=><ProductImage key={`${image.url}-${index}`} image={image} item={item} index={index}/>)}</div> : <IllustratedVisual item={item}/>}
      {(item.image_reference_urls??[]).filter(url=>!!safeHttpUrl(url)&&!images.some(image=>image.url===url)).slice(0,3).map((url,index)=><a key={url} className="source-link" href={safeHttpUrl(url)} target="_blank" rel="noreferrer">Otevřít nalezený obrázek u zdroje {index+1} <ExternalLink size={14}/></a>)}
    </div>
    <div className="modal-section"><h3>Podrobný popis</h3><p>{item.description || "Zdroj neuvádí další podrobnosti."}</p></div><div className="modal-section"><h3>Jak to funguje</h3><p>{item.how_it_works || item.description || "Konkrétní mechanika nebyla ve zdrojích zatím doložena."}</p></div>
    <div className="modal-section"><h3>V čem je inovace originální</h3><p>{item.what_is_original || "Originalita nebyla samostatně vyhodnocena."}</p></div>
    <div className="modal-section"><h3>Přínos pro uživatele</h3><p>{item.user_benefit || item.problem_solved || "Přínos pro uživatele zatím nebyl doložen."}</p></div>
    <div className="modal-section fit-section"><h3><Lightbulb size={15} /> Potenciální využití v Tipsportu</h3><p>{item.tipsport_fit || "Návrh využití zatím nebyl vyhodnocen."}</p></div>
    <div className="modal-section"><h3><Target size={14} /> Hodnocení relevance</h3>{item.score === null ? <p>Zatím nevyhodnoceno. Skóre se nevymýšlí.</p> : <><p><b>{item.score}/100</b> · vážené hodnocení podle nastavených kritérií.</p><div className="score-breakdown">{Object.entries(item.score_breakdown ?? {}).map(([key, result]) => <div key={key}><b>{scoreLabels[key] ?? key}</b><span>{result.score == null ? "Bez dílčího skóre" : `${result.score}/100`}</span><p>{result.rationale || "Zdůvodnění nebylo zadáno."}</p>{result.uncertainty && <small>Nejistota: {result.uncertainty}</small>}</div>)}</div></>}<p>Dopad na zodpovědné hraní: <b>{item.responsible_gambling_impact ?? "Zatím neposouzen"}</b> (samostatné kritérium).</p></div>
    <div className="modal-section"><h3>Zdroje a ověření</h3><p>Závěry vycházejí z uvedených zdrojů. {item.publication_method === "local_ai" ? "Automatická AI analýza bez lidského ověření." : "Ruční posouzení."} Mohou obsahovat nejistotu; datum publikace: {item.published_at ? formatDate(item.published_at) : "neuvedeno"}.</p>{(item.sources?.length ? item.sources : item.source_url ? [{ name: item.source_name, url: item.source_url, published_at: item.published_at }] : []).map((source) => safeHttpUrl(source.url) && <a className="source-link" key={source.url} href={safeHttpUrl(source.url)} target="_blank" rel="noreferrer">{source.name} · {source.published_at ? formatDate(source.published_at) : "datum neuvedeno"} <ExternalLink size={13} /></a>)}{!safeHttpUrl(item.source_url) && <p>Konkrétní původní článek nebyl doložen.</p>}</div>
    <div className="modal-actions"><button className="btn-secondary" onClick={() => onFavorite(item.id)}><Heart size={15} fill={isFavorite ? "currentColor" : "none"} /> {isFavorite ? "Uloženo" : "Uložit do oblíbených"}</button><button className="btn-secondary" onClick={() => onNotice("Interní poznámky budou dostupné v navazující části aplikace.")}>Přidat poznámku</button></div></section></div>;
}

export default App;