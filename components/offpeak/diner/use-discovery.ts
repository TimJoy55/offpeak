/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import {
  discoveryWindowMatches,
  rankFeaturedDiscoveryOffers,
  resolveSelectedDiscoveryOfferId,
} from "@/lib/discovery-core.js";
import { discoverOfferState } from "../shared";

export type ServiceWindow = "all" | "available-now" | "later-today";

/** Search and filter state for the Discover screen, plus the offers it should show. */
export function useDiscovery(data: any, role?: string) {
  const [query, setQuery] = useState("");
  const [cuisine, setCuisine] = useState("All food");
  const [serviceWindow, setServiceWindow] = useState<ServiceWindow>("all");
  const [filterMotionTick, setFilterMotionTick] = useState(0);
  const [selectedOfferId, setSelectedOfferId] = useState("");
  const [showTimeHelp, setShowTimeHelp] = useState(false);

  const nowMs = data.serverTime ? new Date(data.serverTime).getTime() : 0;
  const effectiveNowMs = nowMs || 0;
  const dinerClaimsByOfferId = new Map(
    role === "diner" ? data.claims.map((claim: any) => [claim.offer_id, claim]) : [],
  );
  const discoveryResults = (data.restaurants
    .filter(
      (restaurant: any) =>
        restaurant.offer_id &&
        (cuisine === "All food" || restaurant.cuisine === cuisine) &&
        `${restaurant.name} ${restaurant.cuisine} ${restaurant.suburb}`
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .map((restaurant: any) => ({
      ...restaurant,
      image: restaurant.offer_image || restaurant.image,
      discoveryState: discoverOfferState(
        restaurant,
        effectiveNowMs,
        role === "diner" ? dinerClaimsByOfferId.get(restaurant.offer_id) : undefined,
        role,
      ),
    }))
    .filter((restaurant: any) => restaurant.discoveryState.visible)
    .filter((restaurant: any) => discoveryWindowMatches(restaurant, effectiveNowMs, serviceWindow))
    .sort((left: any, right: any) => {
      const priority: Record<string, number> = {
        claimed: 0,
        available: 1,
        upcoming: 2,
        soldout: 3,
      };
      const stateDiff = priority[left.discoveryState.key] - priority[right.discoveryState.key];
      if (stateDiff !== 0) return stateDiff;
      return new Date(left.start).getTime() - new Date(right.start).getTime();
    })) as any[];
  // Keep the hero deliberately short; the full, filterable catalogue remains below it.
  const featuredOffers = rankFeaturedDiscoveryOffers(discoveryResults).slice(0, 5) as any[];
  const resolvedSelectedOfferId = resolveSelectedDiscoveryOfferId(featuredOffers, selectedOfferId);
  const selectedOffer =
    featuredOffers.find((restaurant: any) => restaurant.offer_id === resolvedSelectedOfferId) ?? null;
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (resolvedSelectedOfferId !== selectedOfferId) {
      setSelectedOfferId(resolvedSelectedOfferId);
    }
  }, [resolvedSelectedOfferId, selectedOfferId]);
  /* eslint-enable react-hooks/set-state-in-effect */

  function clearFilters() {
    setQuery("");
    setCuisine("All food");
    setServiceWindow("all");
    setFilterMotionTick((current) => current + 1);
  }

  return {
    query,
    setQuery,
    cuisine,
    setCuisine,
    serviceWindow,
    setServiceWindow,
    filterMotionTick,
    setFilterMotionTick,
    showTimeHelp,
    setShowTimeHelp,
    setSelectedOfferId,
    clearFilters,
    effectiveNowMs,
    dinerClaimsByOfferId,
    discoveryResults,
    featuredOffers,
    resolvedSelectedOfferId,
    selectedOffer,
  };
}

export type Discovery = ReturnType<typeof useDiscovery>;
