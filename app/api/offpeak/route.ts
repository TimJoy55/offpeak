/* eslint-disable @typescript-eslint/no-explicit-any */
import { balances, database, field, hash, id, now, passwordHash, seed, session, withUserLock } from "@/lib/server";
import { totals } from "@/lib/business";

export const dynamic = "force-dynamic";

function utcTimestamp(value: unknown) {
  const timestamp = typeof value === "string" ? value.trim() : "";
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(timestamp)) {
    throw new Error("Offer times must include an explicit UTC timezone.");
  }
  const parsed = new Date(timestamp);
  if (!Number.isFinite(+parsed) || parsed.toISOString() !== timestamp) throw new Error("Choose valid offer times.");
  return parsed;
}

type ActionBody = { action?: string; [key: string]: unknown };

const json = (data: unknown, status = 200, headers = {}) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });

export async function GET(req: Request) {
  try {
    await seed();
    const d = database();
    const user = await session(req);
    const restaurants = (
      await d
        .prepare(
          "SELECT r.*,o.id offer_id,o.percent,o.start,o.end,o.capacity,o.active,o.terms,o.image offer_image,(SELECT COUNT(*) FROM claims c WHERE c.offer_id=o.id) claimed FROM restaurants r LEFT JOIN offers o ON o.restaurant_id=r.id WHERE r.status='approved' ORDER BY o.percent DESC",
        )
        .all()
    ).results;

    let claims: any[] = [];
    let managed: any[] = [];
    let transactions: any[] = [];
    let offers: any[] = [];
    let applications: any[] = [];

    if (user) {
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

    return json({
      user,
      restaurants,
      claims,
      managed,
      transactions,
      offers,
      applications,
      balance: user ? await balances(user.id) : { points: 0, credit: 0 },
      serverTime: now(),
    });
  } catch (e) {
    console.error(e);
    return json({ error: "The database is unavailable. Please try again shortly." }, 503);
  }
}

export async function POST(req: Request) {
  try {
    if (req.headers.get("sec-fetch-site") === "cross-site") {
      return json({ error: "Cross-site request rejected." }, 403);
    }

    const origin = req.headers.get("origin");
    if (origin && origin !== new URL(req.url).origin) {
      return json({ error: "Invalid request origin." }, 403);
    }

    if (!req.headers.get("content-type")?.includes("application/json")) {
      return json({ error: "JSON required." }, 415);
    }

    const body = (await req.json()) as ActionBody;
    await seed();
    const d = database();
    const user = await session(req);

    const requireRole = (role: string) => {
      if (!user || user.role !== role) throw new Error("You do not have permission for this action.");
    };

    async function signIn(userId: string) {
      const token = id() + id();
      await d
        .prepare("INSERT INTO sessions(id,user_id,expires) VALUES(?,?,?)")
        .bind(await hash(token), userId, Date.now() + 86400000)
        .run();

      return json(
        { ok: true },
        200,
        {
          "Set-Cookie": `offpeak_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400${
            new URL(req.url).protocol === "https:" ? "; Secure" : ""
          }`,
        },
      );
    }

    if (body.action === "logout") {
      const raw = (req.headers.get("cookie") || "")
        .split(";")
        .map((value) => value.trim())
        .find((value) => value.startsWith("offpeak_session="))
        ?.slice(16);

      if (raw) {
        await d.prepare("DELETE FROM sessions WHERE id=?").bind(await hash(raw)).run();
      }

      return json(
        { ok: true },
        200,
        { "Set-Cookie": "offpeak_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0" },
      );
    }

    if (body.action === "sendCode") {
      const phone = field(body.phone, 8, 20).replace(/[\s()-]/g, "");
      if (!/^\+?\d{8,15}$/.test(phone)) throw new Error("Enter a valid phone number.");

      // Requests from older clients omitted intent and historically created a diner,
      // so preserve that behaviour while the current UI sends an explicit mode.
      const intent = body.intent === "login" ? "login" : "signup";
      const existingDiner = await d
        .prepare("SELECT id FROM users WHERE phone=? AND role='diner'")
        .bind(phone)
        .first();

      if (intent === "signup" && existingDiner) {
        throw new Error("An account already exists for this number. Choose Log in instead.");
      }
      if (intent === "login" && !existingDiner) {
        throw new Error("We couldn't find a diner account for this number. Choose Sign up instead.");
      }

      const name = field(body.name || "Diner", 1, 80);
      const challengeId = id();
      const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");

      await d.batch([
        d.prepare("DELETE FROM challenges WHERE phone=? OR expires<?").bind(phone, Date.now()),
        d.prepare("INSERT INTO challenges(id,phone,name,code,expires) VALUES(?,?,?,?,?)").bind(
          challengeId,
          phone,
          name,
          code,
          Date.now() + 300000,
        ),
      ]);

      return json({ challenge: challengeId, demoCode: code });
    }

    if (body.action === "verifyCode") {
      const challenge = await d
        .prepare("DELETE FROM challenges WHERE id=? AND code=? AND expires>? RETURNING *")
        .bind(field(body.challenge), field(body.code, 6, 6), Date.now())
        .first<any>();

      if (!challenge) throw new Error("That code is invalid or expired. Request another code.");

      await d
        .prepare("INSERT OR IGNORE INTO users(id,name,phone,role,password) VALUES(?,?,?,?,?)")
        .bind(id(), challenge.name, challenge.phone, "diner", "")
        .run();

      const account = await d
        .prepare("SELECT id FROM users WHERE phone=? AND role='diner'")
        .bind(challenge.phone)
        .first<any>();

      return signIn(account.id);
    }

    if (body.action === "portalLogin") {
      const portalRole = field(body.role);
      if (!["admin", "restaurant"].includes(portalRole)) throw new Error("Invalid portal.");

      const account = await d
        .prepare("SELECT * FROM users WHERE phone=? AND role=?")
        .bind(field(body.email).toLowerCase(), portalRole)
        .first<any>();

      if (!account || account.password !== (await passwordHash(field(body.password, 1, 128), account.id))) {
        throw new Error("Incorrect email or password.");
      }

      return signIn(account.id);
    }

    if (body.action === "registerRestaurant") {
      const userId = id();
      const email = field(body.email, 5, 150).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email.");

      const password = await passwordHash(field(body.password, 10, 128), userId);

      await d.batch([
        d.prepare("INSERT INTO users(id,name,phone,role,password) VALUES(?,?,?,?,?)").bind(
          userId,
          field(body.owner, 2, 80),
          email,
          "restaurant",
          password,
        ),
        d.prepare(
          "INSERT INTO restaurants(id,owner_id,name,cuisine,suburb,address,description,image,status) VALUES(?,?,?,?,?,?,?,?,?)",
        ).bind(
          id(),
          userId,
          field(body.name, 2, 80),
          field(body.cuisine, 2, 40),
          field(body.suburb, 2, 80),
          field(body.address, 4, 200),
          field(body.description, 10, 500),
          "pizza",
          "pending",
        ),
      ]);

      return signIn(userId);
    }

    if (!user) return json({ error: "Please sign in to continue." }, 401);

    if (body.action === "reviewRestaurant") {
      requireRole("admin");
      const nextStatus = field(body.status);
      if (!["approved", "rejected", "pending"].includes(nextStatus)) throw new Error("Invalid status.");
      await d.prepare("UPDATE restaurants SET status=? WHERE id=?").bind(nextStatus, field(body.id)).run();
    } else if (body.action === "editRestaurant") {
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
    } else if (body.action === "createOffer") {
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
    } else if (body.action === "toggleOffer") {
      requireRole("restaurant");
      await d
        .prepare("UPDATE offers SET active=1-active WHERE id=? AND restaurant_id IN(SELECT id FROM restaurants WHERE owner_id=?)")
        .bind(field(body.id), user.id)
        .run();
    } else if (body.action === "claim") {
      requireRole("diner");

      const result = await d
        .prepare(
          "INSERT INTO claims(id,user_id,offer_id,code,status,percent,expires,created) SELECT ?,?,o.id,?,'claimed',o.percent,o.end,? FROM offers o JOIN restaurants r ON r.id=o.restaurant_id WHERE o.id=? AND o.active=1 AND o.end>? AND r.status='approved' AND (SELECT COUNT(*) FROM claims WHERE offer_id=o.id)<o.capacity AND NOT EXISTS(SELECT 1 FROM claims WHERE user_id=? AND offer_id=o.id)",
        )
        .bind(id(), user.id, id().slice(0, 8).toUpperCase(), now(), field(body.id), now(), user.id)
        .run();

      if (!result.meta.changes) throw new Error("Already claimed, sold out or no longer available.");
    } else if (body.action === "bill") {
      requireRole("restaurant");

      const bill = Math.round(Number(body.bill) * 100);
      if (!Number.isSafeInteger(bill) || bill < 100 || bill > 1000000) {
        throw new Error("Bill must be $1–$10,000.");
      }

      const result = await d
        .prepare(
          "UPDATE claims SET bill=?,status='ready' WHERE code=? AND status IN('claimed','ready') AND expires>? AND offer_id IN(SELECT o.id FROM offers o JOIN restaurants r ON r.id=o.restaurant_id WHERE r.owner_id=? AND o.start<=?) AND NOT EXISTS(SELECT 1 FROM transactions WHERE claim_id=claims.id)",
        )
        .bind(bill, field(body.code).toUpperCase(), now(), user.id, now())
        .run();

      if (!result.meta.changes) {
        const claim = await d
          .prepare("SELECT r.owner_id FROM claims c JOIN offers o ON o.id=c.offer_id JOIN restaurants r ON r.id=o.restaurant_id WHERE c.code=?")
          .bind(field(body.code).toUpperCase())
          .first<any>();
        if (claim && claim.owner_id !== user.id) throw new Error("This claim belongs to another restaurant account.");
        throw new Error("Code unavailable, expired, paid, or outside the dining window.");
      }
    } else if (body.action === "dispute") {
      requireRole("diner");
      await d
        .prepare(
          "UPDATE claims SET status='claimed',bill=NULL WHERE id=? AND user_id=? AND status='ready' AND NOT EXISTS(SELECT 1 FROM transactions WHERE claim_id=claims.id)",
        )
        .bind(field(body.id), user.id)
        .run();
    } else if (body.action === "pay") {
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
    } else if (body.action === "redeem") {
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
    } else {
      throw new Error("Unknown action.");
    }

    return json({ ok: true });
  } catch (e) {
    console.error(e);
    const message = e instanceof Error ? e.message : "Unable to complete request.";

    return json(
      {
        error: /UNIQUE constraint/.test(message)
          ? "That account or claim already exists."
          : /D1|SQLITE|database/i.test(message)
            ? "Unable to save right now. Please retry."
            : message,
      },
      400,
    );
  }
}
