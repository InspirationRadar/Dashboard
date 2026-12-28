const CATEGORY_RULES = [
  {
    id: "betting",
    terms: ["sportsbook", "sports betting", "sports-betting", "wagering", "live betting", "in-play betting", "betting app", "bet slip"],
  },
  {
    id: "contests",
    terms: ["contest", "competition", "pick'em", "pick em", "leaderboard", "prediction game", "fantasy sports", "fantasy contest", "tournament"],
  },
  {
    id: "community",
    terms: ["community", "fan engagement", "fan experience", "fan-led", "fan led", "creator", "social betting", "watch party"],
  },
  {
    id: "bonuses",
    terms: ["bonus", "bonuses", "free bet", "welcome offer", "promotion", "promotions", "reward", "rewards", "odds boost"],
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
  const region = chooseUnambiguous(regionMatches);

  return {
    category: category?.id ?? "unassigned",
    categoryEvidence: categoryMatches.flatMap((match) => match.evidence),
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
