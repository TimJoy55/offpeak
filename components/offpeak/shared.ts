/* eslint-disable @typescript-eslint/no-explicit-any */
// Helpers shared by the diner, restaurant and admin screens.

export const images: Record<string, string> = {
  pizza:
    "https://images.unsplash.com/photo-1726298882916-7a7213a97810?auto=format&fit=crop&w=1200&q=85",
  curry:
    "https://images.unsplash.com/photo-1691501946454-e1ecf6dea91c?auto=format&fit=crop&w=1200&q=85",
  dumplings:
    "https://images.unsplash.com/photo-1684252801327-7e7794c4dd7f?auto=format&fit=crop&w=1200&q=85",
};

export function imageSource(image?: string) {
  return image?.startsWith("data:image/") ? image : (images[image ?? ""] ?? images.pizza);
}

export const DEFAULT_OFFER_TERMS =
  "Food only. One claim per diner. Show code before ordering. This prototype maps one claim to one diner; it is not a reservation or party-size system.";
export const examplePlannerInputs = {
  targetDiners: "10",
  originalBill: "50",
  variableCost: "15",
  discount: "30",
};

export const date = (value: string) =>
  new Date(value).toLocaleString("en-AU", {
    timeZone: "Australia/Melbourne",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
export const wholeNumber = (value: number) => Math.round(value).toLocaleString("en-AU");

export function scrollToSection(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

export function offerState(offer: any, nowMs: number) {
  const start = new Date(offer.start).getTime();
  const end = new Date(offer.end).getTime();

  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= nowMs) {
    return {
      key: "expired",
      label: "Expired",
      detail: "Window ended",
    };
  }
  if (!offer.active) {
    return {
      key: "paused",
      label: "Paused",
      detail: "Not currently claimable",
    };
  }
  if (start > nowMs) {
    return {
      key: "upcoming",
      label: "Upcoming",
      detail: `Starts ${date(offer.start)}`,
    };
  }
  return {
    key: "active",
    label: "Active now",
    detail: `${Math.max(0, Number(offer.capacity) - Number(offer.claimed))} claims left`,
  };
}

export function discoverOfferState(offer: any, nowMs: number, existingClaim?: any, viewerRole?: string) {
  const base = offerState(offer, nowMs);
  const remainingClaims = Math.max(0, Number(offer.capacity) - Number(offer.claimed));

  if (existingClaim) {
    return {
      visible: true,
      key: "claimed",
      label: existingClaim.transaction_id ? "Paid" : "Your offer",
      detail: existingClaim.transaction_id
        ? "Receipt available in My offers"
        : existingClaim.status === "ready"
          ? "Bill prepared and awaiting review"
          : `Claim code ${existingClaim.code}`,
      cta: "View my offer",
      ctaMode: "claims",
      claimable: false,
    };
  }

  if (base.key === "paused" || base.key === "expired") {
    return {
      visible: false,
      key: base.key,
    };
  }

  if (base.key === "upcoming") {
    return {
      visible: true,
      key: "upcoming",
      label: "Upcoming",
      detail: `Dining window opens ${date(offer.start)}`,
      cta: "View details",
      ctaMode: "details",
      claimable: false,
    };
  }

  if (remainingClaims <= 0) {
    return {
      visible: true,
      key: "soldout",
      label: "Sold out",
      detail: "All available claims have been taken",
      cta: "View details",
      ctaMode: "details",
      claimable: false,
    };
  }

  if (viewerRole && viewerRole !== "diner") {
    return {
      visible: true,
      key: "restricted",
      label: "Diner only",
      detail: "Claiming requires a diner account.",
      cta: "View details",
      ctaMode: "details",
      claimable: false,
    };
  }

  return {
    visible: true,
    key: "available",
    label: "Claim now",
    detail: `${remainingClaims} claim${remainingClaims === 1 ? "" : "s"} left`,
    cta: `Claim ${offer.percent}% off`,
    ctaMode: "details",
    claimable: true,
  };
}

/** Adds up one numeric column across transaction rows. */
export const sumTransactions = (transactions: any[], key: string) =>
  transactions.reduce((total: number, transaction: any) => total + Number(transaction[key] ?? 0), 0);
