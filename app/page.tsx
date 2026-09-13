/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { startTransition, useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Clock,
  Dot,
  Gift,
  LogOut,
  MapPin,
  RefreshCw,
  Search,
  ShieldCheck,
  Store,
  Ticket,
  Utensils,
  Wallet,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { Toaster, toast } from "sonner";
import {
  audToCents,
  buildOfferPlannerComparisons,
  createOfferDraftFromPlanner,
  estimateOfferPlanner,
  integerInRange,
  money,
  totals,
} from "@/lib/business";
import {
  discoveryWindowMatches,
  rankFeaturedDiscoveryOffers,
  resolveSelectedDiscoveryOfferId,
} from "@/lib/discovery-core.js";
import { localDateTimeToUtcIso } from "@/lib/offer-time";
import { DiscoveryShowcase } from "@/components/discovery-showcase";
import { AnimatedNumber } from "@/components/animated-number";
import { AmbientBackdrop } from "@/components/ambient-backdrop";

type ApiResult = { error?: string; [key: string]: unknown };

const images: Record<string, string> = {
  pizza:
    "https://images.unsplash.com/photo-1726298882916-7a7213a97810?auto=format&fit=crop&w=1200&q=85",
  curry:
    "https://images.unsplash.com/photo-1691501946454-e1ecf6dea91c?auto=format&fit=crop&w=1200&q=85",
  dumplings:
    "https://images.unsplash.com/photo-1684252801327-7e7794c4dd7f?auto=format&fit=crop&w=1200&q=85",
};

function imageSource(image?: string) {
  return image?.startsWith("data:image/") ? image : (images[image ?? ""] ?? images.pizza);
}

const empty = {
  user: null,
  restaurants: [],
  claims: [],
  transactions: [],
  managed: [],
  offers: [],
  applications: [],
  balance: { points: 0, credit: 0 },
};

const validViews = new Set(["discover", "claims", "wallet", "restaurant", "admin"]);
const defaultView = (role?: string) =>
  role === "restaurant" ? "restaurant" : role === "admin" ? "admin" : "discover";
const canView = (view: string, role?: string) =>
  view === "discover" || (view === "claims" || view === "wallet" ? role === "diner" : view === role);
const requestedView = () => new URLSearchParams(window.location.search).get("view");
const DEFAULT_OFFER_TERMS =
  "Food only. One claim per diner. Show code before ordering. This prototype maps one claim to one diner; it is not a reservation or party-size system.";
const examplePlannerInputs = {
  targetDiners: "10",
  originalBill: "50",
  variableCost: "15",
  discount: "30",
};

const date = (value: string) =>
  new Date(value).toLocaleString("en-AU", {
    timeZone: "Australia/Melbourne",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const wholeNumber = (value: number) => Math.round(value).toLocaleString("en-AU");

function scrollToSection(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function offerState(offer: any, nowMs: number) {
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

function discoverOfferState(offer: any, nowMs: number, existingClaim?: any, viewerRole?: string) {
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

function plannerInputsMatchExample(form: Record<string, string>) {
  return (
    form.targetDiners === examplePlannerInputs.targetDiners &&
    form.originalBill === examplePlannerInputs.originalBill &&
    form.variableCost === examplePlannerInputs.variableCost &&
    form.discount === examplePlannerInputs.discount
  );
}

function parseBody(text: string) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

function plannerSnapshot(form: Record<string, string>) {
  return {
    targetDiners: integerInRange(
      Number(form.targetDiners),
      "Target number of additional diners",
      1,
      1_000,
    ),
    originalBillCents: audToCents(
      Number(form.originalBill),
      "Expected original food bill per diner",
      100,
    ),
    variableCostCents: audToCents(
      Number(form.variableCost),
      "Estimated variable cost per diner",
      0,
    ),
    discountPercent: integerInRange(Number(form.discount), "Discount percentage", 1, 80),
  };
}

export default function Home() {
  const [data, setData] = useState<any>(empty);
  const [loading, setLoading] = useState(true);
  const [authResolved, setAuthResolved] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState("discover");
  const [query, setQuery] = useState("");
  const [cuisine, setCuisine] = useState("All food");
  const [serviceWindow, setServiceWindow] = useState<"all" | "available-now" | "later-today">("all");
  const [filterMotionTick, setFilterMotionTick] = useState(0);
  const [selectedOfferId, setSelectedOfferId] = useState("");
  const [showTimeHelp, setShowTimeHelp] = useState(false);
  const [claimSuccessOfferId, setClaimSuccessOfferId] = useState("");
  const [modal, setModal] = useState<any>(null);
  const [modalForm, setModalForm] = useState<Record<string, string>>({});
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState<any>(null);
  const [credit, setCredit] = useState(false);
  const [publishDrawerOpen, setPublishDrawerOpen] = useState(false);
  const [billForm, setBillForm] = useState({ code: "", bill: "" });
  const [offerForm, setOfferForm] = useState({
    restaurantId: "",
    percent: "30",
    capacity: "10",
    start: "",
    end: "",
    terms: DEFAULT_OFFER_TERMS,
    image: "",
  });
  const [plannerForm, setPlannerForm] = useState(examplePlannerInputs);

  async function refresh() {
    try {
      const response = await fetch("/api/offpeak");
      const payload = (await response.json()) as ApiResult;
      if (!response.ok) throw new Error(payload.error);
      setData(payload);
      setError("");
      return payload;
    } catch (caught) {
      setError((caught as Error).message);
      return null;
    } finally {
      setLoading(false);
      setAuthResolved(true);
    }
  }

  useEffect(() => {
    startTransition(() => {
      void refresh();
    });
  }, []);

  const user = data.user;
  const role = user?.role;

  function navigate(next: string, replace = false, accessRole = role) {
    const target = validViews.has(next) && canView(next, accessRole) ? next : defaultView(accessRole);
    const url = new URL(window.location.href);
    url.searchParams.set("view", target);
    window.history[replace ? "replaceState" : "pushState"]({}, "", url);
    setView(target);
  }

  useEffect(() => {
    if (!authResolved) return;
    const requested = requestedView();
    const next =
      requested && validViews.has(requested) && canView(requested, role)
        ? requested
        : defaultView(role);
    if (view !== next) {
      startTransition(() => {
        setView(next);
      });
    }
    if (requested !== next) {
      const url = new URL(window.location.href);
      url.searchParams.set("view", next);
      window.history.replaceState({}, "", url);
    }
  }, [authResolved, role, view]);

  useEffect(() => {
    if (!authResolved) return;
    const onPopState = () => {
      const requested = requestedView();
      const next =
        requested && validViews.has(requested) && canView(requested, role)
          ? requested
          : defaultView(role);
      if (requested !== next) {
        const url = new URL(window.location.href);
        url.searchParams.set("view", next);
        window.history.replaceState({}, "", url);
      }
      setView(next);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [authResolved, role]);

  useEffect(() => {
    const modelContext = (document as any).modelContext;
    if (!modelContext?.registerTool) return;

    const controller = new AbortController();
    Promise.resolve(
      modelContext.registerTool(
        {
          name: "filter_restaurant_offers",
          description: "Filter visible restaurant offers by search text. Does not claim an offer.",
          inputSchema: {
            type: "object",
            properties: { query: { type: "string" } },
            required: ["query"],
            additionalProperties: false,
          },
          annotations: { readOnlyHint: true },
          execute: async (input: any) => {
            if (typeof input.query !== "string" || input.query.length > 200) {
              throw new Error("Invalid query");
            }
            setQuery(input.query);
            const url = new URL(window.location.href);
            url.searchParams.set("view", "discover");
            window.history.pushState({}, "", url);
            setView("discover");
            return { query: input.query };
          },
        },
        { signal: controller.signal },
      ),
    ).catch(() => {});

    return () => controller.abort();
  }, []);

  async function act(action: string, payload: any = {}, close = true) {
    setBusy(true);
    try {
      const response = await fetch("/api/offpeak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...payload }),
      });
      const text = await response.text();
      const body = parseBody(text) as ApiResult | null;

      if (action === "sendCode" && response.ok) {
        setChallenge(body);
        return body;
      }

      if (!response.ok) throw new Error((body as ApiResult)?.error ?? "Unable to complete request.");

      await refresh();
      if (close) setModal(null);

      const successMessage =
        action === "claim"
          ? "Offer claimed. Find your code in My offers."
          : action === "pay"
            ? "Payment complete. Your points are in."
            : action === "redeem"
              ? "$10 credit added to your wallet."
              : action === "createOffer"
                ? "Offer published."
                : "Saved successfully";
      toast.success(successMessage);
      return body;
    } catch (caught) {
      toast.error((caught as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }

  function open(nextModal: any) {
    setModal(nextModal);
    setChallenge(null);
    setCode("");
    setCredit(false);
    setClaimSuccessOfferId("");

    if (nextModal.type === "login") {
      setModalForm(nextModal.mode === "signup" ? { name: "", phone: "" } : { phone: "" });
      return;
    }
    if (nextModal.type === "portal") {
      setModalForm({ email: "", password: "" });
      return;
    }
    if (nextModal.type === "register") {
      setModalForm({
        owner: "",
        email: "",
        password: "",
        name: "",
        cuisine: "",
        suburb: "",
        address: "",
        description: "",
      });
      return;
    }
    if (nextModal.type === "editRestaurant") {
      setModalForm({
        id: nextModal.restaurant.id,
        name: nextModal.restaurant.name,
        cuisine: nextModal.restaurant.cuisine,
        suburb: nextModal.restaurant.suburb,
        address: nextModal.restaurant.address,
        description: nextModal.restaurant.description,
      });
    }
  }

  function modalInput(
    label: string,
    key: string,
    type = "text",
    placeholder = "",
    required = true,
  ) {
    return (
      <label className="field">
        <span>{label}</span>
        <input
          type={type}
          step={type === "number" ? "any" : undefined}
          value={modalForm[key] ?? ""}
          placeholder={placeholder}
          required={required}
          onChange={(event) =>
            setModalForm({
              ...modalForm,
              [key]: event.target.value,
            })
          }
        />
      </label>
    );
  }

  function offerInput(
    label: string,
    key: keyof typeof offerForm,
    type = "text",
    placeholder = "",
    required = true,
  ) {
    return (
      <label className="field">
        <span>{label}</span>
        <input
          type={type}
          step={type === "number" ? "any" : undefined}
          value={offerForm[key]}
          placeholder={placeholder}
          required={required}
          onChange={(event) => setOfferForm({ ...offerForm, [key]: event.target.value })}
        />
      </label>
    );
  }

  function offerDateTimeInput(label: string, key: "start" | "end", defaultTime: string) {
    const [date = "", selectedTime = defaultTime] = offerForm[key].split("T");
    const [hour = defaultTime.slice(0, 2), minute = defaultTime.slice(3, 5)] = selectedTime.split(":");
    const setDateTime = (nextDate: string, nextHour = hour, nextMinute = minute) => {
      setOfferForm({
        ...offerForm,
        [key]: nextDate ? `${nextDate}T${nextHour.padStart(2, "0")}:${nextMinute.padStart(2, "0")}` : "",
      });
    };

    return (
      <fieldset className="date-time-field" data-vaul-no-drag>
        <legend>{label}</legend>
        <div className="date-time-fields">
          <label>
            <span>Date</span>
            <input type="date" required value={date} onChange={(event) => setDateTime(event.target.value)} />
          </label>
          <label>
            <span>Hour</span>
            <select disabled={!date} value={hour} onChange={(event) => setDateTime(date, event.target.value)}>
              {Array.from({ length: 24 }, (_, value) => String(value).padStart(2, "0")).map((value) => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Minute</span>
            <select disabled={!date} value={minute} onChange={(event) => setDateTime(date, hour, event.target.value)}>
              {Array.from({ length: 60 }, (_, value) => String(value).padStart(2, "0")).map((value) => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
          </label>
        </div>
        {!date ? <small className="field-note">Choose a date first to enable the hour and minute selectors.</small> : null}
      </fieldset>
    );
  }

  function attachOfferImage(file?: File) {
    if (!file) {
      setOfferForm({ ...offerForm, image: "" });
      return;
    }

    const permittedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!permittedTypes.includes(file.type)) {
      toast.error("Choose a JPEG, PNG or WebP image.");
      return;
    }
    if (file.size > 500 * 1024) {
      toast.error("Choose an image smaller than 500 KB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== "string") {
        toast.error("We could not read that image.");
        return;
      }
      setOfferForm((current) => ({ ...current, image: result }));
    };
    reader.onerror = () => toast.error("We could not read that image.");
    reader.readAsDataURL(file);
  }

  function plannerInput(
    label: string,
    key: keyof typeof plannerForm,
    type = "number",
    placeholder = "",
    description?: string,
  ) {
    return (
      <label className="field">
        <span>{label}</span>
        <input
          type={type}
          step={type === "number" ? "any" : undefined}
          value={plannerForm[key]}
          placeholder={placeholder}
          onChange={(event) => setPlannerForm({ ...plannerForm, [key]: event.target.value })}
        />
        {description ? <small className="field-note">{description}</small> : null}
      </label>
    );
  }

  const sum = (key: string) =>
    data.transactions.reduce(
      (total: number, transaction: any) => total + Number(transaction[key] ?? 0),
      0,
    );

  const go = (target: string) => {
    if (target !== "discover" && !user) {
      open({ type: "login" });
      return;
    }
    navigate(target);
  };

  const nav = (key: string, label: string, Icon: any) => (
    <button key={key} className={view === key ? "nav active" : "nav"} onClick={() => go(key)}>
      <Icon size={18} />
      {label}
    </button>
  );

  const navItems =
    role === "restaurant"
      ? [
          ["discover", "Discover", Search],
          ["restaurant", "Restaurant dashboard", Store],
        ]
      : role === "admin"
        ? [
            ["discover", "Discover", Search],
            ["admin", "Admin dashboard", ShieldCheck],
          ]
        : [
            ["discover", "Discover", Search],
            ["claims", "My offers", Ticket],
            ["wallet", "Rewards", Gift],
          ];

  const nowMs = data.serverTime ? new Date(data.serverTime).getTime() : 0;
  const effectiveNowMs = nowMs || 0;
  const restaurantOffers = role === "restaurant" ? data.offers : [];
  const restaurantClaims = role === "restaurant" ? data.claims : [];
  const approvedRestaurants = data.managed.filter((restaurant: any) => restaurant.status === "approved");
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
  const activeOffers = restaurantOffers.filter((offer: any) => offerState(offer, nowMs).key === "active");
  const upcomingOffers = restaurantOffers.filter((offer: any) => offerState(offer, nowMs).key === "upcoming");
  const pausedOffers = restaurantOffers.filter((offer: any) => offerState(offer, nowMs).key === "paused");
  const expiredOffers = restaurantOffers.filter((offer: any) => offerState(offer, nowMs).key === "expired");
  const availableClaims = activeOffers.reduce(
    (total: number, offer: any) => total + Math.max(0, Number(offer.capacity) - Number(offer.claimed)),
    0,
  );
  const awaitingBillClaims = restaurantClaims.filter(
    (claim: any) =>
      !claim.transaction_id &&
      claim.status === "claimed" &&
      new Date(claim.expires).getTime() > nowMs,
  );
  const readyClaims = restaurantClaims.filter(
    (claim: any) =>
      !claim.transaction_id &&
      claim.status === "ready" &&
      new Date(claim.expires).getTime() > nowMs,
  );
  const recentTransactions = [...data.transactions].sort(
    (left: any, right: any) => new Date(right.created).getTime() - new Date(left.created).getTime(),
  );
  const usingPlannerExample = plannerInputsMatchExample(plannerForm);
  const currentOfferRestaurantId =
    offerForm.restaurantId || (approvedRestaurants.length === 1 ? approvedRestaurants[0].id : "");

  let plannerEstimate: any = null;
  let plannerComparisons: any[] = [];
  let plannerError = "";

  try {
    const snapshot = plannerSnapshot(plannerForm);
    plannerEstimate = estimateOfferPlanner(snapshot);
    plannerComparisons = buildOfferPlannerComparisons(snapshot);
  } catch (caught) {
    plannerError = (caught as Error).message;
  }
  const modalOfferState =
    modal?.type === "offer"
      ? discoverOfferState(
          modal.offer,
          effectiveNowMs,
          role === "diner" ? dinerClaimsByOfferId.get(modal.offer.offer_id) : undefined,
          role,
        )
      : null;
  const claimJustSucceeded =
    modal?.type === "offer" && claimSuccessOfferId === modal.offer.offer_id && modalOfferState?.ctaMode === "claims";

  const plannerDiscount = Math.min(
    80,
    Math.max(1, Math.round(Number(plannerForm.discount) || Number(examplePlannerInputs.discount))),
  );

  async function submitOffer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const payload = {
        ...offerForm,
        restaurantId: currentOfferRestaurantId,
        percent: Number(offerForm.percent),
        capacity: Number(offerForm.capacity),
        start: localDateTimeToUtcIso(offerForm.start),
        end: localDateTimeToUtcIso(offerForm.end),
      };
      const created = await act("createOffer", payload, false);
      if (!created) return;
      setOfferForm({
        ...offerForm,
        start: "",
        end: "",
        terms: DEFAULT_OFFER_TERMS,
        image: "",
      });
    } catch (caught) {
      toast.error((caught as Error).message);
    }
  }

  function applyPlannerToOffer() {
    if (!plannerEstimate) {
      toast.error(plannerError || "Enter valid planner inputs first.");
      return;
    }

    const draft = createOfferDraftFromPlanner({
      restaurantId: offerForm.restaurantId || approvedRestaurants[0]?.id || "",
      targetDiners: plannerEstimate.targetDiners,
      discountPercent: plannerEstimate.discountPercent,
    });

    setOfferForm({
      ...offerForm,
      ...draft,
      restaurantId: offerForm.restaurantId || draft.restaurantId,
    });
    setPublishDrawerOpen(true);
    toast.success(
      "Planner values copied. Review the restaurant, dining window and terms in the publish drawer before you publish.",
    );
  }

  function prepareClaim(claim: any) {
    setBillForm({
      code: claim.code,
      bill: claim.bill ? (claim.bill / 100).toFixed(2) : "",
    });
    scrollToSection("bill-preparation");
  }

  return (
    <>
      <AmbientBackdrop />
      <Toaster position="top-center" richColors closeButton />
      <header className="topbar">
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/?view=discover" className="brand">
          <span className="brand-icon">
            <Utensils size={21} />
          </span>
          offpeak
          <span className="brand-dot">.</span>
        </a>
        <nav>{navItems.map(([key, label, Icon]: any) => nav(key, label, Icon))}</nav>
        <div className="account">
          {user ? (
            <>
              <span className="avatar">{user.name.slice(0, 1)}</span>
              <span className="username">{user.name}</span>
              <button
                aria-label="Sign out"
                className="icon-btn"
                onClick={async () => {
                  if (await act("logout")) navigate("discover", true);
                }}
              >
                <LogOut size={18} />
              </button>
            </>
          ) : (
            <div className="account-actions">
              <button className="secondary small" onClick={() => open({ type: "login", mode: "signup" })}>
                Sign up
              </button>
              <button className="primary small" onClick={() => open({ type: "login", mode: "login" })}>
                Log in <ArrowUpRight size={16} />
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="shell">
        <div className="subnav">
          <span>
            <MapPin size={15} /> Melbourne, Australia
          </span>
          <div>
            {role === "restaurant" ? (
              <button onClick={() => navigate("restaurant")}>
                <Store size={15} /> Restaurant dashboard
              </button>
            ) : null}
            {role === "admin" ? (
              <button onClick={() => navigate("admin")}>
                <ShieldCheck size={15} /> Admin dashboard
              </button>
            ) : null}
            <button onClick={() => refresh()} aria-label="Refresh data">
              <RefreshCw size={15} />
            </button>
          </div>
        </div>

        {error ? (
          <div className="error-box">
            <strong>We couldn&apos;t load Offpeak.</strong>
            <p>{error}</p>
            <button className="primary small" onClick={() => refresh()}>
              Try again
            </button>
          </div>
        ) : null}

        {view === "discover" ? (
          <>
            <section className="discovery-stage">
              <div className="discovery-copy">
                <div className="discovery-title-row">
                  <div>
                    <p className="eyebrow">MELBOURNE AFTER HOURS</p>
                    <h1>Good food. Better after hours.</h1>
                    <p className="discovery-intro">Find Melbourne dining offers outside the rush.</p>
                  </div>
                  <div className="discovery-meta">
                    <span className="discovery-time-label">Melbourne time</span>
                    <button
                      type="button"
                      className="time-help-button"
                      aria-expanded={showTimeHelp}
                      aria-controls="discover-time-help"
                      onClick={() => setShowTimeHelp((current) => !current)}
                    >
                      What do these filters mean?
                    </button>
                  </div>
                </div>

                <div className="searchbar">
                  <Search size={21} />
                  <input
                    aria-label="Search restaurants"
                    placeholder="A cuisine, a neighbourhood, a craving..."
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                  <span className="search-location">
                    <MapPin size={16} /> Melbourne
                  </span>
                </div>

                <div className="discovery-filter-stack">
                  <div className="filter-group">
                    <span className="filter-label">Cuisine</span>
                    <Tabs
                      value={cuisine}
                      onValueChange={(value) => {
                        setCuisine(value);
                        setFilterMotionTick((current) => current + 1);
                      }}
                    >
                      <TabsList className="cuisine-list">
                        {["All food", "Italian", "Indian", "Asian"].map((item) => (
                          <TabsTrigger key={item} value={item}>
                            {item}
                          </TabsTrigger>
                        ))}
                      </TabsList>
                    </Tabs>
                  </div>
                  <div className="filter-group">
                    <span className="filter-label">Timing</span>
                    <Tabs
                      value={serviceWindow}
                      onValueChange={(value) => {
                        setServiceWindow(value as "all" | "available-now" | "later-today");
                        setFilterMotionTick((current) => current + 1);
                      }}
                    >
                      <TabsList className="cuisine-list service-window-list">
                        <TabsTrigger value="all">All windows</TabsTrigger>
                        <TabsTrigger value="available-now">Available now</TabsTrigger>
                        <TabsTrigger value="later-today">Later today</TabsTrigger>
                      </TabsList>
                    </Tabs>
                  </div>
                </div>

                {showTimeHelp ? (
                  <p id="discover-time-help" className="muted discovery-filter-note">
                    Available now means the dining window is already open. Later today means it begins later on the
                    same Melbourne calendar day.
                  </p>
                ) : null}
              </div>

              {selectedOffer ? (
                <DiscoveryShowcase
                  offers={featuredOffers}
                  selectedOfferId={resolvedSelectedOfferId}
                  onSelectOffer={setSelectedOfferId}
                  onOpenOffer={(offer) => open({ type: "offer", offer })}
                  images={images}
                />
              ) : (
                <div className="featured-offer-empty">
                  <p className="eyebrow">Discover</p>
                  <h2>No matching offers right now</h2>
                  <p className="muted">Try another cuisine, adjust the timing filter, or check back a little later.</p>
                  <button
                    className="secondary small"
                    onClick={() => {
                      setQuery("");
                      setCuisine("All food");
                      setServiceWindow("all");
                      setFilterMotionTick((current) => current + 1);
                    }}
                  >
                    Clear filters
                  </button>
                </div>
              )}
            </section>

            <div className="section-heading discovery-results-heading">
              <div>
                <h2>Melbourne dining windows</h2>
                <p className="muted">Real offer windows, real remaining claim counts, and state cues driven by live data.</p>
              </div>
              <span className="muted">{discoveryResults.length} matching offers</span>
            </div>

            {loading ? (
              <div className="empty-state">Finding your next table...</div>
            ) : discoveryResults.length ? (
              <div className="restaurant-grid">
                {discoveryResults.map((restaurant: any) => (
                  <article
                    className="restaurant-card"
                    key={restaurant.offer_id}
                    data-filter-motion={filterMotionTick % 2 === 0 ? "even" : "odd"}
                  >
                    <button
                      className="photo-button"
                      onClick={() => open({ type: "offer", offer: restaurant })}
                      aria-label={`View ${restaurant.name}`}
                    >
                      <img
                        src={imageSource(restaurant.image)}
                        alt={`${restaurant.cuisine} food at demo restaurant ${restaurant.name}`}
                        onError={(event) => {
                          event.currentTarget.style.display = "none";
                        }}
                      />
                      <span className="discount">
                        {restaurant.percent}% <small>off food</small>
                      </span>
                      <span className="photo-label">{restaurant.cuisine}</span>
                    </button>
                    <div className="card-body">
                      <div className="row">
                        <div>
                          <h3>{restaurant.name}</h3>
                          <p className="muted location">
                            <MapPin size={14} />
                            {restaurant.suburb} <Dot size={14} /> {restaurant.cuisine}
                          </p>
                        </div>
                        <span className={`pill offer-pill ${restaurant.discoveryState.key}`}>
                          {restaurant.discoveryState.label}
                        </span>
                      </div>
                      <p className="card-description">{restaurant.description}</p>
                      <div className="offer-meta-grid compact">
                        <div className="time-line">
                          <Clock size={15} />
                          <span>
                            {date(restaurant.start)} - {date(restaurant.end)}
                            <small>Melbourne time</small>
                          </span>
                        </div>
                      </div>
                      <div className="card-bottom card-action-row">
                        <div>
                          <span>{restaurant.discoveryState.detail}</span>
                        </div>
                        {restaurant.discoveryState.ctaMode === "claims" ? (
                          <button className="card-action" onClick={() => navigate("claims")}>
                            View my offer <ArrowRight size={16} />
                          </button>
                        ) : (
                          <button className="card-action" onClick={() => open({ type: "offer", offer: restaurant })}>
                            View details <ArrowRight size={16} />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <Search />
                <h3>No matching offers</h3>
                <p>Try a different cuisine or search, or check back for fresh offers.</p>
                <button
                  className="secondary"
                  onClick={() => {
                    setQuery("");
                    setCuisine("All food");
                    setServiceWindow("all");
                    setFilterMotionTick((current) => current + 1);
                  }}
                >
                  Clear filters
                </button>
              </div>
            )}

            {!role || role === "diner" ? (
              <section className="loyalty-banner spotlight-panel page-reveal">
                <div className="reward-icon">
                  <Gift size={28} />
                </div>
                <div>
                  <h3>Your appetite has its rewards.</h3>
                  <p>Earn 1 point per $1 spent. Turn 500 points into $10 dining credit.</p>
                </div>
                <button onClick={() => go("wallet")}>
                  Explore rewards <ArrowUpRight size={18} />
                </button>
              </section>
            ) : null}

            <p className="demo-note">Hackathon prototype · Sample restaurants · Simulated verification and payments</p>
          </>
        ) : null}

        {view === "claims" ? (
          <>
            <PageTitle
              eyebrow="YOUR NEXT MEAL"
              title="My offers"
              text="Show your claim code before ordering. Review and pay your bill here."
            />
            {!data.claims.length ? (
              <Empty text="Your claimed offers will appear here." action={() => navigate("discover")} />
            ) : (
              <div className="claim-grid">
                {data.claims.map((claim: any) => (
                  <article className="panel ticket" key={claim.id}>
                    <div className="row">
                      <h3>{claim.restaurant}</h3>
                      <span className="pill">
                        {claim.transaction_id
                          ? "Paid"
                          : new Date(claim.expires) < new Date()
                            ? "Expired"
                            : claim.status === "ready"
                              ? "Bill ready"
                              : "Claimed"}
                      </span>
                    </div>
                    <p>{claim.percent}% off food</p>
                    <div className="claim-code">{claim.code}</div>
                    <p className="muted">
                      Valid {date(claim.start)} - {date(claim.expires)}
                    </p>
                    <p className="muted">{claim.terms}</p>
                    {claim.status === "ready" && !claim.transaction_id && new Date(claim.expires) > new Date() ? (
                      <button className="primary" onClick={() => open({ type: "pay", claim })}>
                        Review bill · {money(Math.round((claim.bill * (100 - claim.percent)) / 100))}
                      </button>
                    ) : null}
                    {claim.transaction_id ? (
                      <span className="success">
                        <Check size={17} /> Payment complete
                      </span>
                    ) : null}
                  </article>
                ))}
              </div>
            )}
          </>
        ) : null}

        {view === "wallet" ? (
          <>
            <PageTitle
              eyebrow="A LITTLE SOMETHING BACK"
              title="Your rewards"
              text={`${user?.name ?? "Your"}'s dining wallet`}
            />
            <div className="wallet-grid">
              <section className="wallet-main spotlight-panel page-reveal">
                <Gift size={30} />
                <p>Loyalty balance</p>
                <h2>
                  <AnimatedNumber value={data.balance.points} format={wholeNumber} />
                  <span> points</span>
                </h2>
                <Progress value={Math.min(100, data.balance.points / 5)} className="reward-progress" />
                <p>{Math.max(0, 500 - data.balance.points)} points to your next $10 reward</p>
                <button
                  className="light-button"
                  disabled={busy || data.balance.points < 500}
                  onClick={() => act("redeem")}
                >
                  Exchange 500 points for $10
                </button>
              </section>
              <section className="panel spotlight-panel page-reveal">
                <Wallet />
                <h3>Available dining credit</h3>
                <div className="big-number">
                  <AnimatedNumber value={data.balance.credit} format={money} />
                </div>
                <p className="muted">
                  Apply your credit when paying your next bill. Points are earned on the amount you pay after credit.
                </p>
              </section>
            </div>
            <h2 className="spaced">Payment history</h2>
            <Transactions rows={data.transactions} />
          </>
        ) : null}

        {view === "restaurant" && user?.role === "restaurant" ? (
          <section className="restaurant-dashboard">
            <div className="dashboard-titlebar">
              <div>
                <p className="eyebrow">RESTAURANT DASHBOARD</p>
                <h1>Service planning for the quieter window.</h1>
                <p className="muted">
                  Use the planner to test offer economics, then publish only after reviewing the real dining window,
                  restaurant and terms.
                </p>
              </div>
              <div className="dashboard-actions">
                <button className="primary" onClick={() => scrollToSection("offer-planner")}>
                  Plan an offer <ArrowRight size={16} />
                </button>
                <button className="secondary" onClick={() => setPublishDrawerOpen(true)}>
                  Create manually
                </button>
                <button className="secondary" onClick={() => scrollToSection("bill-preparation")}>
                  Prepare a bill
                </button>
              </div>
            </div>

            <div className="restaurant-summary-grid">
              <SummaryCard
                value={sum("restaurant_net")}
                format={money}
                label="Net restaurant earnings"
                detail="Completed payments after the 10% platform commission."
              />
              <SummaryCard
                value={data.transactions.length}
                format={wholeNumber}
                label="Completed payments"
                detail="Receipts recorded for your restaurant accounts."
              />
              <SummaryCard
                value={availableClaims}
                format={wholeNumber}
                label="Available claims on live offers"
                detail="Remaining claim slots across currently valid active offers."
              />
              <SummaryCard
                value={awaitingBillClaims.length}
                format={wholeNumber}
                label="Unpaid claims awaiting bill prep"
                detail="Claimed diners who still need a bill prepared by staff."
              />
            </div>

            <div className="restaurant-dashboard-grid">
              <section id="offer-planner" className="panel planner-panel spotlight-panel page-reveal">
                <div className="planner-header">
                  <div>
                    <p className="eyebrow">OFFER ECONOMICS PLANNER</p>
                    <h2>Model one additional diner at a time, then scale it up carefully</h2>
                  </div>
                  <button className="text-button" onClick={() => setPlannerForm(examplePlannerInputs)}>
                    Use example inputs
                  </button>
                </div>
                <p className="muted">
                  Estimates based on your inputs. Contribution excludes fixed costs and assumes these diners are
                  additional business. Target diners are not a forecast.
                </p>
                {usingPlannerExample ? (
                  <p className="notice subtle">
                    Example inputs only, not restaurant data. This prototype maps one claim to one diner; it is not a
                    reservation or party-size system.
                  </p>
                ) : null}

                <div className="planner-workspace">
                  <div className="planner-form-grid">
                    {plannerInput(
                      "Target number of additional diners",
                      "targetDiners",
                      "number",
                      "10",
                      "Used only for planning and as a suggested claim capacity.",
                    )}
                    {plannerInput(
                      "Expected original food bill per diner (AUD)",
                      "originalBill",
                      "number",
                      "50.00",
                    )}
                    {plannerInput(
                      "Estimated variable cost per diner (AUD)",
                      "variableCost",
                      "number",
                      "15.00",
                      "For ingredients and other costs caused by serving that diner.",
                    )}
                    <label className="field field-span">
                      <span>Discount percentage</span>
                      <div className="planner-discount-row">
                        <Slider
                          min={1}
                          max={80}
                          step={1}
                          value={[plannerDiscount]}
                          onValueChange={([value]) =>
                            setPlannerForm({
                              ...plannerForm,
                              discount: String(value),
                            })
                          }
                          aria-label="Discount percentage"
                          className="planner-slider"
                        />
                        <input
                          type="number"
                          min="1"
                          max="80"
                          step="1"
                          value={plannerForm.discount}
                          onChange={(event) =>
                            setPlannerForm({
                              ...plannerForm,
                              discount: event.target.value,
                            })
                          }
                        />
                      </div>
                      <small className="field-note">The same 1-80% rule as live offers.</small>
                    </label>
                  </div>

                  <div className="planner-outputs">
                    {plannerError ? (
                      <p className="planner-error">{plannerError}</p>
                    ) : (
                      <>
                        <div className="planner-kpi">
                          <span>Estimated total contribution</span>
                          <strong>{money(plannerEstimate?.totalContribution ?? 0)}</strong>
                          <small>
                            Assuming {plannerEstimate?.targetDiners ?? 0} additional diners all attend and spend the
                            expected amount.
                          </small>
                        </div>

                        <PlannerComposition estimate={plannerEstimate} />

                        <div className="planner-estimate-grid">
                          <EstimateCard label="Diner bill after discount" value={money(plannerEstimate?.discounted ?? 0)} />
                          <EstimateCard label="Platform commission" value={money(plannerEstimate?.commission ?? 0)} />
                          <EstimateCard label="Restaurant receipts" value={money(plannerEstimate?.restaurantNet ?? 0)} />
                          <EstimateCard
                            label="Contribution per additional diner"
                            value={money(plannerEstimate?.contributionPerDiner ?? 0)}
                            tone={plannerEstimate?.negativeContribution ? "negative" : "default"}
                          />
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <div className="planner-comparison">
                  <div className="section-heading compact">
                    <div>
                      <h3>Discount comparison</h3>
                      <p className="muted">Same assumptions, different diner price and contribution trade-offs.</p>
                    </div>
                  </div>
                  <div className="planner-comparison-grid">
                    {plannerComparisons.map((comparison) => (
                      <article
                        key={comparison.discountPercent}
                        className={
                          comparison.negativeContribution
                            ? comparison.selected
                              ? "comparison-card selected warning"
                              : "comparison-card warning"
                            : comparison.selected
                              ? "comparison-card selected"
                              : "comparison-card"
                        }
                      >
                        <div className="row">
                          <strong>{comparison.discountPercent}% off</strong>
                          {comparison.selected ? <span className="pill">Selected</span> : null}
                        </div>
                        <div className="comparison-metric">
                          <span>Diner bill</span>
                          <strong>{money(comparison.discounted)}</strong>
                        </div>
                        <div className="comparison-metric">
                          <span>Commission</span>
                          <strong>{money(comparison.commission)}</strong>
                        </div>
                        <div className="comparison-metric">
                          <span>Contribution per diner</span>
                          <strong>{money(comparison.contributionPerDiner)}</strong>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>

                <div className="planner-footer">
                  <button className="primary" onClick={applyPlannerToOffer}>
                    Create this offer <ArrowRight size={16} />
                  </button>
                  <p className="muted">
                    Planning stays local to this page. The publish drawer only prefills discount and capacity; you
                    still choose an approved restaurant, a dining window and final terms before publishing.
                  </p>
                </div>
              </section>

              <aside className="restaurant-side-panel">
                <section className="panel side-action-panel spotlight-panel page-reveal">
                  <p className="eyebrow">NEXT STEPS</p>
                  <h2>Move from planning to service</h2>
                  <p className="muted">
                    Keep the planner in view, then open the publish drawer only when the economics, timing and terms
                    feel right.
                  </p>
                  <div className="dashboard-action-stack">
                    <button className="primary full" onClick={() => setPublishDrawerOpen(true)}>
                      Open publish drawer
                    </button>
                    <button className="secondary full" onClick={() => scrollToSection("bill-preparation")}>
                      Go to bill preparation
                    </button>
                  </div>
                </section>

                <section className="panel side-action-panel spotlight-panel page-reveal">
                  <div className="section-heading compact">
                    <div>
                      <h2>Offer states</h2>
                      <p className="muted">Actual statuses come from live timing, pause state and claim counts.</p>
                    </div>
                  </div>
                  <div className="offer-state-grid compact-states">
                    <OfferStateColumn
                      title="Active"
                      count={activeOffers.length}
                      emptyText="No live offers right now."
                      offers={activeOffers}
                      busy={busy}
                      onToggle={(id: string) => act("toggleOffer", { id }, false)}
                    />
                    <OfferStateColumn
                      title="Upcoming"
                      count={upcomingOffers.length}
                      emptyText="No upcoming offers yet."
                      offers={upcomingOffers}
                      busy={busy}
                      onToggle={(id: string) => act("toggleOffer", { id }, false)}
                    />
                    <OfferStateColumn
                      title="Paused"
                      count={pausedOffers.length}
                      emptyText="No paused offers."
                      offers={pausedOffers}
                      busy={busy}
                      onToggle={(id: string) => act("toggleOffer", { id }, false)}
                    />
                    <OfferStateColumn
                      title="Expired"
                      count={expiredOffers.length}
                      emptyText="No expired offers yet."
                      offers={expiredOffers}
                      busy={busy}
                      onToggle={(id: string) => act("toggleOffer", { id }, false)}
                      disableToggle
                    />
                  </div>
                </section>
              </aside>
            </div>

            <div className="restaurant-workbench">
              <section id="bill-preparation" className="panel spotlight-panel page-reveal">
                <div className="section-heading compact">
                  <div>
                    <h2>Bill preparation</h2>
                    <p className="muted">Enter the diner&apos;s claim code and original food bill to send it for review.</p>
                  </div>
                  {readyClaims.length ? <span className="pill">{readyClaims.length} ready for diner review</span> : null}
                </div>
                <form
                  className="inline-form"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    const sent = await act("bill", billForm, false);
                    if (!sent) return;
                    setBillForm({ code: "", bill: "" });
                  }}
                >
                  <label className="field">
                    <span>Claim code</span>
                    <input
                      type="text"
                      placeholder="E.g. A1B2C3D4"
                      value={billForm.code}
                      onChange={(event) => setBillForm({ ...billForm, code: event.target.value })}
                      required
                    />
                  </label>
                  <label className="field">
                    <span>Original food bill (AUD)</span>
                    <input
                      type="number"
                      step="any"
                      placeholder="80.00"
                      value={billForm.bill}
                      onChange={(event) => setBillForm({ ...billForm, bill: event.target.value })}
                      required
                    />
                  </label>
                  <button className="primary" disabled={busy}>
                    Send bill for review
                  </button>
                </form>
              </section>

              <section className="panel spotlight-panel page-reveal">
                <div className="section-heading compact">
                  <div>
                    <h2>Claim queue</h2>
                    <p className="muted">Move from claimed to bill-ready without losing sight of already-paid diners.</p>
                  </div>
                </div>
                {restaurantClaims.length ? (
                  <div className="claim-queue">
                    {restaurantClaims.map((claim: any) => (
                      <article className="claim-queue-card" key={claim.id}>
                        <div className="row">
                          <div>
                            <strong>{claim.code}</strong>
                            <p className="muted">{claim.restaurant}</p>
                          </div>
                          <span className="pill">
                            {claim.transaction_id
                              ? "Paid"
                              : claim.status === "ready"
                                ? "Bill ready"
                                : new Date(claim.expires).getTime() <= nowMs
                                  ? "Expired"
                                  : "Claimed"}
                          </span>
                        </div>
                        <p className="muted">Window: {date(claim.start)} - {date(claim.expires)}</p>
                        {claim.bill ? (
                          <p className="queue-money">
                            Original bill: <strong>{money(claim.bill)}</strong>
                          </p>
                        ) : null}
                        <div className="actions">
                          {!claim.transaction_id && new Date(claim.expires).getTime() > nowMs ? (
                            <button className="secondary small" onClick={() => prepareClaim(claim)}>
                              {claim.status === "ready" ? "Update bill" : "Prepare bill"}
                            </button>
                          ) : null}
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="muted">No claims yet.</p>
                )}
              </section>
            </div>

            <section className="panel spotlight-panel page-reveal">
              <div className="section-heading compact">
                <div>
                  <h2>Partner restaurants</h2>
                  <p className="muted">Keep restaurant details current before you publish new offer windows.</p>
                </div>
              </div>
              <div className="panel-grid">
                {data.managed.map((restaurant: any) => (
                  <article className="panel inner-panel" key={restaurant.id}>
                    <div className="row">
                      <h3>{restaurant.name}</h3>
                      <span className="pill">{restaurant.status}</span>
                    </div>
                    <p className="muted">{restaurant.address}</p>
                    <button
                      className="text-button"
                      onClick={() => open({ type: "editRestaurant", restaurant })}
                    >
                      Edit restaurant details
                    </button>
                  </article>
                ))}
              </div>
            </section>

            <section className="panel spotlight-panel page-reveal">
              <div className="section-heading compact">
                <div>
                  <h2>Transactions</h2>
                  <p className="muted">
                    Diner payment, platform-funded credit, platform commission and restaurant net are shown together so
                    every receipt reconciles.
                  </p>
                </div>
              </div>
              <Transactions rows={recentTransactions} partner />
            </section>
          </section>
        ) : null}

        {view === "admin" && user?.role === "admin" ? (
          <>
            <PageTitle
              eyebrow="PLATFORM ADMINISTRATION"
              title="A view of the whole table."
              text="Review restaurant partners and oversee platform activity."
            />
            <Stats
              items={[
                {
                  value: data.managed.filter((restaurant: any) => restaurant.status === "approved").length,
                  format: wholeNumber,
                  label: "Approved restaurants",
                },
                { value: sum("paid"), format: money, label: "Diner payments" },
                { value: sum("commission"), format: money, label: "Gross commission" },
                { value: sum("credit"), format: money, label: "Platform credit funded" },
              ]}
            />
            <h2 className="spaced">Restaurant applications & partners</h2>
            <div className="panel-grid">
              {data.applications.map((restaurant: any) => (
                <article className="panel" key={restaurant.id}>
                  <div className="row">
                    <h3>{restaurant.name}</h3>
                    <span className="pill">{restaurant.status}</span>
                  </div>
                  <p>
                    {restaurant.cuisine} · {restaurant.suburb}
                  </p>
                  <p className="muted">{restaurant.address}</p>
                  <p className="muted">{restaurant.description}</p>
                  <div className="actions">
                    {restaurant.status !== "approved" ? (
                      <button
                        className="primary small"
                        disabled={busy}
                        onClick={() =>
                          act("reviewRestaurant", { id: restaurant.id, status: "approved" }, false)
                        }
                      >
                        Approve
                      </button>
                    ) : null}
                    {restaurant.status !== "rejected" ? (
                      <button
                        className="secondary small"
                        disabled={busy}
                        onClick={() =>
                          act("reviewRestaurant", { id: restaurant.id, status: "rejected" }, false)
                        }
                      >
                        Reject / suspend
                      </button>
                    ) : null}
                    <button className="text-button" onClick={() => open({ type: "editRestaurant", restaurant })}>
                      Edit
                    </button>
                  </div>
                </article>
              ))}
            </div>
            <h2 className="spaced">Platform transactions</h2>
            <Transactions rows={data.transactions} admin />
          </>
        ) : null}

        <footer>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="brand" href="/">
            offpeak.
          </a>
          <span>Good food is better shared.</span>
          <div>
            <button onClick={() => open({ type: "portal", role: "restaurant" })}>Restaurant partners</button>
            <button onClick={() => open({ type: "portal", role: "admin" })}>Admin</button>
          </div>
        </footer>
      </main>

      <Drawer direction="right" handleOnly open={publishDrawerOpen} onOpenChange={setPublishDrawerOpen}>
        <DrawerContent className="publish-drawer">
          <div className="publish-drawer-inner">
            <DrawerTitle>Publish offer</DrawerTitle>
            <DrawerDescription>
              Review the approved restaurant, dining window and terms before publishing. Prefill never publishes
              automatically.
            </DrawerDescription>
            <form id="publish-offer" onSubmit={submitOffer}>
              <label className="field">
                <span>Restaurant</span>
                <Select
                  required
                  value={currentOfferRestaurantId}
                  onValueChange={(value) =>
                    setOfferForm({
                      ...offerForm,
                      restaurantId: value,
                    })
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Choose an approved restaurant" />
                  </SelectTrigger>
                  <SelectContent>
                    {approvedRestaurants.map((restaurant: any) => (
                      <SelectItem key={restaurant.id} value={restaurant.id}>
                        {restaurant.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              {offerInput("Discount percent (1-80)", "percent", "number", "30")}
              {offerInput("Maximum claims", "capacity", "number", "20")}
              {offerDateTimeInput("Starts (device-local time)", "start", "18:00")}
              {offerDateTimeInput("Ends (device-local time)", "end", "21:00")}
              <label className="field">
                <span>Offer image <small className="field-note">Optional · JPEG, PNG or WebP · max 500 KB</small></span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => attachOfferImage(event.target.files?.[0])}
                />
              </label>
              {offerForm.image ? (
                <div className="offer-image-preview">
                  <img src={offerForm.image} alt="Selected offer preview" />
                  <button type="button" className="secondary" onClick={() => attachOfferImage()}>
                    Remove image
                  </button>
                </div>
              ) : null}
              <label className="field">
                <span>Offer terms</span>
                <Textarea
                  value={offerForm.terms}
                  onChange={(event) =>
                    setOfferForm({
                      ...offerForm,
                      terms: event.target.value,
                    })
                  }
                />
              </label>
              <p className="notice">
                We convert your device-local times to UTC. Diners see them in Melbourne time. One claim maps to one
                diner in this prototype; it is not a reservation or party-size system.
              </p>
              <div className="drawer-actions">
                <button type="button" className="secondary" onClick={() => setPublishDrawerOpen(false)}>
                  Keep planning
                </button>
                <button className="primary" disabled={busy}>
                  Publish offer
                </button>
              </div>
            </form>
          </div>
        </DrawerContent>
      </Drawer>

      <Dialog
        open={!!modal}
        onOpenChange={(openState) => {
          if (!openState) {
            setModal(null);
            setClaimSuccessOfferId("");
          }
        }}
      >
        <DialogContent className="offpeak-dialog">
          <DialogTitle>
            {modal?.type === "login"
              ? modal.mode === "signup"
                ? "Create your diner account"
                : "Welcome back"
              : modal?.type === "portal"
                ? modal.role === "admin"
                  ? "Admin sign in"
                  : "Restaurant sign in"
                : modal?.type === "register"
                  ? "Join Offpeak as a restaurant"
                  : modal?.type === "offer"
                    ? modal.offer.name
                    : modal?.type === "pay"
                      ? "Review your bill"
                      : "Edit restaurant"}
          </DialogTitle>
          <DialogDescription>
            {modal?.type === "login"
              ? modal.mode === "signup"
                ? "Sign up with your phone number to start claiming dining offers."
                : "Log in with the phone number linked to your diner account."
              : modal?.type === "pay"
                ? "Check the amount with restaurant staff before paying."
                : modal?.type === "offer"
                  ? `${modal.offer.cuisine} · ${modal.offer.suburb}`
                  : "Manage your Offpeak experience."}
          </DialogDescription>

          {modal?.type === "login" ? (
            <form
              onSubmit={async (event) => {
                event.preventDefault();
                if (challenge) {
                  if (await act("verifyCode", { challenge: challenge.challenge, code })) {
                    navigate("discover");
                  }
                  return;
                }
                await act("sendCode", { ...modalForm, intent: modal.mode ?? "login" }, false);
              }}
            >
              {!challenge ? (
                <>
                  {modal?.mode === "signup" ? modalInput("Your name", "name", "text", "Vikas") : null}
                  {modalInput("Phone number", "phone", "tel", "+61 400 000 001")}
                  <p className="notice">Demo verification: your code is shown here; no SMS is sent.</p>
                </>
              ) : (
                <>
                  <p className="notice">
                    Your demo code: <strong>{challenge.demoCode}</strong> · expires in 5 minutes
                  </p>
                  <InputOTP maxLength={6} value={code} onChange={setCode}>
                    <InputOTPGroup>
                      {[0, 1, 2, 3, 4, 5].map((index) => (
                        <InputOTPSlot key={index} index={index} />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                  <button type="button" className="text-button" onClick={() => setChallenge(null)}>
                    Use another number or request a new code
                  </button>
                </>
              )}
              <button className="primary full" disabled={busy || (!!challenge && code.length !== 6)}>
                {challenge ? "Verify & continue" : modal?.mode === "signup" ? "Get sign-up code" : "Get login code"}
              </button>
            </form>
          ) : null}

          {modal?.type === "portal" ? (
            <form
              onSubmit={async (event) => {
                event.preventDefault();
                if (await act("portalLogin", { ...modalForm, role: modal.role })) {
                  navigate(modal.role, false, modal.role);
                }
              }}
            >
              {modalInput("Email", "email", "email")}
              {modalInput("Password", "password", "password")}
              <button className="primary full" disabled={busy}>
                Sign in
              </button>
              {modal.role === "restaurant" ? (
                <button type="button" className="text-button" onClick={() => open({ type: "register" })}>
                  New partner? Apply to join
                </button>
              ) : null}
              <p className="notice">Dedicated judge accounts are listed in the project&apos;s demo guide.</p>
            </form>
          ) : null}

          {modal?.type === "register" ? (
            <form
              onSubmit={async (event) => {
                event.preventDefault();
                if (await act("registerRestaurant", modalForm)) {
                  navigate("restaurant", false, "restaurant");
                }
              }}
            >
              {modalInput("Your name", "owner")}
              {modalInput("Email", "email", "email")}
              {modalInput("Password (10+ characters)", "password", "password")}
              <RestaurantFields modalInput={modalInput} />
              <button className="primary full" disabled={busy}>
                Submit restaurant application
              </button>
              <p className="muted">An administrator must approve your restaurant before you can publish offers.</p>
            </form>
          ) : null}

          {modal?.type === "editRestaurant" ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                act("editRestaurant", modalForm);
              }}
            >
              <RestaurantFields modalInput={modalInput} />
              <button className="primary full" disabled={busy}>
                Save changes
              </button>
            </form>
          ) : null}

          {modal?.type === "offer" ? (
            <>
              <div className="offer-modal-image">
                <img src={imageSource(modal.offer.image)} alt={`${modal.offer.cuisine} dining`} />
                <span className="discount">
                  {modal.offer.percent}% <small>off food</small>
                </span>
              </div>
              <p>{modal.offer.description}</p>
              <p className="location">
                <MapPin size={16} />
                {modal.offer.address}
              </p>
              <p>
                <strong>Dining window</strong>
                <br />
                {date(modal.offer.start)} - {date(modal.offer.end)} (Melbourne)
              </p>
              <p className="notice">{modal.offer.terms}</p>
              {role && role !== "diner" && modalOfferState?.key === "restricted" ? (
                <p className="notice subtle">
                  Claiming is available only to diner accounts. You can review the offer details here without changing
                  your current session.
                </p>
              ) : null}
              {claimJustSucceeded ? (
                <div className="success claim-success-panel">
                  <Check size={18} />
                  <div>
                    <strong>Offer claimed.</strong>
                    <p className="muted">Your claim code is ready in My offers.</p>
                  </div>
                </div>
              ) : null}
              <p className="muted">{modalOfferState?.detail}</p>
              <button
                className="primary full"
                disabled={busy || (!modalOfferState || (modalOfferState.ctaMode !== "claims" && !modalOfferState.claimable))}
                onClick={async () => {
                  const state = modalOfferState;
                  if (!state) return;
                  if (state.ctaMode === "claims") {
                    setModal(null);
                    navigate("claims");
                    return;
                  }
                  if (!user) {
                    open({ type: "login" });
                    return;
                  }
                  if (await act("claim", { id: modal.offer.offer_id }, false)) {
                    setClaimSuccessOfferId(modal.offer.offer_id);
                  }
                }}
              >
                {modalOfferState?.ctaMode === "claims"
                  ? modalOfferState.cta
                  : !modalOfferState?.claimable
                    ? modalOfferState?.label
                    : `Claim ${modal.offer.percent}% off`}
              </button>
              {claimJustSucceeded ? (
                <button
                  className="secondary full"
                  onClick={() => {
                    setModal(null);
                    navigate("claims");
                  }}
                >
                  View my offer
                </button>
              ) : null}
            </>
          ) : null}

          {modal?.type === "pay" ? (
            <>
              <Bill claim={modal.claim} balance={data.balance.credit} useCredit={credit} />
              {data.balance.credit > 0 ? (
                <label className="check-label">
                  <Checkbox checked={credit} onCheckedChange={(value) => setCredit(value === true)} />
                  Use available dining credit ({money(data.balance.credit)})
                </label>
              ) : null}
              <p className="notice">Simulated payment. No real money is charged.</p>
              <button
                className="primary full"
                disabled={busy}
                onClick={() =>
                  act("pay", {
                    id: modal.claim.id,
                    expectedBill: modal.claim.bill,
                    useCredit: credit,
                    expectedCredit: credit ? data.balance.credit : 0,
                  })
                }
              >
                Confirm & pay {money(totals(modal.claim.bill, modal.claim.percent, data.balance.credit, credit).paid)}
              </button>
              <div className="actions">
                <button className="text-button" disabled={busy} onClick={() => act("dispute", { id: modal.claim.id })}>
                  Bill incorrect? Request correction
                </button>
                <button
                  className="text-button"
                  disabled={busy}
                  onClick={() => act("pay", { id: modal.claim.id, expectedBill: modal.claim.bill, fail: true }, false)}
                >
                  Test payment failure
                </button>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function RestaurantFields({ modalInput }: any) {
  return (
    <>
      {modalInput("Restaurant name", "name")}
      {modalInput("Cuisine", "cuisine")}
      {modalInput("Suburb", "suburb")}
      {modalInput("Street address", "address")}
      {modalInput("Description", "description")}
    </>
  );
}

function PageTitle({ eyebrow, title, text }: any) {
  return (
    <div className="page-heading page-reveal">
      <p className="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p className="muted">{text}</p>
    </div>
  );
}

function Empty({ text, action }: any) {
  return (
    <div className="empty-state spotlight-panel page-reveal">
      <Ticket />
      <h3>Nothing here just yet</h3>
      <p>{text}</p>
      <button className="primary" onClick={action}>
        Discover offers
      </button>
    </div>
  );
}

function Stats({ items }: any) {
  return (
    <div className="stats">
      {items.map((item: any) => (
        <div className="panel spotlight-panel stat-card" key={item.label}>
          <div className="big-number">
            <AnimatedNumber value={item.value} format={item.format} />
          </div>
          <p className="muted">{item.label}</p>
        </div>
      ))}
    </div>
  );
}

function SummaryCard({ value, format, label, detail }: any) {
  return (
    <article className="panel spotlight-panel summary-card">
      <div className="big-number">
        <AnimatedNumber value={value} format={format} />
      </div>
      <h3>{label}</h3>
      <p className="muted">{detail}</p>
    </article>
  );
}

function EstimateCard({ label, value, tone = "default" }: any) {
  return (
    <article className={tone === "negative" ? "planner-estimate negative" : "planner-estimate"}>
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function PlannerComposition({ estimate }: any) {
  if (!estimate) return null;

  const discounted = Math.max(1, estimate.discounted);
  const variableCostCovered = Math.min(estimate.variableCost, estimate.restaurantNet);
  const shortfall = Math.max(0, estimate.variableCost - estimate.restaurantNet);
  const positiveContribution = Math.max(0, estimate.contributionPerDiner);

  return (
    <section className="planner-visual" aria-label="Planner composition">
      <div className="section-heading compact">
        <div>
          <h3>Discounted bill composition</h3>
          <p className="muted">
            Discounted bill split into platform commission, estimated variable cost and estimated contribution.
          </p>
        </div>
      </div>
      <div className="planner-visual-bar" aria-hidden="true">
        <span
          className="planner-segment commission"
          style={{ width: `${(estimate.commission / discounted) * 100}%` }}
        />
        <span
          className="planner-segment variable"
          style={{ width: `${(variableCostCovered / discounted) * 100}%` }}
        />
        {positiveContribution > 0 ? (
          <span
            className="planner-segment contribution"
            style={{ width: `${(positiveContribution / discounted) * 100}%` }}
          />
        ) : null}
      </div>
      <div className="planner-visual-legend">
        <Metric label="Commission" value={money(estimate.commission)} />
        <Metric label="Estimated variable cost" value={money(estimate.variableCost)} />
        <Metric
          label={estimate.negativeContribution ? "Contribution per diner" : "Estimated contribution"}
          value={money(estimate.contributionPerDiner)}
        />
      </div>
      {shortfall > 0 ? (
        <div className="planner-shortfall">
          <strong>Estimated shortfall {money(shortfall)}</strong>
          <p className="muted">
            Variable cost exceeds estimated restaurant receipts for this diner, so the shortfall is shown separately.
          </p>
        </div>
      ) : null}
    </section>
  );
}

function OfferStateColumn({
  title,
  count,
  emptyText,
  offers,
  busy,
  onToggle,
  disableToggle = false,
}: any) {
  return (
    <section className="panel offer-state-column">
      <div className="row">
        <h3>{title}</h3>
        <span className="pill">{count}</span>
      </div>
      {offers.length ? (
        <div className="offer-state-list">
          {offers.map((offer: any) => (
            <article className="offer-state-card" key={offer.id}>
              <div className="row">
                <strong>{offer.percent}% off</strong>
                <span className="pill">
                  {offer.claimed} / {offer.capacity} claimed
                </span>
              </div>
              <p className="muted">{offer.restaurant}</p>
              <p className="muted">
                {date(offer.start)} - {date(offer.end)}
              </p>
              <p>{offer.terms}</p>
              {!disableToggle ? (
                <button className="secondary small" disabled={busy} onClick={() => onToggle(offer.id)}>
                  {offer.active ? "Pause offer" : "Activate offer"}
                </button>
              ) : null}
            </article>
          ))}
        </div>
      ) : (
        <p className="muted">{emptyText}</p>
      )}
    </section>
  );
}

function Transactions({ rows, partner = false, admin = false }: any) {
  return (
    <div className="transaction-stack">
      {rows.length ? (
        rows.map((transaction: any) => (
          <article className="transaction-card" key={transaction.id}>
            <div className="transaction-head">
              <div>
                <strong>{transaction.restaurant}</strong>
                <p className="muted">{date(transaction.created)}</p>
                <small>Receipt {transaction.id.slice(0, 8)}</small>
              </div>
              {partner ? (
                <strong>Restaurant net {money(transaction.restaurant_net)}</strong>
              ) : admin ? (
                <strong>Diner paid {money(transaction.paid)}</strong>
              ) : (
                <strong>{money(transaction.paid)}</strong>
              )}
            </div>
            {partner || admin ? (
              <div className="transaction-breakdown-grid">
                <Metric label="Diner payment" value={money(transaction.paid)} />
                <Metric label="Platform-funded credit" value={money(transaction.credit)} />
                <Metric label="Platform commission" value={money(transaction.commission)} />
                <Metric label="Restaurant net earnings" value={money(transaction.restaurant_net)} />
              </div>
            ) : (
              <p className="muted">{transaction.points} points earned</p>
            )}
          </article>
        ))
      ) : (
        <p className="muted">No completed payments yet.</p>
      )}
    </div>
  );
}

function Metric({ label, value }: any) {
  return (
    <div className="transaction-metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Bill({ claim, balance, useCredit }: any) {
  const payment = totals(claim.bill, claim.percent, balance, useCredit);
  return (
    <div className="bill">
      <h3>{claim.restaurant}</h3>
      {[
        ["Original food bill", money(payment.subtotal)],
        [`${claim.percent}% restaurant discount`, `-${money(payment.subtotal - payment.discounted)}`],
        ["Dining credit", `-${money(payment.credit)}`],
        ["You pay", money(payment.paid)],
      ].map(([label, value]) => (
        <div className="list-row" key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
      <p className="muted">You&apos;ll earn {payment.points} points.</p>
    </div>
  );
}
