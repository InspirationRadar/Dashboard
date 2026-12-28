import test from "node:test";
import assert from "node:assert/strict";
import {
  canonicalizeUrl,
  classifyFeedItem,
  classifyProductRelevance,
  extractImageUrls,
  extractOrganizationMetadata,
  summarizeFeedItem,
} from "./classify.mjs";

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

test("keeps a requested client-facing category despite general betting context", () => {
  assert.equal(
    classifyFeedItem({ title: "Sportsbook contest launches", summary: "" }).category,
    "contests",
  );
  assert.equal(classifyFeedItem({ title: "Sportsbook launches a customer bonus offer" }).category, "bonuses");
  assert.equal(classifyFeedItem({ title: "Company promotes its new chief executive" }).category, "unassigned");
});

test("leaves ambiguous or missing requested areas unassigned", () => {
  assert.equal(classifyFeedItem({ title: "New feature", summary: "" }).category, "unassigned");
  assert.equal(classifyFeedItem({ title: "Community contest with a welcome bonus" }).category, "unassigned");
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

test("scores a concrete launched product mechanic as high relevance with evidence", () => {
  const result = classifyProductRelevance({
    title: "Operator launches a social prediction game with weekly challenges",
    summary: "Fans can compete with friends in a new product feature.",
  });

  assert.equal(result.relevance_status, "high");
  assert.equal(result.relevance_score, 90);
  assert.match(result.relevance_reason, /produktovou změnu/);
  assert.ok(result.relevance_evidence.includes("launches"));
  assert.ok(result.relevance_evidence.includes("social prediction"));
  assert.ok(result.relevance_evidence.includes("weekly challenges"));
});

test("scores a relevant mechanism without an explicit product change as medium", () => {
  const result = classifyProductRelevance({
    title: "A loyalty rewards program for football fans",
    summary: "Members collect loyalty points across the season.",
  });

  assert.equal(result.relevance_status, "medium");
  assert.equal(result.relevance_score, 65);
  assert.ok(result.relevance_evidence.includes("loyalty rewards"));
});

test("leaves generic product launches unassigned for manual review", () => {
  const result = classifyProductRelevance({
    title: "Company launches an updated mobile app",
    summary: "The platform now includes several new features.",
  });

  assert.equal(result.relevance_status, "unassigned");
  assert.equal(result.relevance_score, null);
  assert.match(result.relevance_reason, /neuvádí dost konkrétní mechaniku/);
});

test("rejects corporate, regulatory and sports-result stories without a product mechanic", () => {
  for (const title of [
    "Company reports quarterly earnings and revenue growth",
    "New regulation changes operator licensing requirements",
    "Brazil beats Argentina 2-1 in the final",
  ]) {
    assert.equal(classifyProductRelevance({ title }).relevance_status, "rejected", title);
  }
});

test("does not mistake an acquisition mentioning a social product for a product change", () => {
  const result = classifyProductRelevance({
    title: "Operator acquires a social betting startup",
    summary: "The deal is part of a broader corporate expansion.",
  });

  assert.equal(result.relevance_status, "rejected");
  assert.match(result.relevance_reason, /korporátní nebo regulatorní událost/);
});

test("does not treat an operator challenge, regulatory mission or sports tournament as a product mechanic", () => {
  for (const title of [
    "MrQ trials livestreaming to challenge offshore dominance",
    "Stake adds Serbia to its regulated market mission",
    "Betano secures sponsorship of South American club competitions",
    "Luckia adds EuroLeague to its sports sponsorship portfolio",
  ]) {
    assert.equal(classifyProductRelevance({ title }).relevance_status, "rejected", title);
  }
});

test("rejects regulatory warnings about bonuses unless a product change is described", () => {
  const result = classifyProductRelevance({
    title: "Council warns against using prize competitions to fund Christmas spending",
    summary: "A draft bill would ban gambling ads and free bets.",
  });

  assert.equal(result.relevance_status, "rejected");
});

test("does not use RSS category metadata as relevance evidence", () => {
  const result = classifyProductRelevance({
    title: "Quarterly financial update",
    categories: ["social prediction", "customer rewards"],
  });

  assert.equal(result.relevance_status, "rejected");
  assert.deepEqual(result.relevance_evidence, []);
});

test("returns unassigned when RSS provides no analyzable text", () => {
  const result = classifyProductRelevance({ title: "  ", summary: "" });

  assert.equal(result.relevance_status, "unassigned");
  assert.equal(result.relevance_score, null);
  assert.deepEqual(result.relevance_evidence, []);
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

test("uses explicit organization fields and the official Betsson feed only", () => {
  assert.deepEqual(
    extractOrganizationMetadata(
      { id: "sbc-news", name: "SBC News" },
      { company: "Example Sports", startup: { _: "Fan Labs" } },
    ),
    {
      organizationNames: ["Example Sports", "Fan Labs"],
      organizationEvidence: ["RSS pole company", "RSS pole startup"],
    },
  );
  assert.deepEqual(
    extractOrganizationMetadata(
      { id: "sbc-news", name: "SBC News" },
      { title: "A story mentioning Example Sports" },
    ).organizationNames,
    [],
  );
  assert.deepEqual(
    extractOrganizationMetadata(
      { id: "betsson-group", name: "Betsson Group" },
      { title: "Official corporate update" },
    ).organizationNames,
    ["Betsson Group"],
  );
});

test("extracts only secure, source-provided images and deduplicates them", () => {
  assert.deepEqual(
    extractImageUrls({
      link: "https://news.example.com/story/",
      enclosure: [
        { url: "https://cdn.example.com/photo.jpg", type: "image/jpeg" },
        { url: "https://cdn.example.com/document.pdf", type: "application/pdf" },
      ],
      mediaContent: [
        { $: { url: "https://cdn.example.com/photo.jpg", type: "image/jpeg" } },
        { $: { url: "https://cdn.example.com/video.mp4", medium: "video" } },
      ],
      mediaThumbnail: { $: { url: "http://cdn.example.com/insecure.jpg" } },
      content: '<p>Story</p><img src="/images/cover.png"><img src="javascript:alert(1)">',
    }),
    [
      "https://cdn.example.com/photo.jpg",
      "https://news.example.com/images/cover.png",
    ],
  );
});
