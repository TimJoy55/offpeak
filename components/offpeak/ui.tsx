/* eslint-disable @typescript-eslint/no-explicit-any */
// Small presentational pieces used by more than one screen.
import { Ticket } from "lucide-react";
import { money } from "@/lib/business";
import { AnimatedNumber } from "@/components/animated-number";
import { date } from "./shared";

export function PageTitle({ eyebrow, title, text }: any) {
  return (
    <div className="page-heading page-reveal">
      <p className="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p className="muted">{text}</p>
    </div>
  );
}

export function Empty({ text, action }: any) {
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

export function Stats({ items }: any) {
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

export function Transactions({ rows, partner = false, admin = false }: any) {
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

export function Metric({ label, value }: any) {
  return (
    <div className="transaction-metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
