/* eslint-disable @typescript-eslint/no-explicit-any */
import { Check } from "lucide-react";
import { money } from "@/lib/business";
import { date } from "../shared";
import { Empty, PageTitle } from "../ui";

type ClaimsScreenProps = {
  claims: any[];
  open: (modal: any) => void;
  navigate: (view: string) => void;
};

/** "My offers": the diner's claim codes and any bills waiting for payment. */
export function ClaimsScreen({ claims, open, navigate }: ClaimsScreenProps) {
  return (
    <>
      <PageTitle
        eyebrow="YOUR NEXT MEAL"
        title="My offers"
        text="Show your claim code before ordering. Review and pay your bill here."
      />
      {!claims.length ? (
        <Empty text="Your claimed offers will appear here." action={() => navigate("discover")} />
      ) : (
        <div className="claim-grid">
          {claims.map((claim: any) => (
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
  );
}
