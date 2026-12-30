import { describe, expect, it } from "vitest";
import { calculateWeightedRelevance } from "./scoring";

describe("calculateWeightedRelevance", () => {
  it("uses the documented weights and rounds the weighted result", () => {
    expect(calculateWeightedRelevance({
      tipsport_relevance: 100,
      originality: 50,
      user_benefit: 50,
      project_fit: 50,
      technical_feasibility: 50,
    })).toBe(65);
  });

  it("does not invent a score for empty or incomplete assessments", () => {
    expect(calculateWeightedRelevance({})).toBeNull();
    expect(calculateWeightedRelevance({ tipsport_relevance: 70 })).toBeNull();
    expect(calculateWeightedRelevance({ tipsport_relevance: 101, originality: 50, user_benefit: 50, project_fit: 50, technical_feasibility: 50 })).toBeNull();
  });
});
