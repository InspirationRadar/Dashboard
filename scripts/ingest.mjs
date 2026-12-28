import Parser from "rss-parser";
import { createClient } from "@supabase/supabase-js";
import {
  canonicalizeUrl,
  classifyFeedItem,
  classifyProductRelevance,
  extractImageUrls,
  extractOrganizationMetadata,
  summarizeFeedItem,
} from "./classify.mjs";
import { monitoringSources } from "../src/data.js";

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY; ingestion cannot run.");
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const parser = new Parser({
  timeout: 20_000,
  headers: { "User-Agent": "GlobalInnovationRadar/1.0 (RSS monitoring)" },
  customFields: {
    item: [
      ["media:content", "mediaContent", { keepArray: true }],
      ["media:thumbnail", "mediaThumbnail", { keepArray: true }],
      ["company", "company", { keepArray: true }],
      ["organization", "organization", { keepArray: true }],
      ["organisation", "organisation", { keepArray: true }],
      ["brand", "brand", { keepArray: true }],
      ["startup", "startup", { keepArray: true }],
      ["organizations", "organizations", { keepArray: true }],
      ["content:encoded", "encodedContent"],
      ["image", "image", { keepArray: true }],
    ],
  },
});
const rssSources = monitoringSources.filter(
  (source) => source.mode === "rss" && source.enabled,
);

if (rssSources.length === 0) {
  throw new Error("No approved RSS sources are enabled.");
}

function parsePublishedAt(item) {
  const date = item.isoDate ?? item.pubDate;
  if (!date) return null;
  const timestamp = Date.parse(date);
  return Number.isNaN(timestamp) ? null : new Date(timestamp).toISOString();
}

function toRecord(source, item) {
  const canonicalUrl = canonicalizeUrl(item.link) ?? canonicalizeUrl(item.guid);
  if (!canonicalUrl || !item.title?.trim()) {
    console.warn(`Skipping malformed RSS item from ${source.name}: missing title or web URL.`);
    return null;
  }

  const classification = classifyFeedItem(item);
  const relevance = classifyProductRelevance(item);
  const organizationMetadata = extractOrganizationMetadata(source, item);
  return {
    source_id: source.id,
    source_name: source.name,
    external_id: String(item.guid ?? canonicalUrl),
    canonical_url: canonicalUrl,
    title: item.title.trim().slice(0, 500),
    summary: summarizeFeedItem(item),
    published_at: parsePublishedAt(item),
    organization_names: organizationMetadata.organizationNames,
    organization_evidence: organizationMetadata.organizationEvidence,
    image_urls: extractImageUrls(item),
    source_categories: (item.categories ?? []).map(String).slice(0, 30),
    category: classification.category,
    category_evidence: classification.categoryEvidence,
    region: classification.region,
    region_evidence: classification.regionEvidence,
    ...relevance,
    verification_status: "candidate",
  };
}

async function saveRecords(records, persistRelevance) {
  const batchSize = 50;
  for (let offset = 0; offset < records.length; offset += batchSize) {
    const batch = records.slice(offset, offset + batchSize);
    const { data: existingRows, error: lookupError } = await supabase
      .from("innovations")
      .select("id, canonical_url")
      .in("canonical_url", batch.map((record) => record.canonical_url));
    if (lookupError) throw lookupError;

    const existingIds = new Map((existingRows ?? []).map((row) => [row.canonical_url, row.id]));
    const stableRecords = batch.map((record) => {
      const { relevance_status, relevance_score, relevance_reason, relevance_evidence, ...legacyRecord } = record;
      return {
        ...(existingIds.has(record.canonical_url) ? { id: existingIds.get(record.canonical_url) } : {}),
        ...legacyRecord,
        ...(persistRelevance ? { relevance_status, relevance_score, relevance_reason, relevance_evidence } : {}),
      };
    });
    const { error } = await supabase
      .from("innovations")
      .upsert(stableRecords, { onConflict: "canonical_url" });
    if (error) throw error;
  }
}

const relevanceSchemaCheck = await supabase
  .from("innovations")
  .select("relevance_status")
  .limit(1);
const persistRelevance = !relevanceSchemaCheck.error;
if (!persistRelevance) {
  const missingColumn = /relevance_status|schema cache/i.test(relevanceSchemaCheck.error.message ?? "");
  if (!missingColumn) {
    throw new Error(`Could not check relevance schema: ${relevanceSchemaCheck.error.message}`);
  }
  console.warn(
    "Relevance migration is not applied. Import will continue without persisting relevance fields; " +
      "apply supabase/migrations/20261228_add_product_relevance.sql to enable persistence.",
  );
}

const attemptedAt = new Date().toISOString();
let successfulSourceCount = 0;
let processedCandidateCount = 0;
const failures = [];

for (const source of rssSources) {
  try {
    const feed = await parser.parseURL(source.url);
    const records = [...new Map((feed.items ?? [])
      .map((item) => toRecord(source, item))
      .filter(Boolean)
      .map((record) => [record.canonical_url, record])).values()];

    if (records.length > 0) {
      await saveRecords(records, persistRelevance);
    }

    successfulSourceCount += 1;
    processedCandidateCount += records.length;
    console.info(`${source.name}: processed ${records.length} feed items.`);
  } catch (error) {
    failures.push({ source: source.name, error });
    console.error(`${source.name}: ingestion failed:`, error);
  }
}

const statusUpdate = {
  last_attempted_at: attemptedAt,
  last_run_ok: failures.length === 0,
  successful_source_count: successfulSourceCount,
  failed_source_count: failures.length,
  updated_at: new Date().toISOString(),
};
if (failures.length === 0) {
  statusUpdate.last_success_at = statusUpdate.updated_at;
}

const { error: statusError } = await supabase
  .from("monitor_status")
  .update(statusUpdate)
  .eq("id", true);
if (statusError) {
  throw new Error(`Could not update monitor status: ${statusError.message}`);
}

console.info(
  `Weekly check finished: ${successfulSourceCount}/${rssSources.length} sources succeeded; ` +
    `${processedCandidateCount} feed items processed; relevance fields ${persistRelevance ? "persisted" : "not persisted (migration pending)"}.`,
);

if (failures.length > 0) {
  throw new AggregateError(
    failures.map(({ error }) => error),
    `Weekly ingestion failed for ${failures.map(({ source }) => source).join(", ")}.`,
  );
}
