export const categories = [
  { id: "all", label: "All signals", icon: "◈" },
  { id: "betting", label: "Betting", icon: "↗" },
  { id: "contests", label: "Contests", icon: "✳" },
  { id: "community", label: "Community", icon: "◎" },
  { id: "bonuses", label: "Bonuses", icon: "✦" },
];

export const signals = [
  {
    id: "signal-1",
    category: "community",
    title: "Fan-led match rooms",
    description:
      "Illustrative concept: shared match rooms with predictions, reactions, and creator-led conversation.",
    operator: "Tipsport · example profile",
    market: "Central Europe",
    date: "Demo entry",
    status: "Community",
    icon: "◎",
    color: "violet",
    score: 82,
  },
  {
    id: "signal-2",
    category: "contests",
    title: "Pick'em streak challenge",
    description:
      "Illustrative concept: a free-to-enter weekly picks ladder with team and friend-group standings.",
    operator: "Northstar Play · fictional",
    market: "Global concept",
    date: "Demo entry",
    status: "Contest",
    icon: "✳",
    color: "orange",
    score: 74,
  },
  {
    id: "signal-3",
    category: "betting",
    title: "Live market discovery",
    description:
      "Illustrative concept: contextual live markets surfaced around key moments in a match.",
    operator: "Fieldnote Sports · fictional",
    market: "Global concept",
    date: "Demo entry",
    status: "Betting",
    icon: "↗",
    color: "blue",
    score: 69,
  },
  {
    id: "signal-4",
    category: "bonuses",
    title: "Choice-based welcome reward",
    description:
      "Illustrative concept: let new customers choose between a small set of transparent reward formats.",
    operator: "Northstar Play · fictional",
    market: "Global concept",
    date: "Demo entry",
    status: "Bonus",
    icon: "✦",
    color: "green",
    score: 61,
  },
];

export const categoryMetrics = [
  { label: "Betting", value: 8, category: "betting", color: "blue" },
  { label: "Contests", value: 6, category: "contests", color: "orange" },
  { label: "Community", value: 9, category: "community", color: "violet" },
  { label: "Bonuses", value: 5, category: "bonuses", color: "green" },
];
