export const categories = [
  { id: "all", label: "Všechny signály", icon: "◈" },
  { id: "betting", label: "Sázky", icon: "↗" },
  { id: "contests", label: "Soutěže", icon: "✳" },
  { id: "community", label: "Komunita", icon: "◎" },
  { id: "bonuses", label: "Bonusy", icon: "✦" },
];

export const signals = [
  {
    id: "signal-1",
    category: "community",
    title: "Fanouškovské místnosti při zápasech",
    description:
      "Ilustrační koncept: společné místnosti k zápasům s tipováním, reakcemi a diskusí vedenou tvůrci obsahu.",
    operator: "Tipsport · ukázkový profil",
    market: "Střední Evropa",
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
    market: "Globální koncept",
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
    market: "Globální koncept",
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
    market: "Globální koncept",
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
