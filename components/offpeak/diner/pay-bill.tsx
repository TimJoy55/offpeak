/* eslint-disable @typescript-eslint/no-explicit-any */
import { Checkbox } from "@/components/ui/checkbox";
import { money, totals } from "@/lib/business";

type PayBillProps = {
  claim: any;
  availableCredit: number;
  credit: boolean;
  setCredit: (credit: boolean) => void;
  busy: boolean;
  act: (action: string, payload?: any, close?: boolean) => Promise<any>;
};

/** Review a bill the restaurant prepared, optionally apply credit, and pay (simulated). */
export function PayBill({ claim, availableCredit, credit, setCredit, busy, act }: PayBillProps) {
  return (
      <>
        <Bill claim={claim} balance={availableCredit} useCredit={credit} />
        {availableCredit > 0 ? (
          <label className="check-label">
            <Checkbox checked={credit} onCheckedChange={(value) => setCredit(value === true)} />
            Use available dining credit ({money(availableCredit)})
          </label>
        ) : null}
        <p className="notice">Simulated payment. No real money is charged.</p>
        <button
          className="primary full"
          disabled={busy}
          onClick={() =>
            act("pay", {
              id: claim.id,
              expectedBill: claim.bill,
              useCredit: credit,
              expectedCredit: credit ? availableCredit : 0,
            })
          }
        >
          Confirm & pay {money(totals(claim.bill, claim.percent, availableCredit, credit).paid)}
        </button>
        <div className="actions">
          <button className="text-button" disabled={busy} onClick={() => act("dispute", { id: claim.id })}>
            Bill incorrect? Request correction
          </button>
          <button
            className="text-button"
            disabled={busy}
            onClick={() => act("pay", { id: claim.id, expectedBill: claim.bill, fail: true }, false)}
          >
            Test payment failure
          </button>
        </div>
      </>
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
