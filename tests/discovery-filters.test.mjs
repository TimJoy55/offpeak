import test from "node:test";
import assert from "node:assert/strict";
import {
  discoveryWindowMatches,
  melbourneDayKey,
  pickFeaturedDiscoveryOffer,
  rankFeaturedDiscoveryOffers,
  resolveSelectedDiscoveryOfferId,
} from "../lib/discovery-core.js";

test("discovery window filter matches offers available now", () => {
  const nowMs = new Date("2026-09-13T06:00:00.000Z").getTime();

  assert.equal(
    discoveryWindowMatches(
      {
        active: true,
        start: "2026-09-13T05:00:00.000Z",
        end: "2026-09-13T07:00:00.000Z",
      },
      nowMs,
      "available-now",
    ),
    true,
  );
});

test("later today uses the Melbourne calendar day", () => {
  const nowMs = new Date("2026-09-13T06:00:00.000Z").getTime();

  assert.equal(
    discoveryWindowMatches(
      {
        active: true,
        start: "2026-09-13T09:30:00.000Z",
        end: "2026-09-13T11:00:00.000Z",
      },
      nowMs,
      "later-today",
    ),
    true,
  );

  assert.equal(
    discoveryWindowMatches(
      {
        active: true,
        start: "2026-09-13T15:30:00.000Z",
        end: "2026-09-13T17:00:00.000Z",
      },
      nowMs,
      "later-today",
    ),
    false,
  );

  assert.notEqual(
    melbourneDayKey("2026-09-13T06:00:00.000Z"),
    melbourneDayKey("2026-09-13T15:30:00.000Z"),
  );
});

test("window-specific filters exclude paused offers", () => {
  const nowMs = new Date("2026-09-13T06:00:00.000Z").getTime();

  assert.equal(
    discoveryWindowMatches(
      {
        active: false,
        start: "2026-09-13T05:00:00.000Z",
        end: "2026-09-13T07:00:00.000Z",
      },
      nowMs,
      "available-now",
    ),
    false,
  );
});

test("featured offer prefers an actionable claimed or claimable result", () => {
  const featured = pickFeaturedDiscoveryOffer([
    { name: "Sold out", discoveryState: { key: "soldout", ctaMode: "details", claimable: false } },
    { name: "Claimed", discoveryState: { key: "claimed", ctaMode: "claims", claimable: false } },
    { name: "Available", discoveryState: { key: "available", ctaMode: "details", claimable: true } },
  ]);

  assert.equal(featured?.name, "Claimed");
});

test("selected showcase offer stays stable when still present and falls back sensibly", () => {
  const offers = [
    { offer_id: "o-1", discoveryState: { key: "soldout", ctaMode: "details", claimable: false } },
    { offer_id: "o-2", discoveryState: { key: "available", ctaMode: "details", claimable: true } },
    { offer_id: "o-3", discoveryState: { key: "upcoming", ctaMode: "details", claimable: false } },
  ];

  assert.equal(resolveSelectedDiscoveryOfferId(offers, "o-3"), "o-3");
  assert.equal(resolveSelectedDiscoveryOfferId(offers, "missing"), "o-2");
  assert.equal(resolveSelectedDiscoveryOfferId([{ offer_id: "only", discoveryState: { claimable: true } }], ""), "only");
  assert.equal(resolveSelectedDiscoveryOfferId([], "anything"), "");
});

test("featured carousel ranks actionable savings and stays compact", () => {
  const ranked = rankFeaturedDiscoveryOffers([
    { name: "Later", percent: 60, end: "2026-09-13T12:00:00.000Z", capacity: 1, claimed: 0, discoveryState: { key: "upcoming" } },
    { name: "Lower saving", percent: 20, end: "2026-09-13T08:00:00.000Z", capacity: 1, claimed: 0, discoveryState: { key: "available" } },
    { name: "Urgent saving", percent: 40, end: "2026-09-13T07:00:00.000Z", capacity: 2, claimed: 1, discoveryState: { key: "available" } },
    { name: "Claimed", percent: 10, end: "2026-09-13T09:00:00.000Z", capacity: 3, claimed: 1, discoveryState: { key: "claimed" } },
  ]);

  assert.deepEqual(ranked.map((offer) => offer.name), ["Claimed", "Urgent saving", "Lower saving", "Later"]);
  assert.equal(ranked.slice(0, 5).length, 4);
});
