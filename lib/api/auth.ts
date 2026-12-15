/* eslint-disable @typescript-eslint/no-explicit-any */
// Sign-in, sign-up and sign-out actions. These run before a session is required.
import { field, hash, id, passwordHash } from "@/lib/server";
import { json, type ActionHandler } from "./context";

const logout: ActionHandler = async ({ req, d }) => {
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
};

const sendCode: ActionHandler = async ({ body, d }) => {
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
};

const verifyCode: ActionHandler = async ({ body, d, signIn }) => {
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
};

const portalLogin: ActionHandler = async ({ body, d, signIn }) => {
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
};

const registerRestaurant: ActionHandler = async ({ body, d, signIn }) => {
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
};

export const authActions: Record<string, ActionHandler> = {
  logout,
  sendCode,
  verifyCode,
  portalLogin,
  registerRestaurant,
};
