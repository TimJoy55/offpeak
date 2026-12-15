/* eslint-disable @typescript-eslint/no-explicit-any */
import { money } from "@/lib/business";
import { sumTransactions, wholeNumber } from "../shared";
import { PageTitle, Stats, Transactions } from "../ui";

type AdminDashboardProps = {
  managed: any[];
  applications: any[];
  transactions: any[];
  busy: boolean;
  act: (action: string, payload?: any, close?: boolean) => Promise<any>;
  open: (modal: any) => void;
};

/** Platform administration: restaurant approvals and platform-wide totals. */
export function AdminDashboard({ managed, applications, transactions, busy, act, open }: AdminDashboardProps) {
  const sum = (key: string) => sumTransactions(transactions, key);

  return (
    <>
      <PageTitle
        eyebrow="PLATFORM ADMINISTRATION"
        title="A view of the whole table."
        text="Review restaurant partners and oversee platform activity."
      />
      <Stats
        items={[
          {
            value: managed.filter((restaurant: any) => restaurant.status === "approved").length,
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
        {applications.map((restaurant: any) => (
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
      <Transactions rows={transactions} admin />
    </>
  );
}
