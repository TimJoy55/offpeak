/* eslint-disable @typescript-eslint/no-explicit-any */
// Actions for restaurant partners: managing restaurants, offers and bills.
import { field, id, now } from "@/lib/server";
import type { ActionHandler } from "./context";

function utcTimestamp(value: unknown) {
  const timestamp = typeof value === "string" ? value.trim() : "";
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(timestamp)) {
    throw new Error("Offer times must include an explicit UTC timezone.");
  }
  const parsed = new Date(timestamp);
  if (!Number.isFinite(+parsed) || parsed.toISOString() !== timestamp) throw new Error("Choose valid offer times.");
  return parsed;
}

// Admins may also edit any restaurant; owners may edit only their own.
const editRestaurant: ActionHandler = async ({ body, d, user }) => {
  if (!["admin", "restaurant"].includes(user.role)) throw new Error("Access denied.");

  const restaurant = await d.prepare("SELECT * FROM restaurants WHERE id=?").bind(field(body.id)).first<any>();
  if (!restaurant || (user.role !== "admin" && restaurant.owner_id !== user.id)) {
    throw new Error("Access denied.");
  }

  await d
    .prepare("UPDATE restaurants SET name=?,cuisine=?,suburb=?,address=?,description=? WHERE id=?")
    .bind(
      field(body.name, 2, 80),
      field(body.cuisine, 2, 40),
      field(body.suburb, 2, 80),
      field(body.address, 4, 200),
      field(body.description, 10, 500),
      restaurant.id,
    )
    .run();
};

const createOffer: ActionHandler = async ({ body, d, user, requireRole }) => {
  requireRole("restaurant");

  const restaurantId = field(body.restaurantId);
  const restaurant = await d
    .prepare("SELECT * FROM restaurants WHERE id=? AND owner_id=? AND status='approved'")
    .bind(restaurantId, user.id)
    .first();

  if (!restaurant) throw new Error("Your restaurant must be approved first.");

  const percent = Number(body.percent);
  const capacity = Number(body.capacity);
  if (!Number.isInteger(percent) || percent < 1 || percent > 80 || !Number.isInteger(capacity) || capacity < 1 || capacity > 1000) {
    throw new Error("Use a 1–80% discount and 1–1,000 claims.");
  }

  const start = utcTimestamp(body.start);
  const end = utcTimestamp(body.end);
  if (!Number.isFinite(+start) || !Number.isFinite(+end) || end <= start || +end < Date.now()) {
    throw new Error("Choose a valid future offer window.");
  }

  const image = typeof body.image === "string" ? body.image : "";
  if (
    image &&
    (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(image) || image.length > 700_000)
  ) {
    throw new Error("Attach a JPEG, PNG or WebP image smaller than 500 KB.");
  }

  await d
    .prepare("INSERT INTO offers(id,restaurant_id,percent,start,end,capacity,active,terms,image) VALUES(?,?,?,?,?,?,?,?,?)")
    .bind(
      id(),
      restaurantId,
      percent,
      start.toISOString(),
      end.toISOString(),
      capacity,
      1,
      field(body.terms, 3, 500),
      image || null,
    )
    .run();
};

const toggleOffer: ActionHandler = async ({ body, d, user, requireRole }) => {
  requireRole("restaurant");
  await d
    .prepare("UPDATE offers SET active=1-active WHERE id=? AND restaurant_id IN(SELECT id FROM restaurants WHERE owner_id=?)")
    .bind(field(body.id), user.id)
    .run();
};

const bill: ActionHandler = async ({ body, d, user, requireRole }) => {
  requireRole("restaurant");

  const cents = Math.round(Number(body.bill) * 100);
  if (!Number.isSafeInteger(cents) || cents < 100 || cents > 1000000) {
    throw new Error("Bill must be $1–$10,000.");
  }

  const result = await d
    .prepare(
      "UPDATE claims SET bill=?,status='ready' WHERE code=? AND status IN('claimed','ready') AND expires>? AND offer_id IN(SELECT o.id FROM offers o JOIN restaurants r ON r.id=o.restaurant_id WHERE r.owner_id=? AND o.start<=?) AND NOT EXISTS(SELECT 1 FROM transactions WHERE claim_id=claims.id)",
    )
    .bind(cents, field(body.code).toUpperCase(), now(), user.id, now())
    .run();

  if (!result.meta.changes) {
    const claim = await d
      .prepare("SELECT r.owner_id FROM claims c JOIN offers o ON o.id=c.offer_id JOIN restaurants r ON r.id=o.restaurant_id WHERE c.code=?")
      .bind(field(body.code).toUpperCase())
      .first<any>();
    if (claim && claim.owner_id !== user.id) throw new Error("This claim belongs to another restaurant account.");
    throw new Error("Code unavailable, expired, paid, or outside the dining window.");
  }
};

export const restaurantActions: Record<string, ActionHandler> = {
  editRestaurant,
  createOffer,
  toggleOffer,
  bill,
};
