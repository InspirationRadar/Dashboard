const CATEGORY_RULES = [
  {
    id: "betting",
    terms: ["sportsbook", "sports betting", "sports-betting", "wagering", "live betting", "in-play betting", "betting app", "bet slip"],
  },
  {
    id: "contests",
    terms: ["contest", "contests", "pick'em", "pick em", "leaderboard", "prediction game", "fantasy contest", "prediction contest", "tipster contest", "customer competition", "player competition"],
  },
  {
    id: "community",
    terms: ["community", "fan engagement", "fan experience", "fan-led", "fan led", "social betting", "watch party"],
  },
  {
    id: "bonuses",
    terms: ["customer bonus", "player bonus", "bonus offer", "welcome bonus", "deposit bonus", "free bet", "free bets", "welcome offer", "promotional offer", "loyalty reward", "customer reward", "player reward", "odds boost"],
  },
];

const REGION_RULES = [
  {
    id: "europe",
    terms: ["Europe", "European", "United Kingdom", "UK", "Britain", "British", "England", "Scotland", "Wales", "Ireland", "Malta", "Finland", "Sweden", "Denmark", "Norway", "Italy", "Spain", "Germany", "Netherlands", "France", "Portugal", "Poland", "Greece", "Croatia", "Romania", "Austria", "Belgium", "Switzerland", "Czech Republic", "Czechia"],
  },
  {
    id: "north_america",
    terms: ["North America", "United States", "U.S.", "USA", "Canada"],
  },
  {
    id: "latin_america",
    terms: ["Latin America", "Brazil", "Argentina", "Mexico", "Colombia", "Chile", "Peru", "Uruguay", "Paraguay", "Ecuador", "Costa Rica", "Dominican Republic"],
  },
  {
    id: "asia_pacific",
    terms: ["Asia-Pacific", "Asia Pacific", "Australia", "New Zealand", "Japan", "Philippines", "India", "Singapore", "Vietnam", "Thailand", "Indonesia", "Malaysia", "Hong Kong", "South Korea"],
  },
  {
    id: "africa",
    terms: ["Africa", "South Africa", "Nigeria", "Kenya", "Ghana", "Uganda", "Tanzania", "Egypt", "Morocco"],
  },
  {
    id: "global",
    terms: ["global", "worldwide", "international"],
  },
];

const RELEVANCE_MECHANICS = [
  {
    label: "komunita a sociální funkce",
    terms: ["community", "communities", "fan engagement", "fan experience", "fan-led", "fan led", "watch party", "social betting", "social prediction", "social predictions", "social feature", "social features", "friends", "friend profiles", "group challenge", "group challenges"],
  },
  {
    label: "soutěže a predikce",
    terms: ["contest", "contests", "customer competition", "fan competition", "prediction competition", "pick'em", "pick em", "prediction game", "prediction games", "prediction contest", "prediction contests", "weekly challenge", "weekly challenges", "fan challenge", "fan challenges", "prediction challenge", "prediction challenges", "group challenge", "group challenges", "fantasy contest", "fantasy contests", "leaderboard", "bracket", "survivor contest", "survivor contests"],
  },
  {
    label: "bonusy a odměny",
    terms: ["customer bonus", "player bonus", "bonus offer", "welcome bonus", "deposit bonus", "free bet", "free bets", "welcome offer", "loyalty reward", "loyalty rewards", "loyalty points", "reward points", "customer reward", "customer rewards", "player reward", "player rewards", "odds boost", "rewards program", "rewards programme"],
  },
  {
    label: "gamifikace",
    terms: ["gamification", "gamified", "daily missions", "weekly missions", "quests", "badge", "badges", "levels", "points-based"],
  },
  {
    label: "zákaznická zkušenost",
    terms: ["customer experience", "user experience", "personalization", "personalisation", "personalized recommendations", "personalised recommendations", "onboarding", "in-app experience"],
  },
];

const PRODUCT_ACTION_TERMS = [
  "launch",
  "launches",
  "launched",
  "launching",
  "launch of",
  "introduces",
  "introduced",
  "introducing",
  "rolls out",
  "rolled out",
  "releases",
  "released",
  "unveils",
  "unveiled",
  "debuted",
  "adds",
  "added",
  "new feature",
  "feature launch",
  "integrates",
  "integrated",
  "integration",
];

const AMBIGUOUS_PRODUCT_TERMS = [
  "product",
  "products",
  "platform",
  "platforms",
  "feature",
  "features",
  "mobile app",
  "mobile apps",
  "app update",
  "customer experience",
  "user experience",
  "innovation",
  "digital experience",
];

const CORPORATE_EVENT_TERMS = [
  "acquisition",
  "acquires",
  "acquired",
  "merger",
  "merges",
  "merged",
  "funding round",
  "raises funding",
  "investment",
  "invests",
  "quarterly results",
  "annual results",
  "revenue",
  "earnings",
  "appoints",
  "appointed",
  "named chief executive",
  "regulatory approval",
  "regulation",
  "regulatory",
  "legislation",
  "license",
  "licence",
  "compliance",
  "regulator",
  "regulators",
  "warns",
  "warning",
  "bill",
  "draft bill",
  "ban",
  "banned",
];

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesTerm(text, term) {
  const pattern = new RegExp(
    `(^|[^\\p{L}\\p{N}])${escapeRegExp(term)}(?=$|[^\\p{L}\\p{N}])`,
    "iu",
  );
  return pattern.test(text);
}

function cleanText(value) {
  return String(value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function findPhrases(text, terms) {
  const found = [];
  for (const term of terms) {
    const pattern = new RegExp(
      `(^|[^\\p{L}\\p{N}])(${escapeRegExp(term)})(?=$|[^\\p{L}\\p{N}])`,
      "giu",
    );
    for (const match of text.matchAll(pattern)) {
      const phrase = match[2];
      if (!found.some((value) => value.toLocaleLowerCase() === phrase.toLocaleLowerCase())) {
        found.push(phrase);
      }
    }
  }
  return found;
}

export function classifyProductRelevance(item) {
  const text = [
    cleanText(item.title),
    cleanText(item.summary ?? item.contentSnippet ?? item.description),
  ].filter(Boolean).join(" ");

  if (!text) {
    return {
      relevance_status: "unassigned",
      relevance_score: null,
      relevance_reason: "RSS neposkytl dost textu pro posouzení produktové relevance.",
      relevance_evidence: [],
    };
  }

  const mechanics = RELEVANCE_MECHANICS
    .map((group) => ({ label: group.label, matches: findPhrases(text, group.terms) }))
    .filter((group) => group.matches.length > 0);
  const actions = findPhrases(text, PRODUCT_ACTION_TERMS);
  const ambiguousSignals = findPhrases(text, AMBIGUOUS_PRODUCT_TERMS);
  const corporateEvents = findPhrases(text, CORPORATE_EVENT_TERMS);
  const mechanicEvidence = mechanics.flatMap((group) => group.matches);
  const evidence = [...actions, ...mechanicEvidence];

  if (mechanics.length > 0 && actions.length > 0) {
    return {
      relevance_status: "high",
      relevance_score: 90,
      relevance_reason: `Text popisuje produktovou změnu („${actions.join("“, „")}“) a mechaniku relevantní pro rozvoj produktu („${mechanics.map((group) => group.label).join("“, „")}“).`,
      relevance_evidence: evidence,
    };
  }

  if (mechanics.length > 0 && corporateEvents.length === 0) {
    return {
      relevance_status: "medium",
      relevance_score: 65,
      relevance_reason: `Text zmiňuje produktovou mechaniku („${mechanics.map((group) => group.label).join("“, „")}“), ale neobsahuje jednoznačný signál jejího uvedení nebo změny.`,
      relevance_evidence: mechanicEvidence,
    };
  }

  if (actions.length > 0 && mechanics.length === 0 && ambiguousSignals.length > 0) {
    return {
      relevance_status: "unassigned",
      relevance_score: null,
      relevance_reason: `Text popisuje změnu („${actions.join("“, „")}“) u obecného produktu („${ambiguousSignals.join("“, „")}“), ale neuvádí dost konkrétní mechaniku z našeho zaměření.`,
      relevance_evidence: [...actions, ...ambiguousSignals],
    };
  }

  if (mechanics.length > 0 && corporateEvents.length > 0 && actions.length === 0) {
    return {
      relevance_status: "rejected",
      relevance_score: 0,
      relevance_reason: `Text uvádí korporátní nebo regulatorní událost („${corporateEvents.join("“, „")}“), nikoli doloženou produktovou změnu.`,
      relevance_evidence: corporateEvents,
    };
  }

  return {
    relevance_status: "rejected",
    relevance_score: 0,
    relevance_reason: "V titulku ani RSS shrnutí nebyla nalezena konkrétní produktová mechanika z našeho zaměření.",
    relevance_evidence: corporateEvents,
  };
}

function getFields(item) {
  const fields = [
    ["title", item.title],
    ["summary", item.summary ?? item.contentSnippet ?? item.description],
  ];

  for (const category of item.categories ?? []) {
    fields.push(["source category", category]);
  }

  return fields
    .map(([name, value]) => [name, cleanText(value)])
    .filter(([, value]) => value.length > 0);
}

function findEvidence(fields, rules) {
  const matches = [];
  for (const rule of rules) {
    const evidence = [];
    for (const [field, value] of fields) {
      for (const term of rule.terms) {
        if (matchesTerm(value, term)) {
          evidence.push(`${field}: ${term}`);
        }
      }
    }
    if (evidence.length > 0) {
      matches.push({ id: rule.id, evidence });
    }
  }
  return matches;
}

function chooseUnambiguous(matches) {
  return matches.length === 1 ? matches[0] : null;
}

export function classifyFeedItem(item) {
  const fields = getFields(item);
  const categoryMatches = findEvidence(fields, CATEGORY_RULES);
  const regionMatches = findEvidence(fields, REGION_RULES);
  const category = chooseUnambiguous(categoryMatches);
  const requestedCategoryMatches = categoryMatches.filter((match) => match.id !== "betting");
  const selectedCategory = requestedCategoryMatches.length > 0
    ? chooseUnambiguous(requestedCategoryMatches)
    : category;
  const region = chooseUnambiguous(regionMatches);
  const categoryEvidenceMatches = selectedCategory
    ? categoryMatches.filter((match) => match.id === selectedCategory.id)
    : requestedCategoryMatches.length > 0 ? requestedCategoryMatches : categoryMatches;

  return {
    category: selectedCategory?.id ?? "unassigned",
    categoryEvidence: categoryEvidenceMatches.flatMap((match) => match.evidence),
    region: region?.id ?? "unassigned",
    regionEvidence: regionMatches.flatMap((match) => match.evidence),
  };
}

export function canonicalizeUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return null;
  }

  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_.+|fbclid|gclid|mc_cid|mc_eid)$/i.test(key)) {
      url.searchParams.delete(key);
    }
  }
  url.hostname = url.hostname.toLowerCase();
  return url.toString();
}

export function summarizeFeedItem(item) {
  return cleanText(item.contentSnippet ?? item.summary ?? item.description ?? item.content)
    .slice(0, 1200);
}

function fieldValues(value) {
  if (Array.isArray(value)) return value.flatMap(fieldValues);
  if (typeof value === "string" || typeof value === "number") return [String(value)];
  if (value && typeof value === "object" && typeof value._ === "string") return [value._];
  return [];
}

export function extractOrganizationMetadata(source, item) {
  const fields = [
    ["company", item.company],
    ["organization", item.organization],
    ["organisation", item.organisation],
    ["brand", item.brand],
    ["startup", item.startup],
    ["organizations", item.organizations],
  ];
  const organizations = [];
  const evidence = [];

  for (const [field, value] of fields) {
    for (const rawValue of fieldValues(value)) {
      const name = cleanText(rawValue);
      if (!name || name.length > 160) continue;
      if (organizations.some((organization) => organization.toLowerCase() === name.toLowerCase())) continue;
      organizations.push(name);
      evidence.push(`RSS pole ${field}`);
    }
  }

  if (organizations.length === 0 && source.id === "betsson-group") {
    organizations.push(source.name);
    evidence.push("oficiální feed společnosti");
  }

  return { organizationNames: organizations, organizationEvidence: evidence };
}

function normalizeImageUrl(value, baseUrl, contentType = "", allowImplicitImage = false) {
  if (contentType && !contentType.toLowerCase().startsWith("image/")) return null;
  if (typeof value !== "string" || !value.trim()) return null;

  try {
    const url = new URL(value.trim(), baseUrl);
    if (url.protocol !== "https:") return null;
    if (!contentType && !allowImplicitImage && !/\.(avif|gif|jpe?g|png|svg|webp)$/i.test(url.pathname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function mediaUrls(value, baseUrl, allowImplicitImage = false) {
  if (Array.isArray(value)) return value.flatMap((entry) => mediaUrls(entry, baseUrl, allowImplicitImage));
  if (typeof value === "string") {
    const url = normalizeImageUrl(value, baseUrl, "", allowImplicitImage);
    return url ? [url] : [];
  }
  if (!value || typeof value !== "object") return [];

  const attributes = value.$ ?? {};
  const url = value.url ?? value.href ?? attributes.url ?? attributes.href;
  const contentType = value.type ?? attributes.type ?? "";
  const isImageMedium = String(value.medium ?? attributes.medium ?? "").toLowerCase() === "image";
  const normalized = normalizeImageUrl(url, baseUrl, contentType, allowImplicitImage || isImageMedium);
  return normalized ? [normalized] : [];
}

function htmlImageUrls(html, baseUrl) {
  const urls = [];
  for (const match of String(html ?? "").matchAll(/<img\b[^>]*>/gi)) {
    const attribute = match[0].match(/\b(?:src|data-src)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    const rawUrl = attribute?.[1] ?? attribute?.[2] ?? attribute?.[3];
    const normalized = normalizeImageUrl(rawUrl, baseUrl);
    if (normalized) urls.push(normalized);
  }
  return urls;
}

export function extractImageUrls(item) {
  const baseUrl = canonicalizeUrl(item.link ?? item.guid);
  if (!baseUrl) return [];

  return [
    ...mediaUrls(item.enclosure, baseUrl),
    ...mediaUrls(item.mediaContent, baseUrl),
    ...mediaUrls(item.mediaThumbnail, baseUrl, true),
    ...mediaUrls(item.image, baseUrl, true),
    ...htmlImageUrls(item.content, baseUrl),
    ...htmlImageUrls(item.encodedContent, baseUrl),
    ...htmlImageUrls(item.description, baseUrl),
  ].filter((url, index, urls) => urls.indexOf(url) === index).slice(0, 8);
}
