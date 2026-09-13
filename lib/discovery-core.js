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
 * Orders discovery offers for the compact featured carousel. The full results
 * list intentionally remains unranked by this function so every matching offer
 * still has an equal place in the catalogue.
 *
 * @param {Array<{ percent?: number, end?: string, capacity?: number, claimed?: number, discoveryState?: { key?: string, claimable?: boolean, ctaMode?: string } }>} offers
 */
export function rankFeaturedDiscoveryOffers(offers) {
  const statePriority = {
    claimed: 0,
    available: 1,
    upcoming: 2,
    soldout: 3,
  };

  return [...offers].sort((left, right) => {
    const stateDifference =
      (statePriority[left.discoveryState?.key ?? "soldout"] ?? 4) -
      (statePriority[right.discoveryState?.key ?? "soldout"] ?? 4);
    if (stateDifference !== 0) return stateDifference;

    // A stronger current saving is more useful in a compact discovery surface.
    const discountDifference = Number(right.percent ?? 0) - Number(left.percent ?? 0);
    if (discountDifference !== 0) return discountDifference;

    // At the same saving, surface the offer that ends sooner.
    const endDifference = new Date(left.end ?? "").getTime() - new Date(right.end ?? "").getTime();
    if (Number.isFinite(endDifference) && endDifference !== 0) return endDifference;

    // A lower remaining capacity provides the final urgency tie-breaker.
    const leftRemaining = Number(left.capacity ?? Infinity) - Number(left.claimed ?? 0);
    const rightRemaining = Number(right.capacity ?? Infinity) - Number(right.claimed ?? 0);
    return leftRemaining - rightRemaining;
  });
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
