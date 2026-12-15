/* eslint-disable @typescript-eslint/no-explicit-any */
// Actions for diners: claiming offers, paying bills and redeeming points.
import { balances, field, id, now, withUserLock } from "@/lib/server";
import { totals } from "@/lib/business";
import { json, type ActionHandler } from "./context";

const claim: ActionHandler = async ({ body, d, user, requireRole }) => {
  requireRole("diner");

  const result = await d
    .prepare(
      "INSERT INTO claims(id,user_id,offer_id,code,status,percent,expires,created) SELECT ?,?,o.id,?,'claimed',o.percent,o.end,? FROM offers o JOIN restaurants r ON r.id=o.restaurant_id WHERE o.id=? AND o.active=1 AND o.end>? AND r.status='approved' AND (SELECT COUNT(*) FROM claims WHERE offer_id=o.id)<o.capacity AND NOT EXISTS(SELECT 1 FROM claims WHERE user_id=? AND offer_id=o.id)",
    )
    .bind(id(), user.id, id().slice(0, 8).toUpperCase(), now(), field(body.id), now(), user.id)
    .run();

  if (!result.meta.changes) throw new Error("Already claimed, sold out or no longer available.");
};

const dispute: ActionHandler = async ({ body, d, user, requireRole }) => {
  requireRole("diner");
  await d
    .prepare(
      "UPDATE claims SET status='claimed',bill=NULL WHERE id=? AND user_id=? AND status='ready' AND NOT EXISTS(SELECT 1 FROM transactions WHERE claim_id=claims.id)",
    )
    .bind(field(body.id), user.id)
    .run();
};

const pay: ActionHandler = async ({ body, d, user, requireRole }) => {
  requireRole("diner");
  const claim = await d
    .prepare("SELECT * FROM claims WHERE id=? AND user_id=? AND status='ready' AND expires>?")
    .bind(field(body.id), user.id, now())
    .first<any>();

  if (!claim) throw new Error("This bill is no longer ready for payment.");
  if (claim.bill !== body.expectedBill) throw new Error("The bill changed. Refresh and review it again.");
  if (body.fail) {
    return json({ error: "Simulated payment declined. Nothing was charged; you can retry." }, 402);
  }

  await withUserLock(user.id, "wallet", async () => {
    const balance = await balances(user.id);
    if (!!body.useCredit && balance.credit !== Number(body.expectedCredit ?? balance.credit)) {
      throw new Error("Payment already processed or credit changed. Refresh before retrying.");
    }
    const summary = totals(claim.bill, claim.percent, balance.credit, !!body.useCredit);
    const creditSql =
      "((SELECT COUNT(*)*1000 FROM redemptions WHERE user_id=?)-(SELECT COALESCE(SUM(credit),0) FROM transactions WHERE user_id=?))";

    const result = await d
      .prepare(
        `INSERT INTO transactions(id,claim_id,user_id,subtotal,discounted,credit,paid,commission,restaurant_net,points,created) SELECT ?,c.id,?,?,?,?,?,?,?,?,? FROM claims c WHERE c.id=? AND c.user_id=? AND c.status='ready' AND c.bill=? AND c.expires>? AND ${creditSql}>=? AND NOT EXISTS(SELECT 1 FROM transactions WHERE claim_id=c.id)`,
      )
      .bind(
        id(),
        user.id,
        summary.subtotal,
        summary.discounted,
        summary.credit,
        summary.paid,
        summary.commission,
        summary.restaurantNet,
        summary.points,
        now(),
        claim.id,
        user.id,
        claim.bill,
        now(),
        user.id,
        user.id,
        summary.credit,
      )
      .run();

    if (!result.meta.changes) throw new Error("Payment already processed or credit changed. Refresh before retrying.");
  });
};

const redeem: ActionHandler = async ({ d, user, requireRole }) => {
  requireRole("diner");
  await withUserLock(user.id, "wallet", async () => {
    const result = await d
      .prepare(
        "INSERT INTO redemptions(id,user_id,created) SELECT ?,?,? WHERE (SELECT COALESCE(SUM(points),0) FROM transactions WHERE user_id=?)-(SELECT COUNT(*)*500 FROM redemptions WHERE user_id=?)>=500",
      )
      .bind(id(), user.id, now(), user.id, user.id)
      .run();

    if (!result.meta.changes) throw new Error("You need 500 points to redeem $10 credit.");
  });
};

export const dinerActions: Record<string, ActionHandler> = {
  claim,
  dispute,
  pay,
  redeem,
};
