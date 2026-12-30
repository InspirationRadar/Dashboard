export const relevanceDimensions = [
  { key: "tipsport_relevance", label: "Relevance pro Tipsport", weight: 30 },
  { key: "originality", label: "Originalita", weight: 25 },
  { key: "user_benefit", label: "Přínos pro uživatele", weight: 20 },
  { key: "project_fit", label: "Využitelnost v projektech", weight: 15 },
  { key: "technical_feasibility", label: "Technická realizovatelnost", weight: 10 },
] as const;

export function calculateWeightedRelevance(scores: Record<string, number | string | null | undefined>) {
  const values = relevanceDimensions.map(({ key }) => scores[key]);
  if (values.every((value) => value === "" || value == null)) return null;
  if (values.some((value) => value === "" || value == null)) return null;
  const parsed = values.map(Number);
  if (parsed.some((score) => !Number.isFinite(score) || score < 0 || score > 100)) return null;
  return Math.round(relevanceDimensions.reduce((total, item) => total + Number(scores[item.key]) * item.weight, 0) / 100);
}
