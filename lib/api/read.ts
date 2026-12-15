/* eslint-disable @typescript-eslint/no-explicit-any */
// Builds the GET payload: public restaurant offers plus the data each role may see.
import { balances, database, now } from "@/lib/server";

async function publicRestaurants(d: ReturnType<typeof database>) {
  return (
    await d
      .prepare(
        "SELECT r.*,o.id offer_id,o.percent,o.start,o.end,o.capacity,o.active,o.terms,o.image offer_image,(SELECT COUNT(*) FROM claims c WHERE c.offer_id=o.id) claimed FROM restaurants r LEFT JOIN offers o ON o.restaurant_id=r.id WHERE r.status='approved' ORDER BY o.percent DESC",
      )
      .all()
  ).results;
}

export async function loadAppData(user: any) {
  const d = database();
  const restaurants = await publicRestaurants(d);

  let claims: any[] = [];
  let managed: any[] = [];
  let transactions: any[] = [];
  let offers: any[] = [];
  let applications: any[] = [];

  if (user) {
    // Admins see everything, restaurants see their own venues, diners see their own claims.
    const clause =
      user.role === "admin" ? "1=1" : user.role === "restaurant" ? "r.owner_id=?" : "c.user_id=?";
    const params = user.role === "admin" ? [] : [user.id];

    claims = (
      await d
        .prepare(
          `SELECT c.*,r.name restaurant,r.id restaurant_id,r.owner_id,o.terms,o.start,t.id transaction_id FROM claims c JOIN offers o ON o.id=c.offer_id JOIN restaurants r ON r.id=o.restaurant_id LEFT JOIN transactions t ON t.claim_id=c.id WHERE ${clause} ORDER BY c.created DESC`,
        )
        .bind(...params)
        .all()
    ).results;

    transactions = (
      await d
        .prepare(
          `SELECT t.*,r.name restaurant FROM transactions t JOIN claims c ON c.id=t.claim_id JOIN offers o ON o.id=c.offer_id JOIN restaurants r ON r.id=o.restaurant_id WHERE ${clause} ORDER BY t.created DESC`,
        )
        .bind(...params)
        .all()
    ).results;

    if (user.role !== "diner") {
      managed = (
        await d
          .prepare(`SELECT * FROM restaurants WHERE ${user.role === "admin" ? "1=1" : "owner_id=?"}`)
          .bind(...params)
          .all()
      ).results;

      offers = (
        await d
          .prepare(
            `SELECT o.*,r.name restaurant,(SELECT COUNT(*) FROM claims WHERE offer_id=o.id) claimed FROM offers o JOIN restaurants r ON r.id=o.restaurant_id WHERE ${user.role === "admin" ? "1=1" : "r.owner_id=?"}`,
          )
          .bind(...params)
          .all()
      ).results;

      if (user.role === "admin") applications = managed;
    }
  }

  return {
    user,
    restaurants,
    claims,
    managed,
    transactions,
    offers,
    applications,
    balance: user ? await balances(user.id) : { points: 0, credit: 0 },
    serverTime: now(),
  };
}
