export const categories = [
  { id: "all", label: "Všechny novinky" },
  { id: "community", label: "Komunita" },
  { id: "contests", label: "Soutěže" },
  { id: "bonuses", label: "Bonusy pro klienty" },
  { id: "other", label: "Mimo výběr / nezařazeno" },
];

export const targetCategoryIds = ["community", "contests", "bonuses"];

export const categoryLabels = {
  betting: "Sázkové produkty · mimo vybrané oblasti",
  unassigned: "Zařazení neurčeno",
};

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
