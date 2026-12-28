import { describe, expect, it } from "vitest";
import { formatDate } from "./utils";

describe("formatDate", () => {
  it("formats an ISO date in Czech locale", () => {
    expect(formatDate("2026-03-10")).toMatch(/10\.\s*3\.\s*2026/);
  });
});
