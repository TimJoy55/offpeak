/* eslint-disable @typescript-eslint/no-explicit-any */
import { Gift, Wallet } from "lucide-react";
import { money } from "@/lib/business";
import { AnimatedNumber } from "@/components/animated-number";
import { Progress } from "@/components/ui/progress";
import { wholeNumber } from "../shared";
import { PageTitle, Transactions } from "../ui";

type WalletScreenProps = {
  user: any;
  balance: { points: number; credit: number };
  transactions: any[];
  busy: boolean;
  act: (action: string, payload?: any, close?: boolean) => Promise<any>;
};

/** "Rewards": loyalty points, dining credit and the diner's payment history. */
export function WalletScreen({ user, balance, transactions, busy, act }: WalletScreenProps) {
  return (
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
            <AnimatedNumber value={balance.points} format={wholeNumber} />
            <span> points</span>
          </h2>
          <Progress value={Math.min(100, balance.points / 5)} className="reward-progress" />
          <p>{Math.max(0, 500 - balance.points)} points to your next $10 reward</p>
          <button
            className="light-button"
            disabled={busy || balance.points < 500}
            onClick={() => act("redeem")}
          >
            Exchange 500 points for $10
          </button>
        </section>
        <section className="panel spotlight-panel page-reveal">
          <Wallet />
          <h3>Available dining credit</h3>
          <div className="big-number">
            <AnimatedNumber value={balance.credit} format={money} />
          </div>
          <p className="muted">
            Apply your credit when paying your next bill. Points are earned on the amount you pay after credit.
          </p>
        </section>
      </div>
      <h2 className="spaced">Payment history</h2>
      <Transactions rows={transactions} />
    </>
  );
}
