import test from "node:test";
import assert from "node:assert/strict";
import {
  canonicalizeUrl,
  classifyFeedItem,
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
