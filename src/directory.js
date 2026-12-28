export const directoryGroupLabels = {
  tracked_focus: "Původní radar",
  bookmaker_competitor: "Sázkové firmy a konkurence",
  startup_platform: "Startupy a sportovní platformy",
  technology_vendor: "Technologičtí dodavatelé",
  sports_org_app: "Sportovní organizace a aplikace",
  outside_inspiration: "Inspirace mimo obor",
  industry_news: "Průmyslová média",
  startup_directory: "Databáze a startupové adresáře",
  conference_accelerator: "Konference a akcelerátory",
  ux_product_reference: "UX a produktové zdroje",
};

const unknownRegion = ["unassigned"];

function normalizedName(name) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("en")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function createId(name) {
  return normalizedName(name).replace(/\s/g, "-");
}

function entryDetails(entry) {
  return typeof entry === "string" ? { name: entry } : entry;
}

function createOrganization(groupId, section, entry) {
  const { name, regions = unknownRegion, interests = [], monitoringSourceId } = entryDetails(entry);
  return {
    id: `org-${createId(name)}`,
    name,
    recordTypes: ["organization"],
    segments: [groupId],
    sections: [section],
    regions,
    interestTags: interests,
    ...(monitoringSourceId ? { monitoringSourceId } : {}),
  };
}

const organizationGroups = [
  {
    id: "tracked_focus",
    section: 1,
    entries: [
      { name: "Superbet", interests: ["Komunita", "Výzvy"] },
      { name: "Betano", interests: ["Soutěže", "Výzvy", "Bonusy"] },
      { name: "Sisal", interests: ["Tipovací komunita"] },
      { name: "Sportsbet", interests: ["Komunita", "Soutěže"] },
      { name: "DraftKings", interests: ["Fantasy", "Soutěže"] },
      { name: "STS", interests: ["Soutěže", "Bonusy"] },
      { name: "SBK", interests: ["Komunitní soutěže"] },
      { name: "Sky Sports", interests: ["Tipovací soutěže"] },
      { name: "LOW6", interests: ["Mechaniky soutěží"] },
      { name: "Smartico", interests: ["Gamifikace", "Mise", "Odměny"] },
      { name: "Splash Sports", interests: ["Survivor soutěže"] },
      { name: "Betsy", interests: ["Sociální predikce"] },
      { name: "Betsie", interests: ["Predikce s přáteli"] },
      { name: "Pikkit", interests: ["Komunita", "Statistiky", "Profily"] },
      { name: "FanHub", interests: ["Odměny pro fanoušky"] },
      { name: "Strava", interests: ["Individuální a skupinové výzvy"] },
      { name: "Duolingo", interests: ["Mise", "Úrovně", "Přátelské výzvy"] },
      { name: "Fantasy Premier League", interests: ["Ligy", "Tematická kola"] },
    ],
  },
  {
    id: "bookmaker_competitor",
    section: 2,
    entries: [
      { name: "FanDuel", regions: ["north_america"] },
      { name: "Fanatics", regions: ["north_america"] },
      { name: "BetMGM", regions: ["north_america"] },
      { name: "Caesars Sportsbook", regions: ["north_america"] },
      { name: "bet365", regions: ["global"] },
      { name: "Paddy Power", regions: ["europe"] },
      { name: "William Hill", regions: ["europe"] },
      { name: "Ladbrokes", regions: ["europe"] },
      { name: "Betfair", regions: ["europe"] },
      { name: "Unibet", regions: ["europe"] },
      { name: "Betclic", regions: ["europe"] },
      { name: "Winamax", regions: ["europe"] },
      { name: "PMU", regions: ["europe"] },
      { name: "Lottomatica", regions: ["europe"] },
      { name: "Snai", regions: ["europe"] },
      { name: "Codere", regions: ["europe", "latin_america"] },
      { name: "Betsson", regions: ["global"] },
      { name: "TAB", regions: ["asia_pacific"] },
      { name: "Ladbrokes Australia", regions: ["asia_pacific"] },
      { name: "Novibet" },
      { name: "Fortuna", regions: ["europe"] },
      { name: "Sazkabet", regions: ["europe"] },
    ],
  },
  {
    id: "startup_platform",
    section: 3,
    entries: [
      "Wager Games", "OpinionKings", "Pixl.Bet", "GoldTickets", "Real App", "Tally",
      "Rivory", "Topper", "nxtmove", "Losers League", "WagerLab", "Juice Reel",
      "Betstamp", "Tipstop", "Tipstrr", "OLBG", "Superbru", "Sleeper",
      "Underdog Fantasy", "PrizePicks", "Dabble", "Sorare", "Kalshi", "Polymarket",
    ],
  },
  {
    id: "technology_vendor",
    section: 4,
    entries: [
      "Monterosa", "LiveLike", "Smartico", "LOW6",
      { name: "Genius Sports", monitoringSourceId: "genius-sports" },
      "Sportradar",
      "Xtremepush", "Fast Track", "Optimove", "Fans United", "Gameweek", "Blocksport",
      "SportCaller", "Fastory", "Captain Up", "Bragg Gaming", "Playtech",
      "BetConstruct", "GR8 Tech", "Altenar", "The Watchers", "Kambi", "EveryMatrix",
      { name: "Amelco" },
    ],
  },
  {
    id: "sports_org_app",
    section: 5,
    entries: [
      "UEFA Gaming", "FIFA", "NBA", "NFL", "Formula 1 Fantasy", "MotoGP Fantasy",
      "ESPN", "CBS Sports", "Yahoo Fantasy", "DAZN", "Sofascore", "FotMob",
      "Flashscore", "OneFootball", "The Athletic",
    ],
  },
  {
    id: "outside_inspiration",
    section: 6,
    entries: [
      "Duolingo", "Strava", "Starbucks", "Chess.com", "Nike Run Club",
      "Adidas Running", "Garmin Connect", "Zwift", "Fitbit", "Reddit", "Discord",
      "Twitch", "Instagram", "TikTok", "Spotify", "Netflix", "YouTube", "Brilliant",
      "Kahoot!", "Quizizz", "Lidl Plus", "McDonald's", "LEGO Insiders", "Sephora",
      "Revolut", "eToro", "TradingView", "Clash Royale", "Brawl Stars",
      "Monopoly GO!", "Pokémon GO", "Antavo", "Talon.One", "Open Loyalty", "Eagle Eye",
    ],
  },
];

function mergeRecords(records) {
  const merged = new Map();
  for (const record of records) {
    const key = normalizedName(record.name);
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, { ...record });
      continue;
    }

    existing.segments = [...new Set([...existing.segments, ...record.segments])];
    existing.recordTypes = [...new Set([...existing.recordTypes, ...record.recordTypes])];
    existing.sections = [...new Set([...existing.sections, ...record.sections])].sort((a, b) => a - b);
    existing.regions = [...new Set([...existing.regions, ...record.regions])]
      .filter((region, _index, all) => region !== "unassigned" || all.length === 1);
    existing.interestTags = [...new Set([...existing.interestTags, ...record.interestTags])];
    if (!existing.monitoringSourceId && record.monitoringSourceId) {
      existing.monitoringSourceId = record.monitoringSourceId;
    }
  }
  const mergedRecords = [...merged.values()];
  const usedIds = new Set();
  for (const record of mergedRecords) {
    const baseId = record.id;
    let suffix = 2;
    while (usedIds.has(record.id)) {
      record.id = `${baseId}-${suffix}`;
      suffix += 1;
    }
    usedIds.add(record.id);
  }
  return mergedRecords;
}

const organizationRecords = mergeRecords(
  organizationGroups.flatMap(({ id, section, entries }) =>
    entries.map((entry) => createOrganization(id, section, entry))),
);

function createSource(groupId, section, name, extra = {}) {
  const sections = [...new Set([section, ...(extra.sections ?? [])])].sort((a, b) => a - b);
  return {
    id: `source-${createId(name)}`,
    name,
    recordTypes: ["source"],
    segments: [...new Set([groupId, ...(extra.segments ?? [])])],
    sections,
    regions: unknownRegion,
    interestTags: [directoryGroupLabels[groupId]],
    ...(extra.monitoringSourceId ? { monitoringSourceId: extra.monitoringSourceId } : {}),
  };
}

const sourceGroups = [
  {
    id: "industry_news",
    section: 7,
    entries: [
      "BettingStartups", "SBC News", "SBC Americas", "iGaming Business", "NEXT.io",
      "Gaming Intelligence", "EGR Global", "Gambling Insider", "SiGMA News",
      "Yogonet", "Inside Sport", "SportsPro", "Front Office Sports",
      "Sports Business Journal", "SportsTechX Weekly",
    ],
  },
  {
    id: "startup_directory",
    section: 8,
    entries: [
      "Product Hunt", "Crunchbase", "Dealroom", "Y Combinator", "SportsTechX Atlas",
      "SportsStartups", "STWS Directory", "iGaming Business Directory", "BetaList",
      "F6S", "Wellfound",
    ],
  },
  {
    id: "conference_accelerator",
    section: 9,
    entries: [
      "SBC Summit", "SBC First Pitch", "ICE Barcelona", "Pitch ICE", "SiGMA",
      "iGB L!VE", "SportsPro AI + Tech", "HYPE Sports Innovation",
      "Comcast SportsTech", "Stadia Ventures", "leAD Sports & Health Tech",
      "GSIC – Global Sports Innovation Center",
    ],
  },
  {
    id: "ux_product_reference",
    section: 10,
    entries: [
      "Mobbin", "Page Flows", "Growth.Design", "GoodUI", "AppBrain", "Sensor Tower",
      "App Store", "Google Play", "LinkedIn", "YouTube", "Reddit", "Really Good Emails",
    ],
  },
];

const sourceMetadata = {
  bettingstartups: { sections: [1], segments: ["tracked_focus"] },
  "sbc news": { sections: [1], segments: ["tracked_focus"], monitoringSourceId: "sbc-news" },
  "igaming business": { monitoringSourceId: "igaming-business" },
};

const sourceRecords = mergeRecords(
  sourceGroups.flatMap(({ id, section, entries }) =>
    entries.map((name) => createSource(id, section, name, sourceMetadata[normalizedName(name)]))),
);

export const directoryEntries = mergeRecords([...organizationRecords, ...sourceRecords]);
export const trackedEntities = directoryEntries
  .filter((record) => record.recordTypes.includes("organization"));
export const discoverySources = directoryEntries
  .filter((record) => record.recordTypes.includes("source"));

export const directoryTypeLabels = {
  all: "Všechny typy",
  organization: "Firmy, startupy a platformy",
  source: "Discovery a monitoring zdroje",
};

export const directoryGroupOptions = Object.entries(directoryGroupLabels)
  .map(([id, label]) => ({ id, label }));
