import { useEffect, useMemo, useState } from "react";
import AuthPanel from "./AuthPanel.jsx";
import {
  categories,
  categoryLabels,
  monitoringSources,
  regions,
  targetCategoryIds,
} from "./data.js";
import {
  directoryGroupLabels,
  directoryGroupOptions,
  directoryEntries,
  directoryTypeLabels,
  trackedEntities,
} from "./directory.js";
import { classifyProductRelevance } from "../scripts/classify.mjs";
import { supabase, supabaseConfiguration } from "./supabaseClient.js";

const UNKNOWN_ORGANIZATION = "__unknown__";
const UNKNOWN_ORGANIZATION_LABEL = "Identita neuvedena";

function LogoMark() {
  return (
    <svg viewBox="0 0 36 36" aria-hidden="true">
      <path d="M18 3.5 31 11v14L18 32.5 5 25V11L18 3.5Z" />
      <path d="m11.5 21 4.3-9 2.6 5 2.1-3.5 4 7.5h-13Z" />
    </svg>
  );
}

function regionName(id) {
  return regions.find((region) => region.id === id)?.label ?? "Region neurčen";
}

function formatDate(value, includeTime = false) {
  if (!value) return "Datum neuvedeno";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Datum neuvedeno";
  return date.toLocaleString("cs-CZ", includeTime
    ? { dateStyle: "long", timeStyle: "short" }
    : { dateStyle: "medium" });
}

function categoryName(category) {
  return categories.find((entry) => entry.id === category)?.label
    ?? categoryLabels[category]
    ?? categoryLabels.unassigned;
}

function categoryTone(category) {
  if (category === "community") return "community";
  if (category === "contests") return "contests";
  if (category === "bonuses") return "bonuses";
  return "other";
}

function relevanceLabel(item) {
  if (item.relevance_status === "high") return `Vysoká relevance · ${item.relevance_score}/100`;
  if (item.relevance_status === "medium") return `Střední relevance · ${item.relevance_score}/100`;
  if (item.relevance_status === "unassigned") return "Vyžaduje ruční posouzení";
  return "Mimo výběr";
}

function isRelevant(item) {
  return item.relevance_status === "high" || item.relevance_status === "medium";
}

function organizationNames(item) {
  const names = Array.isArray(item.organization_names)
    ? item.organization_names.filter((name) => typeof name === "string" && name.trim())
    : [];
  return names.length ? names : [UNKNOWN_ORGANIZATION_LABEL];
}

function belongsToOrganization(item, selectedOrganization) {
  if (selectedOrganization === UNKNOWN_ORGANIZATION) {
    return !Array.isArray(item.organization_names) || item.organization_names.length === 0;
  }
  return Array.isArray(item.organization_names) && item.organization_names.includes(selectedOrganization);
}

function imageUrls(item) {
  if (!Array.isArray(item.image_urls)) return [];
  return item.image_urls.filter((value) => {
    try {
      return new URL(value).protocol === "https:";
    } catch {
      return false;
    }
  });
}

function categoryMatches(item, selectedCategory) {
  if (selectedCategory === "all") return isRelevant(item);
  if (selectedCategory === "other") return !isRelevant(item) || !targetCategoryIds.includes(item.category);
  return isRelevant(item) && item.category === selectedCategory;
}

function displayOrganizationEvidence(item, name) {
  const evidence = item.organization_evidence ?? [];
  const index = organizationNames(item).indexOf(name);
  return index >= 0 ? evidence[index] : null;
}

function NewsCard({
  item,
  read,
  readPending,
  readStateLoading,
  readAvailable,
  onOpen,
  onOpenOrganization,
  onToggleRead,
  onLoginRequired,
  signedIn,
}) {
  const image = imageUrls(item)[0];
  const unknownOrganization = !item.organization_names?.length;

  return (
    <article className="news-card">
      {image ? (
        <button className="news-card-image" type="button" onClick={onOpen} aria-label={`Otevřít novinku: ${item.title}`}>
          <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" />
        </button>
      ) : (
        <button className="news-card-image news-card-image-empty" type="button" onClick={onOpen} aria-label={`Otevřít novinku: ${item.title}`}>
          <span aria-hidden="true">▧</span>
          <small>Zdroj nepřiložil obrázek</small>
        </button>
      )}

      <div className="news-card-body">
        <div className="news-card-tags">
          <span className={`category-badge ${categoryTone(item.category)}`}>{categoryName(item.category)}</span>
          <span className={`relevance-badge ${item.relevance_status}`}>{relevanceLabel(item)}</span>
          <span className="unverified-badge">Neověřená zpráva</span>
        </div>

        <button className="news-title-button" type="button" onClick={onOpen}>
          <h2>{item.title}</h2>
        </button>
        <p className="relevance-reason">{item.relevance_reason}</p>
        <p className="news-summary">{item.summary || "Zdroj RSS neposkytl shrnutí."}</p>

        <div className="news-organizations">
          <span className="field-label">Organizace</span>
          <div className="organization-chips">
            {organizationNames(item).map((name) => (
              <button
                className={`organization-chip ${unknownOrganization ? "unknown" : ""}`}
                key={name}
                type="button"
                onClick={() => onOpenOrganization(unknownOrganization ? UNKNOWN_ORGANIZATION : name)}
                title={unknownOrganization
                  ? "Ve zdrojových RSS metadatech nebyla nalezena jednoznačná identita."
                  : displayOrganizationEvidence(item, name) ?? "Identita převzatá z RSS."}
              >
                {name}
              </button>
            ))}
          </div>
          {unknownOrganization && <small className="identity-note">Identitu firmy ani startupu nelze ze zdroje bezpečně určit.</small>}
        </div>

        <div className="news-card-meta">
          <span>{item.source_name ?? "Zdroj neuveden"}</span>
          <time dateTime={item.published_at ?? undefined}>{formatDate(item.published_at)}</time>
        </div>

        <div className="news-card-actions">
          <button className="detail-link" type="button" onClick={onOpen}>Detail novinky <span aria-hidden="true">→</span></button>
          <button
            className={`read-state-button ${read ? "is-read" : ""}`}
            type="button"
            disabled={!readAvailable || readPending || readStateLoading}
            onClick={signedIn ? onToggleRead : onLoginRequired}
            title={!readAvailable ? "Sdílený stav bude dostupný po nastavení Supabase." : ""}
          >
            {readPending ? "Ukládám…" : readStateLoading ? "Načítám…" : read ? "Přečteno ✓" : "Označit přečteno"}
          </button>
        </div>
      </div>
    </article>
  );
}

function NewsList({
  items,
  readIds,
  readPendingIds,
  readStateLoading,
  readAvailable,
  signedIn,
  onOpen,
  onOpenOrganization,
  onToggleRead,
  onLoginRequired,
}) {
  if (!items.length) {
    return (
      <div className="empty-news">
        <span className="empty-news-icon" aria-hidden="true">⌕</span>
        <h2>Pro tento výběr tu zatím nejsou žádné novinky</h2>
        <p>Zkuste jiný filtr nebo vymažte hledání. Nezařazené zprávy jsou oddělené od tří sledovaných oblastí.</p>
      </div>
    );
  }

  return (
    <div className="news-grid">
      {items.map((item) => (
        <NewsCard
          key={item.id}
          item={item}
          read={readIds.has(item.id)}
          readPending={readPendingIds.has(item.id)}
          readStateLoading={readStateLoading}
          readAvailable={readAvailable}
          signedIn={signedIn}
          onOpen={() => onOpen(item.id)}
          onOpenOrganization={onOpenOrganization}
          onToggleRead={() => onToggleRead(item)}
          onLoginRequired={onLoginRequired}
        />
      ))}
    </div>
  );
}

function OrganizationDetail({ name, items, allItems, directoryEntry, onBack, onOpen, onOpenOrganization, ...readProps }) {
  const isUnknown = name === UNKNOWN_ORGANIZATION;
  const organizationNews = allItems.filter((item) => belongsToOrganization(item, name));
  const monitoringSource = directoryEntry?.monitoringSourceId
    ? monitoringSources.find((source) => source.id === directoryEntry.monitoringSourceId)
    : null;

  return (
    <section className="detail-page">
      <button className="back-button" type="button" onClick={onBack}>← Zpět na přehled</button>
      <div className="detail-heading organization-detail-heading">
        <span className="detail-kicker">{directoryEntry ? "PROFIL Z ADRESÁŘE" : "PROFIL ORGANIZACE PODLE RSS"}</span>
        <h1>{isUnknown ? UNKNOWN_ORGANIZATION_LABEL : name}</h1>
        <p>
          {isUnknown
            ? "Zdrojové položky neobsahují spolehlivou identifikaci konkrétní firmy nebo startupu. Zobrazené novinky proto nejsou přiřazeny k odhadnuté značce."
            : directoryEntry
              ? "Subjekt je uveden v adresáři podle dodaného seznamu. Zobrazené novinky se přiřazují pouze při výslovné identifikaci ve schváleném RSS."
              : "Přehled novinek, u kterých RSS výslovně uvádí tuto organizaci. Záznamy jsou převzaté ze zdroje a samy o sobě nepotvrzují deklarované inovace."}
        </p>
        {directoryEntry && (
          <div className="directory-profile-meta">
            <div>
              <span className="field-label">Zařazení v adresáři</span>
              <div className="directory-badges">
                {directoryEntry.segments.map((groupId) => (
                  <span className="directory-badge" key={groupId}>{directoryGroupLabels[groupId]}</span>
                ))}
              </div>
            </div>
            <div>
              <span className="field-label">Region</span>
              <strong>{directoryEntry.regions.map(regionName).join(", ")}</strong>
            </div>
            <div>
              <span className="field-label">Oddíly seznamu</span>
              <strong>{directoryEntry.sections.join(", ")}</strong>
            </div>
            {directoryEntry.interestTags.length > 0 && (
              <div>
                <span className="field-label">Oblasti zájmu z podkladu</span>
                <div className="directory-badges">
                  {directoryEntry.interestTags.map((tag) => <span className="directory-badge" key={tag}>{tag}</span>)}
                </div>
              </div>
            )}
            <p className="directory-monitoring-note">
              {monitoringSource
                ? monitoringSource.enabled
                  ? `Přímý schválený RSS zdroj: ${monitoringSource.name} (automatický import).`
                  : `Přímý zdroj ${monitoringSource.name} je pouze ruční watchlist; automatický import není zapnutý.`
                : "Přímý automatický feed tohoto subjektu není nastaven. Novinky se zde objeví pouze tehdy, když jej výslovně identifikuje některý ze schválených RSS zdrojů."}
            </p>
          </div>
        )}
        <div className="organization-stat">{organizationNews.length} {organizationNews.length === 1 ? "novinka" : "novinek"} v načteném archivu</div>
      </div>
      <NewsList items={items} onOpen={onOpen} onOpenOrganization={onOpenOrganization} {...readProps} />
    </section>
  );
}

function ArticleDetail({ item, onBack, onOpenOrganization }) {
  const images = imageUrls(item);
  const names = organizationNames(item);
  const hasIdentity = Boolean(item.organization_names?.length);

  return (
    <article className="detail-page article-detail">
      <button className="back-button" type="button" onClick={onBack}>← Zpět na novinky</button>
      <div className="detail-heading">
        <span className={`category-badge ${categoryTone(item.category)}`}>{categoryName(item.category)}</span>
        <span className="unverified-badge">Neověřená zpráva ze zdroje</span>
        <h1>{item.title}</h1>
        <div className="article-meta">
          <span>{item.source_name ?? "Zdroj neuveden"}</span>
          <time dateTime={item.published_at ?? undefined}>{formatDate(item.published_at, true)}</time>
        </div>
      </div>

      <div className="article-facts">
        <div>
          <span className="field-label">Firma / startup</span>
          <div className="organization-chips">
            {names.map((name) => (
              <button
                className={`organization-chip ${hasIdentity ? "" : "unknown"}`}
                key={name}
                type="button"
                onClick={() => onOpenOrganization(hasIdentity ? name : UNKNOWN_ORGANIZATION)}
              >
                {name}
              </button>
            ))}
          </div>
          {!hasIdentity && <small className="identity-note">RSS metadata organizaci neuvádějí; žádný subjekt nebyl odhadnut z textu článku.</small>}
          {hasIdentity && Array.isArray(item.organization_evidence) && item.organization_evidence.length > 0 && (
            <small className="identity-note">Identita podle RSS: {item.organization_evidence.join(", ")}.</small>
          )}
        </div>
        <div>
          <span className="field-label">Region</span>
          <strong>{regionName(item.region)}</strong>
        </div>
        <div>
          <span className="field-label">Datum publikace</span>
          <strong>{formatDate(item.published_at, true)}</strong>
        </div>
      </div>

      <section className={`article-relevance ${item.relevance_status}`}>
        <div className="article-section-heading">
          <h2>Relevance pro produktový rozvoj</h2>
          <span className={`relevance-badge ${item.relevance_status}`}>{relevanceLabel(item)}</span>
        </div>
        <p>{item.relevance_reason}</p>
        {item.relevance_evidence?.length > 0 && (
          <p className="relevance-evidence">Důkazy v titulku nebo RSS shrnutí: {item.relevance_evidence.join(", ")}.</p>
        )}
        {item.relevance_status === "unassigned" && (
          <p className="relevance-evidence">Tato položka je skrytá z hlavního přehledu a čeká na ruční posouzení.</p>
        )}
      </section>

      <section className="article-summary">
        <h2>Shrnutí ze zdroje</h2>
        <p>{item.summary || "RSS zdroj pro tuto novinku neposkytl shrnutí."}</p>
        <p className="article-limit-note">Zobrazené shrnutí pochází z RSS feedu. Celé znění otevřete u původního vydavatele.</p>
      </section>

      <section className="article-media">
        <div className="article-section-heading">
          <div>
            <h2>Obrázky a screenshoty</h2>
            <p>Zobrazeny jsou pouze obrázky, jejichž adresu poskytl RSS zdroj.</p>
          </div>
        </div>
        {images.length ? (
          <div className="article-image-grid">
            {images.map((image, index) => (
              <figure key={image}>
                <img src={image} alt={`Obrázek ${index + 1} připojený ke zprávě ve zdroji RSS`} loading="lazy" referrerPolicy="no-referrer" />
                <figcaption>Obrázek uvedený ve zdroji RSS</figcaption>
              </figure>
            ))}
          </div>
        ) : (
          <div className="no-image-state">
            <span aria-hidden="true">▧</span>
            <strong>Zdroj neposkytl obrázek ani screenshot.</strong>
            <p>Dashboard screenshoty webových stránek nevytváří. Otevřete původní článek, kde mohou být další média.</p>
          </div>
        )}
      </section>

      <div className="article-detail-actions">
        <a className="primary-link" href={item.canonical_url} target="_blank" rel="noreferrer">Otevřít původní článek ↗</a>
        {Array.isArray(item.category_evidence) && item.category_evidence.length > 0 && (
          <p>Zařazení podle RSS textu: {item.category_evidence.join(", ")}</p>
        )}
        {Array.isArray(item.region_evidence) && item.region_evidence.length > 0 && (
          <p>Region určen podle výslovné zmínky: {item.region_evidence.join(", ")}</p>
        )}
      </div>
    </article>
  );
}

function DirectoryCard({ entry, onOpenOrganization }) {
  const monitoringSource = entry.monitoringSourceId
    ? monitoringSources.find((source) => source.id === entry.monitoringSourceId)
    : null;
  const isOrganization = entry.recordTypes.includes("organization");
  const isSource = entry.recordTypes.includes("source");
  const trackingLabel = monitoringSource
    ? monitoringSource.enabled
      ? "RSS · automatický import"
      : "Ručně · bez automatického importu"
    : isOrganization
      ? isSource ? "Adresář · import nezapnut" : "Watchlist · bez přímého RSS"
      : "Katalog · import nezapnut";
  const description = monitoringSource
    ? monitoringSource.enabled
      ? "Odkaz a stav odpovídají existujícímu schválenému zdroji."
      : "Zdroj je v ručním watchlistu a automaticky se nestahuje."
    : isOrganization
      ? isSource
        ? "Jeden záznam zachovává roli subjektu i discovery zdroje; automatický sběr není zapnutý."
        : "Novinky se přiřadí pouze při výslovné identifikaci v některém ze schválených RSS zdrojů."
      : "Záznam je discovery zdroj z dodaného seznamu; automatický sběr není zapnutý.";
  const title = isOrganization ? (
    <button type="button" onClick={() => onOpenOrganization(entry.name)}>{entry.name}</button>
  ) : monitoringSource?.url ? (
    <a href={monitoringSource.url} target="_blank" rel="noreferrer">
      {entry.name}<span aria-hidden="true"> ↗</span>
    </a>
  ) : (
    <span>{entry.name}</span>
  );

  return (
    <article className="directory-card">
      <div className="directory-card-top">
        {entry.recordTypes.map((recordType) => (
          <span className={`directory-record-type ${recordType}`} key={recordType}>
            {recordType === "organization" ? "SUBJEKT" : "ZDROJ"}
          </span>
        ))}
        <span className={`directory-monitoring ${monitoringSource?.enabled ? "automatic" : ""}`}>{trackingLabel}</span>
      </div>
      <h2>{title}</h2>
      {isOrganization && monitoringSource?.url && (
        <a className="directory-source-link" href={monitoringSource.url} target="_blank" rel="noreferrer">
          Otevřít související zdroj ↗
        </a>
      )}
      <div className="directory-badges">
        {entry.segments.map((groupId) => (
          <span className="directory-badge" key={groupId}>{directoryGroupLabels[groupId]}</span>
        ))}
      </div>
      <div className="directory-card-facts">
        <span><strong>Region:</strong> {entry.regions.map(regionName).join(", ")}</span>
        <span><strong>Sekce:</strong> {entry.sections.join(", ")}</span>
      </div>
      {entry.interestTags.length > 0 && (
        <div className="directory-interest-tags">
          {entry.interestTags.map((tag) => <span key={tag}>{tag}</span>)}
        </div>
      )}
      <p className="directory-card-note">{description}</p>
    </article>
  );
}

function DirectoryPage({ onOpenOrganization }) {
  const [query, setQuery] = useState("");
  const [selectedType, setSelectedType] = useState("all");
  const [selectedGroup, setSelectedGroup] = useState("all");
  const [selectedRegion, setSelectedRegion] = useState("all");
  const entries = directoryEntries;
  const normalizedQuery = query.trim().toLocaleLowerCase("cs-CZ");
  const visibleEntries = entries
    .filter((entry) => selectedType === "all" || entry.recordTypes.includes(selectedType))
    .filter((entry) => selectedGroup === "all" || entry.segments.includes(selectedGroup))
    .filter((entry) => selectedRegion === "all" || entry.regions.includes(selectedRegion))
    .filter((entry) => {
      if (!normalizedQuery) return true;
      const searchText = [
        entry.name,
        ...entry.segments.map((groupId) => directoryGroupLabels[groupId]),
        ...entry.interestTags,
        ...entry.regions.map(regionName),
      ].join(" ").toLocaleLowerCase("cs-CZ");
      return searchText.includes(normalizedQuery);
    })
    .sort((left, right) => {
      const leftIsOrganization = left.recordTypes.includes("organization");
      const rightIsOrganization = right.recordTypes.includes("organization");
      if (leftIsOrganization !== rightIsOrganization) return leftIsOrganization ? -1 : 1;
      const sectionDifference = Math.min(...left.sections) - Math.min(...right.sections);
      return sectionDifference || left.name.localeCompare(right.name, "cs");
    });

  return (
    <section className="directory-page">
      <div className="page-intro">
        <div>
          <span className="eyebrow">ADRESÁŘ · DODANÝ SEZNAM</span>
          <h1>Firmy, platformy a zdroje</h1>
          <p>
            Adresář zahrnuje subjekty z oddílů 1–6 a discovery zdroje z oddílů 7–10.
            Samotné zařazení není tvrzením o aktuálních funkcích ani o automatickém monitoringu.
          </p>
        </div>
        <div className="intro-count">
          <strong>{visibleEntries.length}</strong>
          <span>z {entries.length} záznamů odpovídá filtrům</span>
        </div>
      </div>

      <div className="directory-safety-note">
        Přehled se zaměřuje na komunitu, soutěže a zákaznické výhody; nesleduje mechaniky podporující nadměrné hraní nebo utrácení.
      </div>

      <section className="directory-toolbar" aria-label="Filtry adresáře">
        <label className="search-field">
          <span aria-hidden="true">⌕</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Hledat název, oblast nebo zájem"
            aria-label="Hledat v adresáři"
          />
        </label>
        <label className="select-field">
          <span>Typ</span>
          <select value={selectedType} onChange={(event) => setSelectedType(event.target.value)}>
            {Object.entries(directoryTypeLabels).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
          </select>
        </label>
        <label className="select-field">
          <span>Skupina</span>
          <select value={selectedGroup} onChange={(event) => setSelectedGroup(event.target.value)}>
            <option value="all">Všechny skupiny</option>
            {directoryGroupOptions.map((group) => <option value={group.id} key={group.id}>{group.label}</option>)}
          </select>
        </label>
        <label className="select-field">
          <span>Region</span>
          <select value={selectedRegion} onChange={(event) => setSelectedRegion(event.target.value)}>
            {regions.map((region) => <option value={region.id} key={region.id}>{region.label}</option>)}
          </select>
        </label>
      </section>

      {visibleEntries.length ? (
        <div className="directory-grid">
          {visibleEntries.map((entry) => (
            <DirectoryCard key={entry.id} entry={entry} onOpenOrganization={onOpenOrganization} />
          ))}
        </div>
      ) : (
        <div className="empty-news">
          <span className="empty-news-icon" aria-hidden="true">⌕</span>
          <h2>Pro tento výběr tu nic není</h2>
          <p>Zkuste změnit typ, skupinu, region nebo hledaný výraz.</p>
        </div>
      )}
    </section>
  );
}

function App() {
  const [items, setItems] = useState([]);
  const [dataState, setDataState] = useState(supabase
    ? "loading"
    : supabaseConfiguration === "invalid" ? "invalid" : "unconfigured");
  const [monitorStatus, setMonitorStatus] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedRegion, setSelectedRegion] = useState("all");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedOrganization, setSelectedOrganization] = useState(null);
  const [selectedArticleId, setSelectedArticleId] = useState(null);
  const [user, setUser] = useState(null);
  const [readIds, setReadIds] = useState(() => new Set());
  const [readPendingIds, setReadPendingIds] = useState(() => new Set());
  const [readStateLoading, setReadStateLoading] = useState(false);
  const [readError, setReadError] = useState("");
  const [authPrompt, setAuthPrompt] = useState(false);
  const [activeView, setActiveView] = useState("news");

  useEffect(() => {
    if (!supabase) return undefined;
    let active = true;

    async function loadPublicData() {
      try {
        const [itemsResult, statusResult] = await Promise.all([
          supabase
            .from("innovations")
            .select("id, source_id, source_name, canonical_url, title, summary, organization_names, organization_evidence, image_urls, published_at, category, category_evidence, region, region_evidence, verification_status")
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
        setItems((itemsResult.data ?? []).map((item) => ({
          ...item,
          ...classifyProductRelevance(item),
        })));
        setMonitorStatus(statusResult.data);
        setDataState("ready");
      } catch (error) {
        if (!active) return;
        setLoadError(error.message);
        setDataState("error");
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
      if (!active) return;
      setUser(session?.user ?? null);
      setAuthPrompt(false);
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
    if (!supabase || dataState !== "ready" || !user) {
      setReadStateLoading(false);
      return undefined;
    }

    const ids = items.map((item) => item.id);
    if (!ids.length) {
      setReadStateLoading(false);
      return undefined;
    }

    let active = true;
    setReadStateLoading(true);
    supabase
      .from("user_innovation_state")
      .select("innovation_id")
      .eq("user_id", user.id)
      .in("innovation_id", ids)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setReadError(`Stav přečtení se nepodařilo načíst: ${error.message}`);
        } else {
          setReadIds(new Set((data ?? []).map((row) => row.innovation_id)));
        }
        setReadStateLoading(false);
      })
      .catch((error) => {
        if (!active) return;
        setReadError(`Stav přečtení se nepodařilo načíst: ${error.message}`);
        setReadStateLoading(false);
      });

    return () => {
      active = false;
    };
  }, [dataState, user?.id, items]);

  const selectedArticle = items.find((item) => item.id === selectedArticleId) ?? null;

  const filteredItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("cs-CZ");
    const baseItems = selectedOrganization
      ? items.filter((item) => belongsToOrganization(item, selectedOrganization))
      : items;

    return baseItems.filter((item) => {
      if (!categoryMatches(item, selectedCategory)) return false;
      if (selectedRegion !== "all" && item.region !== selectedRegion) return false;
      if (unreadOnly && readIds.has(item.id)) return false;
      if (!query) return true;
      const searchText = [
        item.title,
        item.summary,
        item.relevance_reason,
        ...(item.relevance_evidence ?? []),
        item.source_name,
        ...(item.organization_names ?? []),
        categoryName(item.category),
        regions.find((region) => region.id === item.region)?.label,
      ].filter(Boolean).join(" ").toLocaleLowerCase("cs-CZ");
      return searchText.includes(query);
    });
  }, [items, selectedOrganization, selectedCategory, selectedRegion, unreadOnly, readIds, search]);

  async function toggleRead(item) {
    if (!supabase || dataState !== "ready" || !user) {
      setAuthPrompt(true);
      return;
    }

    setReadError("");
    setReadPendingIds((current) => new Set(current).add(item.id));
    const wasRead = readIds.has(item.id);
    try {
      const result = wasRead
        ? await supabase
            .from("user_innovation_state")
            .delete()
            .eq("user_id", user.id)
            .eq("innovation_id", item.id)
        : await supabase
            .from("user_innovation_state")
            .upsert(
              { user_id: user.id, innovation_id: item.id, read_at: new Date().toISOString() },
              { onConflict: "user_id,innovation_id" },
            );
      if (result.error) throw result.error;
      setReadIds((current) => {
        const next = new Set(current);
        if (wasRead) next.delete(item.id);
        else next.add(item.id);
        return next;
      });
    } catch (error) {
      setReadError(`Změnu stavu se nepodařilo uložit: ${error.message}`);
    } finally {
      setReadPendingIds((current) => {
        const next = new Set(current);
        next.delete(item.id);
        return next;
      });
    }
  }

  function handleUnreadFilter() {
    if (!user) {
      setAuthPrompt(true);
      return;
    }
    setUnreadOnly((current) => !current);
  }

  function openOrganization(name) {
    setActiveView("news");
    setSelectedOrganization(name);
    setSelectedArticleId(null);
    setSelectedCategory("all");
    setSelectedRegion("all");
    setUnreadOnly(false);
    setSearch("");
  }

  function goHome() {
    setActiveView("news");
    setSelectedOrganization(null);
    setSelectedArticleId(null);
  }

  function openDirectory() {
    setActiveView("directory");
    setSelectedOrganization(null);
    setSelectedArticleId(null);
  }

  const statusMessage = (() => {
    if (dataState === "unconfigured") return "Supabase není nastavené. Živé novinky, týdenní import i synchronizace přečtených čekají na konfiguraci.";
    if (dataState === "invalid") return "Supabase konfigurace není platná. Novinky se nenačítají.";
    if (dataState === "loading") return "Načítám novinky z veřejné databáze.";
    if (dataState === "error") return `Databázi se nepodařilo načíst. ${loadError}`;
    if (!monitorStatus?.last_success_at && monitorStatus?.last_attempted_at && !monitorStatus.last_run_ok) {
      return `Poslední pokus o import (${formatDate(monitorStatus.last_attempted_at)}) nebyl úspěšný.`;
    }
    if (!monitorStatus?.last_success_at) return "Databáze je dostupná, první úspěšný import RSS ale ještě neproběhl.";
    if (!monitorStatus.last_run_ok) {
      return `Poslední import nebyl úplný (${monitorStatus.failed_source_count ?? 0} zdrojů selhalo). Poslední úspěšný: ${formatDate(monitorStatus.last_success_at)}.`;
    }
    const isStale = Date.now() - new Date(monitorStatus.last_success_at).getTime() > 9 * 24 * 60 * 60 * 1000;
    if (isStale) return `Import je opožděný. Naposledy úspěšně: ${formatDate(monitorStatus.last_success_at)}.`;
    return `Poslední úspěšný import: ${formatDate(monitorStatus.last_success_at)}. Zprávy jsou neověřené RSS podněty.`;
  })();

  const counts = {
    all: items.filter(isRelevant).length,
    community: items.filter((item) => isRelevant(item) && item.category === "community").length,
    contests: items.filter((item) => isRelevant(item) && item.category === "contests").length,
    bonuses: items.filter((item) => isRelevant(item) && item.category === "bonuses").length,
    other: items.filter((item) => !isRelevant(item) || !targetCategoryIds.includes(item.category)).length,
  };
  const showOther = selectedCategory === "other";

  return (
    <div className="news-app">
      <header className="app-header">
        <button className="brand" type="button" onClick={goHome} aria-label="Zpět na přehled novinek">
          <span className="brand-mark"><LogoMark /></span>
          <span>orbit<span className="brand-period">.</span></span>
        </button>
        <nav className="header-links" aria-label="Hlavní navigace">
          <button
            className={activeView === "news" && !selectedOrganization && !selectedArticle ? "active" : ""}
            type="button"
            onClick={goHome}
          >
            Novinky
          </button>
          <button
            className={activeView === "directory" && !selectedOrganization ? "active" : ""}
            type="button"
            onClick={openDirectory}
          >
            Adresář
          </button>
          {activeView === "news" && !selectedOrganization && !selectedArticle && <a href="#sources">Sledované zdroje</a>}
        </nav>
        <AuthPanel
          supabase={supabase}
          user={user}
          forceOpen={authPrompt}
          onDismiss={() => setAuthPrompt(false)}
        />
      </header>

      <main className="page-content">
        <div className={`collection-status ${dataState}`}>
          <span className="status-dot" aria-hidden="true" />
          <p><strong>{dataState === "ready" ? "Stav novinek" : dataState === "loading" ? "Načítání" : "Import neaktivní"}</strong>{statusMessage}</p>
        </div>

        {selectedArticle ? (
          <ArticleDetail
            item={selectedArticle}
            onBack={() => setSelectedArticleId(null)}
            onOpenOrganization={openOrganization}
          />
        ) : selectedOrganization ? (
          <OrganizationDetail
            name={selectedOrganization}
            items={filteredItems}
            allItems={items}
            directoryEntry={trackedEntities.find((entry) => entry.name === selectedOrganization)}
            onBack={goHome}
            onOpen={setSelectedArticleId}
            onOpenOrganization={openOrganization}
            readIds={readIds}
            readPendingIds={readPendingIds}
            readStateLoading={readStateLoading}
            readAvailable={dataState === "ready" && Boolean(supabase)}
            signedIn={Boolean(user)}
            onToggleRead={toggleRead}
            onLoginRequired={() => setAuthPrompt(true)}
          />
        ) : activeView === "directory" ? (
          <DirectoryPage onOpenOrganization={openOrganization} />
        ) : (
          <>
            <section className="page-intro">
              <div>
                <span className="eyebrow">SLEDOVANÉ ZDROJE · OMEZENÝ VÝBĚR</span>
                <h1>Podněty pro rozvoj produktů</h1>
                <p>Zobrazujeme jen zprávy s doloženým signálem relevantní produktové mechaniky. Hodnocení vychází pouze z titulku a shrnutí RSS; neznamená ověření inovace.</p>
              </div>
              <div className="intro-count">
                <strong>{counts.all}</strong>
                <span>relevantních podnětů z načteného archivu</span>
              </div>
            </section>

            <section className="news-toolbar" aria-label="Filtry novinek">
              <div className="category-tabs" role="tablist" aria-label="Kategorie novinek">
                {categories.map((category) => (
                  <button
                    className={selectedCategory === category.id ? "active" : ""}
                    key={category.id}
                    type="button"
                    role="tab"
                    aria-selected={selectedCategory === category.id}
                    onClick={() => setSelectedCategory(category.id)}
                  >
                    {category.label}<span>{counts[category.id] ?? 0}</span>
                  </button>
                ))}
              </div>
              <div className="filter-row">
                <label className="search-field">
                  <span aria-hidden="true">⌕</span>
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Hledat novinky nebo firmy"
                    aria-label="Hledat novinky nebo firmy"
                  />
                </label>
                <label className="select-field">
                  <span>Region</span>
                  <select value={selectedRegion} onChange={(event) => setSelectedRegion(event.target.value)}>
                    {regions.map((region) => <option value={region.id} key={region.id}>{region.label}</option>)}
                  </select>
                </label>
                <button
                  className={`unread-filter ${unreadOnly ? "active" : ""}`}
                  type="button"
                  disabled={dataState !== "ready" || readStateLoading}
                  aria-pressed={unreadOnly}
                  onClick={handleUnreadFilter}
                >
                  {unreadOnly ? "Jen nezpracované ✓" : "Jen nezpracované"}
                </button>
              </div>
            </section>

            {showOther && (
              <p className="other-category-note">
                Archiv obsahuje vyřazené zprávy bez doložené produktové mechaniky, položky s nedostatkem podkladů k ručnímu posouzení a relevantní podněty, které nešlo jednoznačně zařadit do komunity, soutěží nebo bonusů.
              </p>
            )}
            {readError && <p className="inline-error" role="alert">{readError}</p>}
            {!user && dataState === "ready" && (
              <p className="read-state-note">Pro uložení přečtených položek a synchronizaci mezi zařízeními se přihlaste vpravo nahoře.</p>
            )}
            {dataState === "ready" ? (
              <NewsList
                items={filteredItems}
                readIds={readIds}
                readPendingIds={readPendingIds}
                readStateLoading={readStateLoading}
                readAvailable={Boolean(supabase)}
                signedIn={Boolean(user)}
                onOpen={setSelectedArticleId}
                onOpenOrganization={openOrganization}
                onToggleRead={toggleRead}
                onLoginRequired={() => setAuthPrompt(true)}
              />
            ) : (
              <div className="empty-news">
                <span className="empty-news-icon" aria-hidden="true">{dataState === "loading" ? "◌" : "▤"}</span>
                <h2>{dataState === "loading" ? "Načítají se novinky" : "Žádné novinky nejsou připojené"}</h2>
                <p>
                  {dataState === "unconfigured"
                    ? "Aplikace nezobrazuje smyšlené příklady. Po nastavení Supabase a spuštění prvního importu se zde objeví skutečné RSS položky."
                    : dataState === "invalid"
                      ? "Zkontrolujte veřejné proměnné Supabase při sestavení aplikace."
                      : dataState === "error"
                        ? "Ověřte připojení k Supabase, spuštění databázového schématu a pravidla veřejného čtení."
                        : "Počkejte na načtení veřejného archivu."}
                </p>
              </div>
            )}

            <section className="sources-section" id="sources">
              <div className="section-title-row">
                <div>
                  <span className="eyebrow">POUZE SCHVÁLENÉ ZDROJE</span>
                  <h2>Odkud novinky pocházejí</h2>
                </div>
                <span className="coverage-note">Omezené pokrytí, nikoli celý svět</span>
              </div>
              <div className="source-list">
                {monitoringSources.map((source) => (
                  <a className="source-item" href={source.url} target="_blank" rel="noreferrer" key={source.id}>
                    <span className={`source-type ${source.enabled ? "automatic" : "manual"}`}>{source.enabled ? "RSS" : "RUČNĚ"}</span>
                    <strong>{source.name}</strong>
                    <span>{source.enabled ? "Automatický import" : "Watchlist bez automatického sběru"}</span>
                    <span aria-hidden="true">↗</span>
                  </a>
                ))}
              </div>
            </section>
          </>
        )}

        {selectedArticle && readError && <p className="inline-error" role="alert">{readError}</p>}
        <footer className="page-footer">
          <span>ORBIT · ZPRÁVY Z ODVĚTVÍ</span>
          <span>RSS metadata · neověřené podněty · bez úplného globálního pokrytí</span>
        </footer>
      </main>
    </div>
  );
}

export default App;
