/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

// App shell: loads data, owns shared state and navigation, and shows the screen for the current view.
// Each role's screens live in components/offpeak/{diner,restaurant,admin}.
import { startTransition, useEffect, useState } from "react";
import { ArrowUpRight, Gift, LogOut, MapPin, RefreshCw, Search, ShieldCheck, Store, Ticket, Utensils } from "lucide-react";
import { Toaster, toast } from "sonner";
import { AmbientBackdrop } from "@/components/ambient-backdrop";
import { examplePlannerInputs } from "@/components/offpeak/shared";
import { OffpeakDialog } from "@/components/offpeak/offpeak-dialog";
import { useDiscovery } from "@/components/offpeak/diner/use-discovery";
import { DiscoverScreen } from "@/components/offpeak/diner/discover-screen";
import { ClaimsScreen } from "@/components/offpeak/diner/claims-screen";
import { WalletScreen } from "@/components/offpeak/diner/wallet-screen";
import { RestaurantDashboard } from "@/components/offpeak/restaurant/restaurant-dashboard";
import { PublishOfferDrawer, initialOfferForm } from "@/components/offpeak/restaurant/publish-offer-drawer";
import { AdminDashboard } from "@/components/offpeak/admin/admin-dashboard";

type ApiResult = { error?: string; [key: string]: unknown };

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

function parseBody(text: string) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

export default function Home() {
  const [data, setData] = useState<any>(empty);
  const [loading, setLoading] = useState(true);
  const [authResolved, setAuthResolved] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState("discover");
  const [claimSuccessOfferId, setClaimSuccessOfferId] = useState("");
  const [modal, setModal] = useState<any>(null);
  const [modalForm, setModalForm] = useState<Record<string, string>>({});
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState<any>(null);
  const [credit, setCredit] = useState(false);
  const [publishDrawerOpen, setPublishDrawerOpen] = useState(false);
  const [billForm, setBillForm] = useState({ code: "", bill: "" });
  const [offerForm, setOfferForm] = useState(initialOfferForm);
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
  const discovery = useDiscovery(data, role);
  const { setQuery } = discovery;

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
  }, [setQuery]);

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
          <DiscoverScreen
            discovery={discovery}
            loading={loading}
            role={role}
            open={open}
            navigate={navigate}
            go={go}
          />
        ) : null}

        {view === "claims" ? <ClaimsScreen claims={data.claims} open={open} navigate={navigate} /> : null}

        {view === "wallet" ? (
          <WalletScreen
            user={user}
            balance={data.balance}
            transactions={data.transactions}
            busy={busy}
            act={act}
          />
        ) : null}

        {view === "restaurant" && user?.role === "restaurant" ? (
          <RestaurantDashboard
            data={data}
            nowMs={nowMs}
            busy={busy}
            act={act}
            open={open}
            plannerForm={plannerForm}
            setPlannerForm={setPlannerForm}
            billForm={billForm}
            setBillForm={setBillForm}
            offerForm={offerForm}
            setOfferForm={setOfferForm}
            setPublishDrawerOpen={setPublishDrawerOpen}
          />
        ) : null}

        {view === "admin" && user?.role === "admin" ? (
          <AdminDashboard
            managed={data.managed}
            applications={data.applications}
            transactions={data.transactions}
            busy={busy}
            act={act}
            open={open}
          />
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

      <PublishOfferDrawer
        open={publishDrawerOpen}
        onOpenChange={setPublishDrawerOpen}
        managed={data.managed}
        offerForm={offerForm}
        setOfferForm={setOfferForm}
        busy={busy}
        act={act}
      />

      <OffpeakDialog
        modal={modal}
        setModal={setModal}
        modalForm={modalForm}
        setModalForm={setModalForm}
        challenge={challenge}
        setChallenge={setChallenge}
        code={code}
        setCode={setCode}
        credit={credit}
        setCredit={setCredit}
        claimSuccessOfferId={claimSuccessOfferId}
        setClaimSuccessOfferId={setClaimSuccessOfferId}
        user={user}
        role={role}
        availableCredit={data.balance.credit}
        nowMs={discovery.effectiveNowMs}
        dinerClaimsByOfferId={discovery.dinerClaimsByOfferId}
        busy={busy}
        act={act}
        open={open}
        navigate={navigate}
      />
    </>
  );
}
