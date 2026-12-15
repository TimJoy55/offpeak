/* eslint-disable @typescript-eslint/no-explicit-any */
// Building blocks of the restaurant dashboard.
import { money } from "@/lib/business";
import { AnimatedNumber } from "@/components/animated-number";
import { date } from "../shared";
import { Metric } from "../ui";

export function SummaryCard({ value, format, label, detail }: any) {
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

export function EstimateCard({ label, value, tone = "default" }: any) {
  return (
    <article className={tone === "negative" ? "planner-estimate negative" : "planner-estimate"}>
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

export function PlannerComposition({ estimate }: any) {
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

export function OfferStateColumn({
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
