export const categories = [
  { id: "all", label: "Všechny signály", icon: "◈" },
  { id: "betting", label: "Sázky", icon: "↗" },
  { id: "contests", label: "Soutěže", icon: "✳" },
  { id: "community", label: "Komunita", icon: "◎" },
  { id: "bonuses", label: "Bonusy", icon: "✦" },
  { id: "unassigned", label: "Nezařazeno", icon: "?" },
];

export const regions = [
  { id: "all", label: "Všechny regiony" },
  { id: "europe", label: "Evropa" },
  { id: "north_america", label: "Severní Amerika" },
  { id: "latin_america", label: "Latinská Amerika" },
  { id: "asia_pacific", label: "Asie a Pacifik" },
  { id: "africa", label: "Afrika" },
  { id: "global", label: "Globální" },
  { id: "unassigned", label: "Region neurčen" },
];

export const monitoringSources = [
  {
    id: "betsson-group",
    name: "Betsson Group",
    url: "https://betssongroup.com/feed/",
    mode: "manual",
    enabled: false,
  },
  {
    id: "igaming-business",
    name: "iGaming Business",
    url: "https://igamingbusiness.com/feed/",
    mode: "rss",
    enabled: true,
  },
  {
    id: "sbc-news",
    name: "SBC News",
    url: "https://sbcnews.co.uk/feed/",
    mode: "rss",
    enabled: true,
  },
  {
    id: "genius-sports",
    name: "Genius Sports",
    url: "https://www.geniussports.com/newsroom/",
    mode: "manual",
    enabled: false,
  },
  {
    id: "entain",
    name: "Entain",
    url: "https://www.entaingroup.com/news-insights/latest-news/",
    mode: "manual",
    enabled: false,
  },
];

export const signals = [
  {
    id: "signal-1",
    category: "community",
    title: "Fanouškovské místnosti při zápasech",
    description:
      "Ilustrační koncept: společné místnosti k zápasům s tipováním, reakcemi a diskusí vedenou tvůrci obsahu.",
    operator: "Tipsport · ukázkový profil",
    market: "Region neurčen",
    region: "unassigned",
    date: "Ukázkový záznam",
    status: "Komunita",
    icon: "◎",
    color: "violet",
    score: 82,
  },
  {
    id: "signal-2",
    category: "contests",
    title: "Soutěž o nejdelší sérii tipů",
    description:
      "Ilustrační koncept: týdenní soutěž v tipování zdarma se žebříčkem jednotlivců, týmů a skupin přátel.",
    operator: "Northstar Play · fiktivní",
    market: "Region neurčen",
    region: "unassigned",
    date: "Ukázkový záznam",
    status: "Soutěž",
    icon: "✳",
    color: "orange",
    score: 74,
  },
  {
    id: "signal-3",
    category: "betting",
    title: "Objevování živých sázkových příležitostí",
    description:
      "Ilustrační koncept: nabídka živých sázkových příležitostí přizpůsobená klíčovým okamžikům utkání.",
    operator: "Fieldnote Sports · fiktivní",
    market: "Region neurčen",
    region: "unassigned",
    date: "Ukázkový záznam",
    status: "Sázky",
    icon: "↗",
    color: "blue",
    score: 69,
  },
  {
    id: "signal-4",
    category: "bonuses",
    title: "Uvítací odměna podle vlastního výběru",
    description:
      "Ilustrační koncept: noví zákazníci si vyberou z několika přehledně popsaných typů uvítací odměny.",
    operator: "Northstar Play · fiktivní",
    market: "Region neurčen",
    region: "unassigned",
    date: "Ukázkový záznam",
    status: "Bonus",
    icon: "✦",
    color: "green",
    score: 61,
  },
];

export const categoryMetrics = [
  { label: "Sázky", value: 8, category: "betting", color: "blue" },
  { label: "Soutěže", value: 6, category: "contests", color: "orange" },
  { label: "Komunita", value: 9, category: "community", color: "violet" },
  { label: "Bonusy", value: 5, category: "bonuses", color: "green" },
];
