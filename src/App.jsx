import { useMemo, useState } from "react";
import { categories, categoryMetrics, signals } from "./data.js";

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

function SignalCard({ signal }) {
  return (
    <article className="signal-card">
      <div className="signal-card-top">
        <span className={`signal-icon ${signal.color}`}>{signal.icon}</span>
        <span className={`signal-tag ${signal.color}`}>{signal.status}</span>
        <button className="more-button" aria-label={`Další informace: ${signal.title}`}>
          ···
        </button>
      </div>
      <h3>{signal.title}</h3>
      <p className="signal-description">{signal.description}</p>
      <div className="signal-score">
        <div className="score-meta">
          <span>Síla ukázkového signálu</span>
          <strong>{signal.score}</strong>
        </div>
        <div className="score-track">
          <span className={signal.color} style={{ width: `${signal.score}%` }} />
        </div>
      </div>
      <div className="signal-card-footer">
        <span>{signal.operator}</span>
        <span>{signal.market}</span>
      </div>
    </article>
  );
}

function App() {
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [search, setSearch] = useState("");

  const visibleSignals = useMemo(() => {
    const query = search.trim().toLowerCase();
    return signals.filter((signal) => {
      const matchesCategory =
        selectedCategory === "all" || signal.category === selectedCategory;
      const matchesQuery =
        !query ||
        `${signal.title} ${signal.description} ${signal.operator} ${signal.market}`
          .toLowerCase()
          .includes(query);
      return matchesCategory && matchesQuery;
    });
  }, [selectedCategory, search]);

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
          <a className="nav-item" href="#signals"><span>◈</span> Knihovna signálů <span className="nav-count">04</span></a>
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
                {signals.filter((signal) => signal.category === category.id).length}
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
          <div className="profile">
            <div className="profile-avatar">JN</div>
            <span><strong>Jana Nováková</strong><small>Analytička</small></span>
            <span className="profile-menu">···</span>
          </div>
        </div>
      </aside>

      <main className="main-content" id="overview">
        <header className="topbar">
          <div className="breadcrumbs"><span>Pracovní prostor</span><b>/</b><strong>Přehled</strong></div>
          <div className="topbar-actions">
            <span className="demo-status"><span /> Ukázková data</span>
            <button className="icon-button" aria-label="Upozornění">♧<i /></button>
            <div className="top-avatar">JN</div>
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
            <p><strong>Ilustrační ukázková data</strong> — zobrazené signály a skóre jsou smyšlené příklady, nikoli ověřený průzkum trhu. Nejsou připojené žádné živé zdroje.</p>
            <span className="banner-scope">CELÝ SVĚT</span>
          </div>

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

          <section className="category-section" aria-labelledby="category-title">
            <div className="section-heading">
            <div><h2 id="category-title">Inovace podle oblasti</h2><p>Ilustrační skóre oblastí · stupnice 0–10</p></div>
              <button className="text-button">Zobrazit podrobnosti <span>→</span></button>
            </div>
            <div className="category-metrics">
              {categoryMetrics.map((metric) => (
                <button
                  className={`category-metric ${selectedCategory === metric.category ? "selected" : ""}`}
                  key={metric.category}
                  onClick={() => setSelectedCategory(selectedCategory === metric.category ? "all" : metric.category)}
                >
                  <div className="category-metric-title"><span className={`category-dot ${metric.color}`} />{metric.label}<span className="metric-arrow">↗</span></div>
                  <div className="category-metric-value">{metric.value}<small> / 10 ukázkové skóre</small></div>
                  <div className="category-metric-footer"><span className="metric-change neutral">UKÁZKA</span><span>nejde o ověřenou aktivitu</span></div>
                  <MiniBars active={selectedCategory === metric.category} />
                </button>
              ))}
            </div>
          </section>

          <section className="signals-section" id="signals" aria-labelledby="signals-title">
            <div className="section-heading signals-heading">
              <div><h2 id="signals-title">Nové signály</h2><p>Ukázkové nápady pro další diskusi</p></div>
              <div className="signal-controls">
                <label className="search-box">
                  <span>⌕</span>
                  <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Hledat signály..." aria-label="Hledat signály" />
                  <kbd>⌘ K</kbd>
                </label>
                <button className="filter-button" onClick={() => setSelectedCategory("all")}><span>☷</span> Zrušit filtr <span className="caret">⌄</span></button>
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
                  {category.label}{category.id === "all" && <span>{signals.length}</span>}
                </button>
              ))}
            </div>
            {visibleSignals.length > 0 ? (
              <div className="signal-grid">{visibleSignals.map((signal) => <SignalCard key={signal.id} signal={signal} />)}</div>
            ) : (
              <div className="empty-state"><span>⌕</span><strong>Žádné odpovídající ukázkové signály</strong><p>Zkuste jiné hledání nebo oblast.</p></div>
            )}
          </section>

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

          <footer className="page-footer"><span>ORBIT <b>·</b> CELOSVĚTOVÝ RADAR INOVACÍ</span><span>Ukázková verze <b>·</b> Bez připojení k živým tržním datům</span></footer>
        </div>
      </main>
    </div>
  );
}

export default App;
