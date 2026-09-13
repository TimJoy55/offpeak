import test from "node:test";
import assert from "node:assert/strict";
import {
  discoveryWindowMatches,
  melbourneDayKey,
  pickFeaturedDiscoveryOffer,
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
