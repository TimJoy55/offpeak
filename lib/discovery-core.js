const melbourneDayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Australia/Melbourne",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * @param {string | number | Date} value
 */
export function melbourneDayKey(value) {
  const instant = new Date(value);
  const time = instant.getTime();
  if (!Number.isFinite(time)) return "";
  return melbourneDayFormatter.format(instant);
}

/**
 * @param {{ start?: string, end?: string, active?: boolean }} offer
 * @param {number} nowMs
 * @param {"all" | "available-now" | "later-today"} filter
 */
export function discoveryWindowMatches(offer, nowMs, filter) {
  if (filter === "all") return true;
  if (!Number.isFinite(nowMs) || nowMs <= 0 || !offer?.active) return false;

  const startMs = new Date(offer.start ?? "").getTime();
  const endMs = new Date(offer.end ?? "").getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return false;

  if (filter === "available-now") {
    return startMs <= nowMs && nowMs < endMs;
  }

  if (filter === "later-today") {
    return startMs > nowMs && melbourneDayKey(startMs) === melbourneDayKey(nowMs);
  }

  return true;
}

/**
 * @template T
 * @param {Array<T & { discoveryState?: { claimable?: boolean, ctaMode?: string } }>} offers
 */
export function pickFeaturedDiscoveryOffer(offers) {
  return offers.find((offer) => offer.discoveryState?.claimable || offer.discoveryState?.ctaMode === "claims")
    ?? offers[0]
    ?? null;
}

/**
 * @param {Array<{ offer_id?: string, discoveryState?: { claimable?: boolean, ctaMode?: string } }>} offers
 * @param {string | null | undefined} selectedOfferId
 */
export function resolveSelectedDiscoveryOfferId(offers, selectedOfferId) {
  if (selectedOfferId && offers.some((offer) => offer.offer_id === selectedOfferId)) {
    return selectedOfferId;
  }

  return pickFeaturedDiscoveryOffer(offers)?.offer_id ?? "";
}
