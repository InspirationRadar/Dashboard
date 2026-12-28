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
        <button className="more-button" aria-label={`More about ${signal.title}`}>
          ···
        </button>
      </div>
      <h3>{signal.title}</h3>
      <p className="signal-description">{signal.description}</p>
      <div className="signal-score">
        <div className="score-meta">
          <span>Demo signal strength</span>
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
        <a className="brand" href="#overview" aria-label="Orbit dashboard home">
          <span className="brand-mark"><LogoMark /></span>
          <span>orbit<span className="brand-period">.</span></span>
        </a>

        <div className="workspace-switcher">
          <span className="workspace-avatar">G</span>
          <span className="workspace-copy">
            <strong>Global watch</strong>
            <small>Innovation workspace</small>
          </span>
          <span className="switcher-caret">⌄</span>
        </div>

        <div className="sidebar-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          <a className="nav-item active" href="#overview"><span>◫</span> Overview</a>
          <a className="nav-item" href="#signals"><span>◈</span> Signal library <span className="nav-count">04</span></a>
          <a className="nav-item" href="#operators"><span>▤</span> Operators</a>
        </nav>

        <div className="sidebar-label category-label">CATEGORIES</div>
        <nav className="category-nav" aria-label="Signal categories">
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
            <span><strong>Need a hand?</strong><small>Explore the guide</small></span>
            <span className="help-arrow">↗</span>
          </div>
          <div className="profile">
            <div className="profile-avatar">JD</div>
            <span><strong>Jordan Davis</strong><small>Analyst</small></span>
            <span className="profile-menu">···</span>
          </div>
        </div>
      </aside>

      <main className="main-content" id="overview">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><b>/</b><strong>Overview</strong></div>
          <div className="topbar-actions">
            <span className="demo-status"><span /> Demo dataset</span>
            <button className="icon-button" aria-label="Notifications">♧<i /></button>
            <div className="top-avatar">JD</div>
          </div>
        </header>

        <div className="content-wrap">
          <section className="page-heading">
            <div>
              <div className="eyebrow"><span className="eyebrow-line" /> GLOBAL INNOVATION RADAR</div>
              <h1>See what’s shaping<br className="desktop-break" /> the next play.</h1>
              <p className="page-subtitle">A clearer view of product moves across the sports betting landscape.</p>
            </div>
            <div className="heading-actions">
              <button className="date-button"><span className="calendar-icon">▦</span> Demo snapshot <span className="caret">⌄</span></button>
              <button className="export-button"><span>↥</span> Export view</button>
            </div>
          </section>

          <div className="demo-banner">
            <span className="demo-banner-icon">i</span>
            <p><strong>Illustrative demo data</strong> — these sample signals and scores are fictional examples, not verified market research. No live sources are connected.</p>
            <span className="banner-scope">GLOBAL SCOPE</span>
          </div>

          <section className="metrics-grid" aria-label="Illustrative overview metrics">
            <article className="metric-card">
              <div className="metric-card-heading"><span>Demo signal cards</span><span className="metric-icon blue">◈</span></div>
              <div className="metric-value">04 <span className="metric-change positive">example set</span></div>
              <div className="metric-caption">Illustrative records <span>·</span> not live tracking</div>
              <MiniBars active />
            </article>
            <article className="metric-card">
              <div className="metric-card-heading"><span>Categories covered</span><span className="metric-icon violet">▦</span></div>
              <div className="metric-value">04 <span className="metric-secondary">of 04</span></div>
              <div className="metric-caption">Betting, contests, community, bonuses</div>
              <div className="coverage-dots"><i /><i /><i /><i /></div>
            </article>
            <article className="metric-card">
              <div className="metric-card-heading"><span>Region templates</span><span className="metric-icon orange">◎</span></div>
              <div className="metric-value">06</div>
              <div className="metric-caption">Potential regions for future monitoring</div>
              <div className="market-pills"><span>EU</span><span>LATAM</span><span>APAC</span><span>+3</span></div>
            </article>
            <article className="metric-card">
              <div className="metric-card-heading"><span>Momentum index</span><span className="metric-icon green">↗</span></div>
              <div className="metric-value">74<span className="metric-out-of">/100</span></div>
              <div className="metric-caption">Illustrative score, not a market measure</div>
              <div className="momentum-line"><svg viewBox="0 0 250 30" preserveAspectRatio="none" aria-hidden="true"><path d="M0 24 C18 23 22 17 42 19 S66 24 83 16 107 19 124 12 148 17 164 10 184 14 201 8 226 13 250 2" /></svg></div>
            </article>
          </section>

          <section className="category-section" aria-labelledby="category-title">
            <div className="section-heading">
            <div><h2 id="category-title">Innovation by category</h2><p>Illustrative sample scores by theme · 0–10 scale</p></div>
              <button className="text-button">View breakdown <span>→</span></button>
            </div>
            <div className="category-metrics">
              {categoryMetrics.map((metric) => (
                <button
                  className={`category-metric ${selectedCategory === metric.category ? "selected" : ""}`}
                  key={metric.category}
                  onClick={() => setSelectedCategory(selectedCategory === metric.category ? "all" : metric.category)}
                >
                  <div className="category-metric-title"><span className={`category-dot ${metric.color}`} />{metric.label}<span className="metric-arrow">↗</span></div>
                  <div className="category-metric-value">{metric.value}<small> / 10 demo score</small></div>
                  <div className="category-metric-footer"><span className="metric-change neutral">DEMO</span><span>not verified activity</span></div>
                  <MiniBars active={selectedCategory === metric.category} />
                </button>
              ))}
            </div>
          </section>

          <section className="signals-section" id="signals" aria-labelledby="signals-title">
            <div className="section-heading signals-heading">
              <div><h2 id="signals-title">Emerging signals</h2><p>Recent examples to spark your next conversation</p></div>
              <div className="signal-controls">
                <label className="search-box">
                  <span>⌕</span>
                  <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search signals..." aria-label="Search signals" />
                  <kbd>⌘ K</kbd>
                </label>
                <button className="filter-button" onClick={() => setSelectedCategory("all")}><span>☷</span> Filter <span className="caret">⌄</span></button>
              </div>
            </div>
            <div className="signal-tabs" role="tablist" aria-label="Filter signals by category">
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
              <div className="empty-state"><span>⌕</span><strong>No matching demo signals</strong><p>Try another search or category.</p></div>
            )}
          </section>

          <section className="operators-section" id="operators">
            <div className="section-heading">
              <div><h2>Operator watchlist</h2><p>Example profiles · illustrative only</p></div>
              <button className="text-button">Explore operators <span>→</span></button>
            </div>
            <div className="operator-list">
              <div className="operator-row">
                <div className="operator-name"><span className="operator-logo tipsport">T</span><span><strong>Tipsport</strong><small>Example profile · Central Europe</small></span></div>
                <span className="operator-focus"><i className="violet-bg" />Community · illustrative</span>
                <span className="operator-strength">82 <small>/ 100 demo score</small></span>
                <span className="operator-trend positive">↗ Example signal</span>
              </div>
              <div className="operator-row">
                <div className="operator-name"><span className="operator-logo northstar">N</span><span><strong>Northstar Play</strong><small>Fictional operator · global concept</small></span></div>
                <span className="operator-focus"><i className="orange-bg" />Contests · illustrative</span>
                <span className="operator-strength">74 <small>/ 100 demo score</small></span>
                <span className="operator-trend positive">↗ Example signal</span>
              </div>
              <div className="operator-row">
                <div className="operator-name"><span className="operator-logo fieldnote">F</span><span><strong>Fieldnote Sports</strong><small>Fictional operator · global concept</small></span></div>
                <span className="operator-focus"><i className="blue-bg" />Betting · illustrative</span>
                <span className="operator-strength">69 <small>/ 100 demo score</small></span>
                <span className="operator-trend neutral">— Example signal</span>
              </div>
            </div>
            <p className="operator-disclaimer">All operator scores and profiles shown here are fictional demo content; they do not represent verified company activity.</p>
          </section>

          <footer className="page-footer"><span>ORBIT <b>·</b> GLOBAL INNOVATION RADAR</span><span>Demo experience <b>·</b> No live market data connected</span></footer>
        </div>
      </main>
    </div>
  );
}

export default App;
