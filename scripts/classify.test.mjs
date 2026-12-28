import test from "node:test";
import assert from "node:assert/strict";
import { canonicalizeUrl, classifyFeedItem, summarizeFeedItem } from "./classify.mjs";

test("classifies a single explicit area and region with evidence", () => {
  const result = classifyFeedItem({
    title: "Fan engagement feature launches in Brazil",
    categories: ["Product News"],
    summary: "A new community feature for sports fans.",
  });

  assert.equal(result.category, "community");
  assert.equal(result.region, "latin_america");
  assert.ok(result.categoryEvidence.some((evidence) => evidence.includes("fan engagement")));
  assert.ok(result.regionEvidence.some((evidence) => evidence.includes("Brazil")));
});

test("leaves ambiguous or missing areas unassigned", () => {
  assert.equal(
    classifyFeedItem({ title: "Sportsbook contest launches", summary: "" }).category,
    "unassigned",
  );
  assert.equal(classifyFeedItem({ title: "New feature", summary: "" }).category, "unassigned");
});

test("does not infer a region from a sports league name", () => {
  assert.equal(classifyFeedItem({ title: "New NFL fan experience" }).region, "unassigned");
});

test("does not infer North America from the standalone pronoun us", () => {
  assert.equal(classifyFeedItem({ title: "A new feature can help us follow matches" }).region, "unassigned");
});

test("recognizes global scope only when explicitly stated", () => {
  assert.equal(classifyFeedItem({ title: "Global sportsbook update" }).region, "global");
  assert.equal(classifyFeedItem({ title: "Sportsbook update" }).region, "unassigned");
});

test("canonicalizes article URLs and rejects non-web schemes", () => {
  assert.equal(
    canonicalizeUrl("https://Example.com/story/?utm_source=feed&id=7#top"),
    "https://example.com/story/?id=7",
  );
  assert.equal(canonicalizeUrl("javascript:alert(1)"), null);
});

test("strips markup and limits feed summaries", () => {
  assert.equal(summarizeFeedItem({ description: "<p>Example &amp; update</p>" }), "Example & update");
  assert.equal(summarizeFeedItem({ summary: "x".repeat(1300) }).length, 1200);
});
