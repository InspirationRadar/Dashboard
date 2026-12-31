import { describe, expect, it } from "vitest";
import { monitoringRunStatus, parseFeed, parseRobotsTxt, relevanceCategory, robotsPathAllowed } from "./shared";

describe("public feed parsing", () => {
  it("reads RSS entries and resolves relative links without inventing fields", () => {
    const entries = parseFeed("<rss><channel><item><title>Social pick'em challenge</title><link>/news/one</link><description><![CDATA[Private league for friends]]></description><pubDate>Mon, 01 Dec 2025 10:00:00 GMT</pubDate></item></channel></rss>", "https://example.test/rss.xml");
    expect(entries).toHaveLength(1);
    expect(entries[0].url).toBe("https://example.test/news/one");
    expect(entries[0].content).toBe("Private league for friends");
    expect(entries[0].publishedAt).toBe("2025-12-01T10:00:00.000Z");
  });

  it("keeps malformed links out of the result", () => {
    expect(parseFeed("<rss><item><title>Not linked</title></item></rss>", "https://example.test/feed")).toEqual([]);
  });
});

describe("robots.txt policy", () => {
  it("uses the applicable agent group, specific allow overrides, and crawl delay", () => {
    const policy = parseRobotsTxt("User-agent: *\nDisallow: /private*\nAllow: /private/open\nCrawl-delay: 2\n\nUser-agent: otherbot\nDisallow: /", "MarketRadar/1.0");
    expect(policy.crawlDelay).toBe(2000);
    expect(robotsPathAllowed(policy.rules, "/private/account")).toBe(false);
    expect(robotsPathAllowed(policy.rules, "/private/open/item")).toBe(true);
    expect(robotsPathAllowed(policy.rules, "/public")).toBe(true);
  });
});

describe("baseline innovation classification", () => {
  it("classifies common product topics and leaves irrelevant copy unclassified", () => {
    expect(relevanceCategory("New fantasy sports competition and leaderboard")).toBe("Fantasy sporty");
    expect(relevanceCategory("Týdenní komunitní výzva pro fanoušky")).toBe("Komunita");
    expect(relevanceCategory("Quarterly financial results")).toBeNull();
  });
});

describe("monitoring run status", () => {
  it("does not report an empty collection run as completed", () => {
    expect(monitoringRunStatus(0, 0)).toBe("partial");
  });

  it("reports completed only when at least one source was checked without errors", () => {
    expect(monitoringRunStatus(2, 0)).toBe("completed");
    expect(monitoringRunStatus(2, 1)).toBe("partial");
  });
});

describe("bounded source material and image leads",()=>{
  it("caps RSS extracts and only discovers actual HTTPS image enclosures",()=>{
    const xml='<rss><item><title>Feature</title><link>https://example.test/article</link><description>'+ 'x'.repeat(1500) +'</description><enclosure type="image/jpeg" url="https://example.test/image.jpg"/><enclosure type="audio/mpeg" url="https://example.test/audio.mp3"/><media:thumbnail url="https://example.test/thumb.jpg"/></item></rss>';
    const [item] = parseFeed(xml,"https://example.test/feed");
    expect(item.content.length).toBe(1400);
    expect(item.imageUrls).toEqual(["https://example.test/image.jpg","https://example.test/thumb.jpg"]);
  });
});

it("discovers inline product visuals, only records explicit image-level commercial-friendly licenses",()=>{
  const xml=`<rss><item><title>News</title><link>https://example.test/news/item</link>
  <description><![CDATA[<img src="/preview.png"/>]]></description>
  <media:content type="image/png" url="https://example.test/actual.png"><media:credit>Example owner</media:credit><media:license href="https://creativecommons.org/licenses/by/4.0/"/></media:content>
  <media:content type="image/png" url="https://example.test/other.png"><media:credit>Example owner</media:credit><media:license href="https://creativecommons.org/licenses/by-nc/4.0/"/></media:content></item></rss>`;
  const [item]=parseFeed(xml,"https://example.test/feed");
  expect(item.imageUrls).toContain("https://example.test/preview.png");
  expect(item.imagePermissions).toEqual([{image_url:"https://example.test/actual.png",source_url:"https://example.test/news/item",attribution:"Example owner",license:"https://creativecommons.org/licenses/by/4.0/"}]);
});
