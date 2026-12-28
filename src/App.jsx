import { useEffect, useMemo, useState } from "react";
import AuthPanel from "./AuthPanel.jsx";
import { categories, categoryMetrics, monitoringSources, regions, signals } from "./data.js";
import { supabase, supabaseConfiguration } from "./supabaseClient.js";

const demoSignals = signals.map((signal) => ({
  ...signal,
  id: `demo-${signal.id}`,
  summary: signal.description,
  source_name: signal.operator,
  verification_status: "demo",
}));

function getCategoryLabel(id) {
  return categories.find((category) => category.id === id)?.label ?? "Nezařazeno";
}

function getRegionLabel(id) {
  return regions.find((region) => region.id === id)?.label ?? "Region neurčen";
}

function formatDate(value) {
  if (!value) return "Datum neuvedeno";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Datum neuvedeno" : date.toLocaleDateString("cs-CZ");
}

function LogoMark() {
  return (
    <svg viewBox="0 0 36 36" aria-hidden="true">
      <path d="M18 3.5 31 11v14L18 32.5 5 25V11L18 3.5Z" />
      <path d="m11.5 21 4.3-9 2.6 5 2.1-3.5 4 7.5h-13Z" />
    </svg>
  );
}

function MiniBars({ active }) {
  const heights = [26, 39, 31, 52, 45, 64, 50, 72, 60, 82, 71, 94];
  return (
    <div className={`mini-bars ${active ? "is-active" : ""}`} aria-hidden="true">
      {heights.map((height, index) => (
        <span key={index} style={{ "--bar-height": `${height}%` }} />
      ))}
    </div>
  );
}

function SignalCard({ signal, isRead, readPending, readAvailable, readStateLoading, isSignedIn, onToggleRead, onLoginRequired }) {
  const isDemo = signal.verification_status === "demo";
  return (
    <article className="signal-card">
      <div className="signal-card-top">
        <span className={`signal-icon ${signal.color ?? "blue"}`}>{signal.icon ?? "◈"}</span>
        <span className={`signal-tag ${signal.color ?? "blue"}`}>{getCategoryLabel(signal.category)}</span>
        <span className={`candidate-badge ${isRead ? "processed" : ""}`}>
          {isDemo ? "Ukázka" : isRead ? "Přečteno" : "Neověřený kandidát"}
        </span>
        <button className="more-button" aria-label={`Další informace: ${signal.title}`}>
          ···
        </button>
      </div>
      <h3>{signal.title}</h3>
      <p className="signal-description">{signal.summary || "Popis ve zdroji není k dispozici."}</p>
      <div className="signal-card-footer">
        <span>{signal.source_name ?? "Zdroj neuveden"} · {formatDate(signal.published_at ?? signal.date)}</span>
        <span>Region: {getRegionLabel(signal.region)}</span>
      </div>
      {signal.canonical_url && (
        <a className="source-link" href={signal.canonical_url} target="_blank" rel="noreferrer">
          Otevřít původní článek ↗
        </a>
      )}
      {!isDemo && (
        <button
          className={`read-button ${isRead ? "is-read" : ""}`}
          type="button"
          disabled={!readAvailable || readPending || readStateLoading}
          title={!readAvailable ? "Sdílený stav bude dostupný po nastavení Supabase." : readStateLoading ? "Načítám uložený stav." : ""}
          onClick={isSignedIn ? onToggleRead : onLoginRequired}
        >
          {readPending ? "Ukládám…" : readStateLoading ? "Načítám stav…" : isRead ? "Označit jako nezpracované" : isSignedIn ? "Označit jako přečtené" : "Přihlásit se k označení"}
        </button>
      )}
    </article>
  );
}

function App() {
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedRegion, setSelectedRegion] = useState("all");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [items, setItems] = useState(demoSignals);
  const [dataMode, setDataMode] = useState(supabase ? "loading" : "demo");
  const [monitorStatus, setMonitorStatus] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [user, setUser] = useState(null);
  const [readIds, setReadIds] = useState(() => new Set());
  const [readPendingIds, setReadPendingIds] = useState(() => new Set());
  const [readStateLoading, setReadStateLoading] = useState(false);
  const [readError, setReadError] = useState("");
  const [authPrompt, setAuthPrompt] = useState(false);

  useEffect(() => {
    if (!supabase) return undefined;

    let active = true;
    async function loadPublicData() {
      try {
        const [itemsResult, statusResult] = await Promise.all([
          supabase
            .from("innovations")
            .select("id, source_id, source_name, canonical_url, title, summary, published_at, category, category_evidence, region, region_evidence, verification_status")
            .order("published_at", { ascending: false, nullsFirst: false })
            .limit(500),
          supabase
            .from("monitor_status")
            .select("last_attempted_at, last_success_at, last_run_ok, successful_source_count, failed_source_count")
            .eq("id", true)
            .maybeSingle(),
        ]);
        if (itemsResult.error) throw itemsResult.error;
        if (statusResult.error) throw statusResult.error;
        if (!active) return;

        setItems(itemsResult.data ?? []);
        setMonitorStatus(statusResult.data);
        setDataMode("live");
      } catch (error) {
        if (!active) return;
        setLoadError(error.message);
        setItems(demoSignals);
        setDataMode("error");
      }
    }

    loadPublicData();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!supabase) return undefined;

    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) {
        setUser(session?.user ?? null);
        setAuthPrompt(false);
      }
    });

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setReadError(`Nelze ověřit přihlášení: ${error.message}`);
        return;
      }
      setUser(data.session?.user ?? null);
    }).catch((error) => {
      if (active) setReadError(`Nelze ověřit přihlášení: ${error.message}`);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    setReadIds(new Set());
    setReadError("");
    if (!user) setUnreadOnly(false);
    if (!supabase || dataMode !== "live" || !user) {
      setReadStateLoading(false);
      return undefined;
    }
    const innovationIds = items.map((item) => item.id);
    if (innovationIds.length === 0) {
      setReadStateLoading(false);
      return undefined;
    }

    let active = true;
    setReadStateLoading(true);
    supabase
      .from("user_innovation_state")
      .select("innovation_id")
      .eq("user_id", user.id)
      .in("innovation_id", innovationIds)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setReadError(`Stav přečtení se nepodařilo načíst: ${error.message}`);
          setReadStateLoading(false);
          return;
        }
        setReadIds(new Set((data ?? []).map((row) => row.innovation_id)));
        setReadStateLoading(false);
      })
      .catch((error) => {
        if (active) {
          setReadError(`Stav přečtení se nepodařilo načíst: ${error.message}`);
          setReadStateLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [dataMode, user?.id, items]);

  const displayedSignals = dataMode === "live" ? items : demoSignals;
  const categoryCards = dataMode === "live"
    ? categories.slice(1).map((category) => ({
        ...category,
        category: category.id,
        value: displayedSignals.filter((signal) => signal.category === category.id).length,
        demo: false,
        color: categoryMetrics.find((metric) => metric.category === category.id)?.color ?? "violet",
      }))
    : categoryMetrics.map((metric) => ({ ...metric, demo: true }));

  const visibleSignals = useMemo(() => {
    const query = search.trim().toLowerCase();
    return displayedSignals.filter((signal) => {
      const matchesCategory =
        selectedCategory === "all" ||
        (selectedCategory === "unassigned"
          ? signal.category === "unassigned"
          : signal.category === selectedCategory);
      const matchesRegion =
        selectedRegion === "all" || signal.region === selectedRegion;
      const matchesUnread = !unreadOnly || !readIds.has(signal.id);
      const matchesQuery =
        !query ||
        `${signal.title} ${signal.summary ?? signal.description ?? ""} ${signal.source_name ?? signal.operator ?? ""} ${getCategoryLabel(signal.category)} ${getRegionLabel(signal.region)}`
          .toLowerCase()
          .includes(query);
      return matchesCategory && matchesRegion && matchesUnread && matchesQuery;
    });
  }, [displayedSignals, selectedCategory, selectedRegion, unreadOnly, readIds, search]);

  async function toggleRead(signal) {
    if (!supabase || dataMode !== "live") return;
    if (!user) {
      setAuthPrompt(true);
      return;
    }

    setReadError("");
    setReadPendingIds((current) => new Set(current).add(signal.id));
    const wasRead = readIds.has(signal.id);
    try {
      const result = wasRead
        ? await supabase
            .from("user_innovation_state")
            .delete()
            .eq("user_id", user.id)
            .eq("innovation_id", signal.id)
        : await supabase
            .from("user_innovation_state")
            .upsert(
              { user_id: user.id, innovation_id: signal.id, read_at: new Date().toISOString() },
              { onConflict: "user_id,innovation_id" },
            );
      if (result.error) throw result.error;
      setReadIds((current) => {
        const next = new Set(current);
        if (wasRead) next.delete(signal.id);
        else next.add(signal.id);
        return next;
      });
    } catch (error) {
      setReadError(`Změnu stavu se nepodařilo uložit: ${error.message}`);
    } finally {
      setReadPendingIds((current) => {
        const next = new Set(current);
        next.delete(signal.id);
        return next;
      });
    }
  }

  function toggleUnreadFilter() {
    if (dataMode !== "live") return;
    if (!user) {
      setAuthPrompt(true);
      return;
    }
    setUnreadOnly((current) => !current);
  }

  const monitorMessage = (() => {
    if (dataMode === "demo") {
      return supabaseConfiguration === "invalid"
        ? "Nastavení Supabase není platné. Zobrazuji ukázková data; živý sběr a synchronizace nejsou aktivní."
        : "Zobrazuji ukázková data. Týdenní sběr a synchronizace přečtených nejsou aktivní do nastavení Supabase.";
    }
    if (dataMode === "loading") {
      return "Načítám veřejné záznamy. Než se načtení dokončí, zůstávají zobrazená ukázková data.";
    }
    if (dataMode === "error") {
      return `Databázi se nepodařilo načíst. Zobrazuji pouze ukázková data. ${loadError}`;
    }
    if (!monitorStatus?.last_success_at && monitorStatus?.last_attempted_at && !monitorStatus.last_run_ok) {
      return `Poslední kontrola ${formatDate(monitorStatus.last_attempted_at)} nebyla úspěšná; žádná úspěšná kontrola zatím neproběhla.`;
    }
    if (!monitorStatus?.last_success_at) {
      return "Databáze je dostupná, ale první úspěšná týdenní kontrola ještě neproběhla.";
    }
    const lastSuccess = new Date(monitorStatus.last_success_at);
    const isStale = Number.isNaN(lastSuccess.getTime()) || Date.now() - lastSuccess.getTime() > 9 * 24 * 60 * 60 * 1000;
    if (!monitorStatus.last_run_ok) {
      return `Poslední kontrola nebyla úplná (${monitorStatus.failed_source_count ?? 0} zdrojů selhalo). Naposledy úspěšně: ${formatDate(monitorStatus.last_success_at)}.`;
    }
    if (isStale) {
      return `Týdenní kontrola je opožděná. Poslední úspěšná kontrola: ${formatDate(monitorStatus.last_success_at)}.`;
    }
    return `Poslední úspěšná kontrola: ${formatDate(monitorStatus.last_success_at)}. Položky jsou neověřené kandidáty.`;
  })();

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#overview" aria-label="Úvodní stránka Orbit">
          <span className="brand-mark"><LogoMark /></span>
          <span>orbit<span className="brand-period">.</span></span>
        </a>

        <div className="workspace-switcher">
          <span className="workspace-avatar">G</span>
          <span className="workspace-copy">
            <strong>Globální přehled</strong>
            <small>Pracovní prostor pro inovace</small>
          </span>
          <span className="switcher-caret">⌄</span>
        </div>

        <div className="sidebar-label">PRACOVNÍ PROSTOR</div>
        <nav className="side-nav" aria-label="Hlavní navigace">
          <a className="nav-item active" href="#overview"><span>◫</span> Přehled</a>
          <a className="nav-item" href="#signals"><span>◈</span> Kandidáti <span className="nav-count">{displayedSignals.length.toString().padStart(2, "0")}</span></a>
          <a className="nav-item" href="#operators"><span>▤</span> Provozovatelé</a>
        </nav>

        <div className="sidebar-label category-label">KATEGORIE</div>
        <nav className="category-nav" aria-label="Kategorie signálů">
          {categories.slice(1).map((category) => (
            <button
              className={`category-nav-item ${selectedCategory === category.id ? "selected" : ""}`}
              key={category.id}
              onClick={() => setSelectedCategory(category.id)}
            >
              <span className={`nav-category-dot ${category.id}`} />
              {category.label}
              <span className="nav-category-count">
                {displayedSignals.filter((signal) => signal.category === category.id).length}
              </span>
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-help">
            <span className="help-mark">?</span>
            <span><strong>Potřebujete poradit?</strong><small>Otevřít průvodce</small></span>
            <span className="help-arrow">↗</span>
          </div>
          <AuthPanel
            supabase={supabase}
            user={user}
            forceOpen={authPrompt}
            onDismiss={() => setAuthPrompt(false)}
          />
        </div>
      </aside>

      <main className="main-content" id="overview">
        <header className="topbar">
          <div className="breadcrumbs"><span>Pracovní prostor</span><b>/</b><strong>Přehled</strong></div>
          <div className="topbar-actions">
            <span className={`demo-status ${dataMode === "live" ? "live" : ""}`}><span /> {dataMode === "live" ? "Veřejné kandidáty" : "Ukázková data"}</span>
            {supabase && <button className="auth-mobile-trigger" type="button" onClick={() => setAuthPrompt(true)}>{user ? "Účet" : "Přihlásit"}</button>}
            <button className="icon-button" aria-label="Upozornění">♧<i /></button>
            <button className={`top-avatar ${user ? "signed-in" : "anonymous"}`} type="button" title={user?.email ?? "Veřejný přístup"} onClick={() => supabase && setAuthPrompt(true)}>
              {user?.email?.slice(0, 1).toUpperCase() ?? "G"}
            </button>
          </div>
        </header>

        <div className="content-wrap">
          <section className="page-heading">
            <div>
              <div className="eyebrow"><span className="eyebrow-line" /> CELOSVĚTOVÝ RADAR INOVACÍ</div>
              <h1>Sledujte, co mění<br className="desktop-break" /> svět sázení.</h1>
              <p className="page-subtitle">Přehled nových nápadů v oblasti sázek, soutěží, komunity a bonusů.</p>
            </div>
            <div className="heading-actions">
              <button className="date-button"><span className="calendar-icon">▦</span> Ukázkový přehled <span className="caret">⌄</span></button>
              <button className="export-button"><span>↥</span> Exportovat přehled</button>
            </div>
          </section>

          <div className="demo-banner">
            <span className="demo-banner-icon">i</span>
            <p>
              <strong>{dataMode === "live" ? "Stav importu" : "Stav monitoru"}</strong>
              {" — "}{dataMode === "live"
                ? monitorMessage
                : `${monitorMessage} Záznamy v ukázkové sadě jsou smyšlené.`}
            </p>
            <span className="banner-scope">CELÝ SVĚT</span>
          </div>

          {dataMode === "live" ? (
            <section className="metrics-grid" aria-label="Počty importovaných kandidátů">
              <article className="metric-card">
                <div className="metric-card-heading"><span>Kandidáti v databázi</span><span className="metric-icon blue">◈</span></div>
                <div className="metric-value">{displayedSignals.length.toString().padStart(2, "0")}</div>
                <div className="metric-caption">Až 500 nejnovějších záznamů</div>
              </article>
              <article className="metric-card">
                <div className="metric-card-heading"><span>Zařazené oblasti</span><span className="metric-icon violet">▦</span></div>
                <div className="metric-value">{new Set(displayedSignals.filter((signal) => signal.category !== "unassigned").map((signal) => signal.category)).size}</div>
                <div className="metric-caption">Nejednoznačné oblasti zůstávají nezařazené</div>
              </article>
              <article className="metric-card">
                <div className="metric-card-heading"><span>Určené regiony</span><span className="metric-icon orange">◎</span></div>
                <div className="metric-value">{new Set(displayedSignals.filter((signal) => signal.region !== "unassigned").map((signal) => signal.region)).size}</div>
                <div className="metric-caption">Bez odhadu podle sídla společnosti</div>
              </article>
              <article className="metric-card">
                <div className="metric-card-heading"><span>Nezařazeno</span><span className="metric-icon green">?</span></div>
                <div className="metric-value">{displayedSignals.filter((signal) => signal.category === "unassigned" || signal.region === "unassigned").length}</div>
                <div className="metric-caption">Chybí jednoznačný údaj v RSS</div>
              </article>
            </section>
          ) : (
          <section className="metrics-grid" aria-label="Ilustrační přehledové ukazatele">
            <article className="metric-card">
              <div className="metric-card-heading"><span>Ukázkové signály</span><span className="metric-icon blue">◈</span></div>
              <div className="metric-value">04 <span className="metric-change positive">vzorová sada</span></div>
              <div className="metric-caption">Ilustrační záznamy <span>·</span> bez živého sledování</div>
              <MiniBars active />
            </article>
            <article className="metric-card">
              <div className="metric-card-heading"><span>Pokryté oblasti</span><span className="metric-icon violet">▦</span></div>
              <div className="metric-value">04 <span className="metric-secondary">ze 04</span></div>
              <div className="metric-caption">Sázky, soutěže, komunita a bonusy</div>
              <div className="coverage-dots"><i /><i /><i /><i /></div>
            </article>
            <article className="metric-card">
              <div className="metric-card-heading"><span>Regionální šablony</span><span className="metric-icon orange">◎</span></div>
              <div className="metric-value">06</div>
              <div className="metric-caption">Možné oblasti pro budoucí sledování</div>
              <div className="market-pills"><span>Evropa</span><span>Lat. Amerika</span><span>Asie</span><span>+3</span></div>
            </article>
            <article className="metric-card">
              <div className="metric-card-heading"><span>Index dynamiky</span><span className="metric-icon green">↗</span></div>
              <div className="metric-value">74<span className="metric-out-of">/100</span></div>
              <div className="metric-caption">Ilustrační skóre, nejde o měření trhu</div>
              <div className="momentum-line"><svg viewBox="0 0 250 30" preserveAspectRatio="none" aria-hidden="true"><path d="M0 24 C18 23 22 17 42 19 S66 24 83 16 107 19 124 12 148 17 164 10 184 14 201 8 226 13 250 2" /></svg></div>
            </article>
          </section>
          )}

          <section className="category-section" aria-labelledby="category-title">
            <div className="section-heading">
            <div><h2 id="category-title">Inovace podle oblasti</h2><p>{dataMode === "live" ? "Počet neověřených kandidátů v jednotlivých oblastech" : "Ilustrační skóre oblastí · stupnice 0–10"}</p></div>
              <button className="text-button">Zobrazit podrobnosti <span>→</span></button>
            </div>
            <div className="category-metrics">
              {categoryCards.map((metric) => (
                <button
                  className={`category-metric ${selectedCategory === metric.category ? "selected" : ""}`}
                  key={metric.category}
                  onClick={() => setSelectedCategory(selectedCategory === metric.category ? "all" : metric.category)}
                >
                  <div className="category-metric-title"><span className={`category-dot ${metric.color}`} />{metric.label}<span className="metric-arrow">↗</span></div>
                  <div className="category-metric-value">{metric.value}<small>{metric.demo ? " / 10 ukázkové skóre" : " kandidátů"}</small></div>
                  <div className="category-metric-footer"><span className="metric-change neutral">{metric.demo ? "UKÁZKA" : "RSS"}</span><span>{metric.demo ? "nejde o ověřenou aktivitu" : "neověřené záznamy"}</span></div>
                  {metric.demo && <MiniBars active={selectedCategory === metric.category} />}
                </button>
              ))}
            </div>
          </section>

          <section className="signals-section" id="signals" aria-labelledby="signals-title">
            <div className="section-heading signals-heading">
              <div><h2 id="signals-title">{dataMode === "live" ? "Noví kandidáti" : "Ukázkové signály"}</h2><p>{dataMode === "live" ? "RSS záznamy jsou neověřené podněty k posouzení." : "Smyšlené příklady pro předvedení přehledu."}</p></div>
              <div className="signal-controls">
                <label className="search-box">
                  <span>⌕</span>
                  <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Hledat signály..." aria-label="Hledat signály" />
                  <kbd>⌘ K</kbd>
                </label>
                <label className="filter-select-label">
                  <span className="sr-only">Filtrovat podle oblasti</span>
                  <select className="filter-select" value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value)}>
                    <option value="all">Všechny oblasti</option>
                    {categories.slice(1).map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
                  </select>
                </label>
                <label className="filter-select-label">
                  <span className="sr-only">Filtrovat podle regionu</span>
                  <select className="filter-select" value={selectedRegion} onChange={(event) => setSelectedRegion(event.target.value)}>
                    {regions.map((region) => <option key={region.id} value={region.id}>{region.label}</option>)}
                  </select>
                </label>
                <button
                  className={`filter-button ${unreadOnly ? "active" : ""}`}
                  type="button"
                  disabled={dataMode !== "live" || readStateLoading}
                  aria-pressed={unreadOnly}
                  onClick={toggleUnreadFilter}
                >
                  {unreadOnly ? "Pouze nepřečtené" : "Jen nezpracované"}
                </button>
                <button
                  className="filter-button reset-filters-button"
                  type="button"
                  onClick={() => {
                    setSelectedCategory("all");
                    setSelectedRegion("all");
                    setUnreadOnly(false);
                    setSearch("");
                  }}
                >
                  Zrušit filtry
                </button>
              </div>
            </div>
            <div className="signal-tabs" role="tablist" aria-label="Filtrovat signály podle oblasti">
              {categories.map((category) => (
                <button
                  key={category.id}
                  role="tab"
                  aria-selected={selectedCategory === category.id}
                  className={selectedCategory === category.id ? "active" : ""}
                  onClick={() => setSelectedCategory(category.id)}
                >
                  {category.label}{category.id === "all" && <span>{displayedSignals.length}</span>}
                </button>
              ))}
            </div>
            {dataMode === "live" && !user && (
              <p className="read-state-note">Přečtené položky se ukládají do osobního účtu. <button type="button" onClick={() => setAuthPrompt(true)}>Přihlásit se</button> pro synchronizaci mezi zařízeními.</p>
            )}
            {readError && <p className="inline-error" role="alert">{readError}</p>}
            {visibleSignals.length > 0 ? (
              <div className="signal-grid">
                {visibleSignals.map((signal) => (
                  <SignalCard
                    key={signal.id}
                    signal={signal}
                    isRead={readIds.has(signal.id)}
                    readPending={readPendingIds.has(signal.id)}
                    readAvailable={Boolean(supabase) && dataMode === "live"}
                    readStateLoading={readStateLoading}
                    isSignedIn={Boolean(user)}
                    onToggleRead={() => toggleRead(signal)}
                    onLoginRequired={() => setAuthPrompt(true)}
                  />
                ))}
              </div>
            ) : (
              <div className="empty-state"><span>⌕</span><strong>Žádní odpovídající kandidáti</strong><p>Upravte hledání nebo zkuste jinou oblast či region.</p></div>
            )}
          </section>

          {dataMode === "live" ? (
            <section className="operators-section" id="operators">
              <div className="section-heading">
                <div><h2>Sledované zdroje</h2><p>Automatický import RSS a ruční seznam ke sledování · nejde o úplné globální pokrytí</p></div>
              </div>
              <div className="operator-list source-list">
                {monitoringSources.map((source) => (
                  <div className="operator-row source-row" key={source.id}>
                    <div className="operator-name">
                      <span className={`operator-logo ${source.enabled ? "northstar" : "fieldnote"}`}>{source.name.slice(0, 1)}</span>
                      <span><strong>{source.name}</strong><small>{source.mode === "rss" ? "Automatický RSS import" : "Ruční watchlist · bez automatického sběru"}</small></span>
                    </div>
                    <a className="source-list-link" href={source.url} target="_blank" rel="noreferrer">Otevřít zdroj ↗</a>
                    <span className={`source-mode ${source.enabled ? "enabled" : ""}`}>{source.enabled ? "RSS aktivní" : "Ruční sledování"}</span>
                  </div>
                ))}
              </div>
            </section>
          ) : (
          <section className="operators-section" id="operators">
            <div className="section-heading">
              <div><h2>Sledovaní provozovatelé</h2><p>Ukázkové profily · pouze ilustrativní</p></div>
              <button className="text-button">Prozkoumat provozovatele <span>→</span></button>
            </div>
            <div className="operator-list">
              <div className="operator-row">
                <div className="operator-name"><span className="operator-logo tipsport">T</span><span><strong>Tipsport</strong><small>Ukázkový profil · střední Evropa</small></span></div>
                <span className="operator-focus"><i className="violet-bg" />Komunita · ilustrační příklad</span>
                <span className="operator-strength">82 <small>/ 100 ukázkové skóre</small></span>
                <span className="operator-trend positive">↗ Ukázkový signál</span>
              </div>
              <div className="operator-row">
                <div className="operator-name"><span className="operator-logo northstar">N</span><span><strong>Northstar Play</strong><small>Fiktivní provozovatel · globální koncept</small></span></div>
                <span className="operator-focus"><i className="orange-bg" />Soutěže · ilustrační příklad</span>
                <span className="operator-strength">74 <small>/ 100 ukázkové skóre</small></span>
                <span className="operator-trend positive">↗ Ukázkový signál</span>
              </div>
              <div className="operator-row">
                <div className="operator-name"><span className="operator-logo fieldnote">F</span><span><strong>Fieldnote Sports</strong><small>Fiktivní provozovatel · globální koncept</small></span></div>
                <span className="operator-focus"><i className="blue-bg" />Sázky · ilustrační příklad</span>
                <span className="operator-strength">69 <small>/ 100 ukázkové skóre</small></span>
                <span className="operator-trend neutral">— Ukázkový signál</span>
              </div>
            </div>
            <p className="operator-disclaimer">Všechna skóre a profily provozovatelů jsou smyšlené ukázky a nevypovídají o ověřené aktivitě žádné společnosti.</p>
          </section>
          )}

          <footer className="page-footer"><span>ORBIT <b>·</b> CELOSVĚTOVÝ RADAR INOVACÍ</span><span>{dataMode === "live" ? "Neověřené kandidáty · omezený soubor zdrojů" : "Ukázková verze · živý sběr není aktivní"}</span></footer>
        </div>
      </main>
    </div>
  );
}

export default App;
