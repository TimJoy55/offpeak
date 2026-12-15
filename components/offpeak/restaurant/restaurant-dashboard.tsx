/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Dispatch, SetStateAction } from "react";
import { ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { Slider } from "@/components/ui/slider";
import {
  buildOfferPlannerComparisons,
  createOfferDraftFromPlanner,
  estimateOfferPlanner,
  money,
} from "@/lib/business";
import {
  date,
  examplePlannerInputs,
  offerState,
  scrollToSection,
  sumTransactions,
  wholeNumber,
} from "../shared";
import { Transactions } from "../ui";
import { EstimateCard, OfferStateColumn, PlannerComposition, SummaryCard } from "./dashboard-parts";
import { plannerInputsMatchExample, plannerSnapshot, type PlannerForm } from "./planner";
import type { OfferForm } from "./publish-offer-drawer";

type RestaurantDashboardProps = {
  data: any;
  nowMs: number;
  busy: boolean;
  act: (action: string, payload?: any, close?: boolean) => Promise<any>;
  open: (modal: any) => void;
  plannerForm: PlannerForm;
  setPlannerForm: Dispatch<SetStateAction<PlannerForm>>;
  billForm: { code: string; bill: string };
  setBillForm: Dispatch<SetStateAction<{ code: string; bill: string }>>;
  offerForm: OfferForm;
  setOfferForm: Dispatch<SetStateAction<OfferForm>>;
  setPublishDrawerOpen: (open: boolean) => void;
};

/** The restaurant partner's workspace: offer planner, offer states, bill preparation and payouts. */
export function RestaurantDashboard({
  data,
  nowMs,
  busy,
  act,
  open,
  plannerForm,
  setPlannerForm,
  billForm,
  setBillForm,
  offerForm,
  setOfferForm,
  setPublishDrawerOpen,
}: RestaurantDashboardProps) {
  const restaurantOffers = data.offers;
  const restaurantClaims = data.claims;
  const approvedRestaurants = data.managed.filter((restaurant: any) => restaurant.status === "approved");
  const sum = (key: string) => sumTransactions(data.transactions, key);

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

  const plannerDiscount = Math.min(
    80,
    Math.max(1, Math.round(Number(plannerForm.discount) || Number(examplePlannerInputs.discount))),
  );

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

  return (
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
  );
}
