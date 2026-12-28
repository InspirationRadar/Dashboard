import test from "node:test";
import assert from "node:assert/strict";
import { directoryEntries, discoverySources, trackedEntities } from "../src/directory.js";

function findByName(records, name) {
  return records.find((record) => record.name === name);
}

test("tracked organizations are unique while repeated roles and sections are retained", () => {
  const normalizedNames = trackedEntities.map((record) => record.name.toLocaleLowerCase("en"));
  assert.equal(new Set(normalizedNames).size, normalizedNames.length);

  for (const [name, sections, segments] of [
    ["Smartico", [1, 4], ["tracked_focus", "technology_vendor"]],
    ["LOW6", [1, 4], ["tracked_focus", "technology_vendor"]],
    ["Duolingo", [1, 6], ["tracked_focus", "outside_inspiration"]],
    ["Strava", [1, 6], ["tracked_focus", "outside_inspiration"]],
  ]) {
    const record = findByName(trackedEntities, name);
    assert.ok(record, `${name} should be in the directory`);
    assert.deepEqual(record.sections, sections);
    assert.deepEqual(record.segments, segments);
  }
});

test("directory preserves explicit regions and leaves unspecified regions unknown", () => {
  assert.deepEqual(findByName(trackedEntities, "FanDuel").regions, ["north_america"]);
  assert.deepEqual(findByName(trackedEntities, "Codere").regions, ["europe", "latin_america"]);
  assert.deepEqual(findByName(trackedEntities, "Novibet").regions, ["unassigned"]);
  assert.deepEqual(findByName(trackedEntities, "Fortuna").regions, ["europe"]);
  assert.equal(findByName(trackedEntities, "Genius Sports").monitoringSourceId, "genius-sports");
});

test("only previously approved discovery feeds are linked as automated sources", () => {
  const linkedSources = discoverySources
    .filter((record) => record.monitoringSourceId)
    .map((record) => [record.name, record.monitoringSourceId])
    .sort(([nameA], [nameB]) => nameA.localeCompare(nameB));

  assert.deepEqual(linkedSources, [
    ["iGaming Business", "igaming-business"],
    ["SBC News", "sbc-news"],
  ]);
  assert.ok(discoverySources.every((record) => !("url" in record)));

  const bettingStartups = findByName(discoverySources, "BettingStartups");
  assert.deepEqual(bettingStartups.sections, [1, 7]);
  assert.ok(bettingStartups.segments.includes("tracked_focus"));

  const sections = new Set(directoryEntries.flatMap((record) => record.sections));
  assert.deepEqual([...sections].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

  const reddit = findByName(directoryEntries, "Reddit");
  assert.deepEqual(reddit.recordTypes, ["organization", "source"]);
  assert.deepEqual(reddit.sections, [6, 10]);
});

test("directory records keep typed, segmented, regional, and interest metadata", () => {
  const records = directoryEntries;
  const knownRegions = new Set([
    "europe", "north_america", "latin_america", "asia_pacific", "africa", "global", "unassigned",
  ]);
  const names = records.map((record) => record.name.toLocaleLowerCase("en"));

  assert.equal(new Set(names).size, names.length);
  assert.equal(new Set(records.map((record) => record.id)).size, records.length);
  for (const record of records) {
    assert.ok(record.recordTypes.length > 0);
    assert.ok(record.recordTypes.every((type) => ["organization", "source"].includes(type)));
    assert.ok(record.segments.length > 0);
    assert.ok(record.sections.length > 0);
    assert.ok(record.regions.length > 0);
    assert.ok(record.regions.every((region) => knownRegions.has(region)));
    assert.ok(Array.isArray(record.interestTags));
  }
});
