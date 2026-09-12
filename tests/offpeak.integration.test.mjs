import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { releaseUserLock } from "../lib/wallet-lock.js";

const baseUrl = process.env.OFFPEAK_BASE_URL ?? "http://127.0.0.1:8787";
const baseOrigin = new URL(baseUrl).origin;
const execFileAsync = promisify(execFile);

class Session {
  cookie = "";

  async get(path = "/api/offpeak") {
    return this.request("GET", path);
  }

  async post(action, payload = {}, extraHeaders = {}) {
    return this.request(
      "POST",
      "/api/offpeak",
      {
        action,
        ...payload,
      },
      extraHeaders,
    );
  }

  async request(method, path, body, extraHeaders = {}) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const headers = { Connection: "close", ...extraHeaders };
      if (this.cookie) headers.Cookie = this.cookie;
      if (method === "POST") {
        headers["Content-Type"] = "application/json";
        headers.Origin ??= baseOrigin;
      }

      const response = await fetchWithRetry(new URL(path, baseUrl), {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });

      const setCookie = response.headers.get("set-cookie");
      if (setCookie) this.cookie = setCookie.split(";", 1)[0];

      const text = await response.text();
      const data = parseBody(text);
      if (response.status !== 503 || !text.startsWith("Your worker")) {
        return { status: response.status, ok: response.ok, data };
      }

      await delay(250);
    }

    throw new Error("Local worker stayed unavailable after retries.");
  }
}

async function fetchWithRetry(url, options) {
  let lastError;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    try {
      return await fetch(url, options);
    } catch (error) {
      lastError = error;
      if (error?.cause?.code !== "ECONNREFUSED") throw error;
      await delay(250);
    }
  }

  throw lastError;
}

function parseBody(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

function uniqueSuffix() {
  return `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

function sum(rows, key) {
  return rows.reduce((total, row) => total + (Number(row[key]) || 0), 0);
}

function transactionTotals(rows) {
  return {
    count: rows.length,
    paid: sum(rows, "paid"),
    credit: sum(rows, "credit"),
    commission: sum(rows, "commission"),
    restaurantNet: sum(rows, "restaurant_net"),
    points: sum(rows, "points"),
  };
}

async function getData(session) {
  const response = await session.get();
  assert.equal(response.status, 200, "GET /api/offpeak should succeed");
  return response.data;
}

async function signInDemoAdmin() {
  const admin = new Session();
  const response = await admin.post("portalLogin", {
    role: "admin",
    email: "admin@offpeak.demo",
    password: "OffpeakAdmin26!",
  });
  assert.equal(response.status, 200, "demo admin should sign in");
  return admin;
}

async function signInDiner(namePrefix = "Test Diner") {
  const diner = new Session();
  const suffix = uniqueSuffix().replace(/\D/g, "").slice(-10).padStart(10, "0");
  const phone = `+614${suffix.slice(-8)}`;
  const send = await diner.post("sendCode", {
    name: `${namePrefix} ${suffix.slice(-4)}`,
    phone,
  });
  assert.equal(send.status, 200, "sendCode should succeed");
  assert.match(send.data.demoCode, /^\d{6}$/);

  const verify = await diner.post("verifyCode", {
    challenge: send.data.challenge,
    code: send.data.demoCode,
  });
  assert.equal(verify.status, 200, "verifyCode should sign the diner in");
  return diner;
}

async function registerRestaurant(overrides = {}) {
  const restaurant = new Session();
  const suffix = uniqueSuffix();
  const profile = {
    owner: `Owner ${suffix}`,
    email: `owner-${suffix}@example.com`,
    password: `Hackathon-${suffix.slice(-6)}!`,
    name: `Readiness ${suffix}`,
    cuisine: "Italian",
    suburb: "Carlton",
    address: `${suffix.slice(-3)} Lygon Street, Carlton`,
    description: "Integration-test restaurant created for readiness verification.",
    ...overrides,
  };
  const response = await restaurant.post("registerRestaurant", profile);
  assert.equal(response.status, 200, "restaurant registration should succeed");
  return { restaurant, profile };
}

async function loadRestaurantRecord(session, restaurantName) {
  const data = await getData(session);
  const record = data.managed.find((item) => item.name === restaurantName);
  assert.ok(record, `expected managed restaurant ${restaurantName}`);
  return record;
}

async function approveRestaurant(admin, restaurantName) {
  const data = await getData(admin);
  const application = data.applications.find((item) => item.name === restaurantName);
  assert.ok(application, `admin should see restaurant application ${restaurantName}`);
  const approve = await admin.post("reviewRestaurant", {
    id: application.id,
    status: "approved",
  });
  assert.equal(approve.status, 200, "admin approval should succeed");
  return application;
}

async function registerAndApproveRestaurant(admin, overrides = {}) {
  const setup = await registerRestaurant(overrides);
  await approveRestaurant(admin, setup.profile.name);
  setup.record = await loadRestaurantRecord(setup.restaurant, setup.profile.name);
  assert.equal(setup.record.status, "approved");
  return setup;
}

async function createOffer(session, restaurantId, { percent, capacity, startOffsetMinutes, endOffsetMinutes, terms }) {
  const start = new Date(Date.now() + startOffsetMinutes * 60_000).toISOString();
  const end = new Date(Date.now() + endOffsetMinutes * 60_000).toISOString();
  const response = await session.post("createOffer", {
    restaurantId,
    percent,
    capacity,
    start,
    end,
    terms,
  });
  return response;
}

test("device-local offer times become explicit UTC and retain their Melbourne display instant", async () => {
  const { stdout } = await execFileAsync(process.execPath, ["-e", "import('./lib/offer-time.js').then(({localDateTimeToUtcIso}) => console.log(localDateTimeToUtcIso('2027-06-15T09:30')))"], {
    cwd: process.cwd(),
    env: { ...process.env, TZ: "America/New_York" },
  });
  const start = stdout.trim();
  assert.equal(start, "2027-06-15T13:30:00.000Z");
  assert.equal(new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Melbourne", hour: "numeric", minute: "2-digit", hour12: false }).format(new Date(start)), "23:30");

  const admin = await signInDemoAdmin();
  const { restaurant, record } = await registerAndApproveRestaurant(admin, { name: `Timezone ${uniqueSuffix()}` });
  const end = "2027-06-16T13:30:00.000Z";
  const created = await restaurant.post("createOffer", { restaurantId: record.id, percent: 20, capacity: 1, start, end, terms: "Timezone regression offer." });
  assert.equal(created.status, 200);
  const stored = await findOfferForRestaurant(restaurant, record.name, (offer) => offer.start === start);
  assert.equal(stored.end, end);
  assert.equal(new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Melbourne", hour: "numeric", minute: "2-digit", hour12: false }).format(new Date(stored.start)), "23:30");
  const ambiguous = await restaurant.post("createOffer", { restaurantId: record.id, percent: 20, capacity: 1, start: "2027-11-01T01:30", end, terms: "Timezone regression offer." });
  assert.equal(ambiguous.status, 400);
  assert.equal(ambiguous.data.error, "Offer times must include an explicit UTC timezone.");
});

test("an expired wallet-lock holder cannot release its replacement lock", async () => {
  const rows = new Map([["wallet:diner", { expires: 20_000 }]]);
  const database = { prepare(sql) { return { bind(lockId, expires) { return { run: async () => {
    if (sql === "DELETE FROM sessions WHERE id=? AND expires=?" && rows.get(lockId)?.expires === expires) rows.delete(lockId);
  } }; } }; } };

  await releaseUserLock(database, "wallet:diner", 10_000);
  assert.deepEqual(rows.get("wallet:diner"), { expires: 20_000 });
  await releaseUserLock(database, "wallet:diner", 20_000);
  assert.equal(rows.has("wallet:diner"), false);
});

async function findOfferForRestaurant(session, restaurantName, predicate) {
  const data = await getData(session);
  const offer = data.offers.find(
    (item) => item.restaurant === restaurantName && (!predicate || predicate(item)),
  );
  assert.ok(offer, `expected offer for restaurant ${restaurantName}`);
  return offer;
}

async function claimByOfferId(session, offerId) {
  const response = await session.post("claim", { id: offerId });
  return response;
}

async function claimRecordForOffer(session, offerId) {
  const data = await getData(session);
  const claim = data.claims.find((item) => item.offer_id === offerId);
  assert.ok(claim, `expected claim for offer ${offerId}`);
  return claim;
}

async function claimRecordById(session, claimId) {
  const data = await getData(session);
  const claim = data.claims.find((item) => item.id === claimId);
  assert.ok(claim, `expected claim ${claimId}`);
  return claim;
}

async function snapshotDiner(session) {
  const data = await getData(session);
  return {
    balance: { ...data.balance },
    claims: data.claims.map((claim) => ({ ...claim })),
    transactions: data.transactions.map((transaction) => ({ ...transaction })),
    totals: transactionTotals(data.transactions),
  };
}

async function snapshotRestaurant(session) {
  const data = await getData(session);
  return {
    managed: data.managed.map((restaurant) => ({ ...restaurant })),
    offers: data.offers.map((offer) => ({ ...offer })),
    claims: data.claims.map((claim) => ({ ...claim })),
    transactions: data.transactions.map((transaction) => ({ ...transaction })),
    totals: transactionTotals(data.transactions),
  };
}

function assertFinancialSnapshotUnchanged(actual, expected, label) {
  assert.deepEqual(
    {
      balance: actual.balance,
      totals: actual.totals,
    },
    {
      balance: expected.balance,
      totals: expected.totals,
    },
    label,
  );
}

test("core journey verifies ready-bill payment failure, successful retry, duplicate-payment guard, and rewards reuse", async () => {
  const admin = await signInDemoAdmin();
  const { restaurant, profile, record } = await registerAndApproveRestaurant(admin);

  const preApproval = await registerRestaurant({
    name: `Pending ${uniqueSuffix()}`,
    email: `pending-${uniqueSuffix()}@example.com`,
  });
  const pendingRecord = await loadRestaurantRecord(preApproval.restaurant, preApproval.profile.name);
  assert.equal(pendingRecord.status, "pending");
  const blockedOffer = await createOffer(preApproval.restaurant, pendingRecord.id, {
    percent: 50,
    capacity: 1,
    startOffsetMinutes: -5,
    endOffsetMinutes: 24 * 60,
    terms: "Food only.",
  });
  assert.equal(blockedOffer.status, 400);
  assert.equal(blockedOffer.data.error, "Your restaurant must be approved first.");

  const firstOfferResponse = await createOffer(restaurant, record.id, {
    percent: 50,
    capacity: 1,
    startOffsetMinutes: -5,
    endOffsetMinutes: 24 * 60,
    terms: "Food only.",
  });
  assert.equal(firstOfferResponse.status, 200, "approved restaurant should create offers");

  const highValueOffer = await findOfferForRestaurant(
    restaurant,
    profile.name,
    (item) => item.percent === 50,
  );

  const diner = await signInDiner("Primary Diner");
  const discover = await getData(diner);
  const offerCard = discover.restaurants.find((item) => item.offer_id === highValueOffer.id);
  assert.ok(offerCard, "diner should discover the approved offer");

  const firstClaimResponse = await claimByOfferId(diner, highValueOffer.id);
  assert.equal(firstClaimResponse.status, 200, "diner should claim the offer");

  const duplicateClaim = await claimByOfferId(diner, highValueOffer.id);
  assert.equal(duplicateClaim.status, 400);
  assert.equal(duplicateClaim.data.error, "Already claimed, sold out or no longer available.");

  const secondDiner = await signInDiner("Second Diner");
  const soldOutClaim = await claimByOfferId(secondDiner, highValueOffer.id);
  assert.equal(soldOutClaim.status, 400);
  assert.equal(soldOutClaim.data.error, "Already claimed, sold out or no longer available.");

  const restaurantClaim = await claimRecordForOffer(restaurant, highValueOffer.id);
  const bill = await restaurant.post("bill", {
    code: restaurantClaim.code,
    bill: "1000.00",
  });
  assert.equal(bill.status, 200, "restaurant should submit the bill during the dining window");

  const readyClaim = await claimRecordById(diner, restaurantClaim.id);
  assert.equal(readyClaim.status, "ready");
  assert.equal(readyClaim.bill, 100000);

  const beforeFailureDiner = await snapshotDiner(diner);
  const beforeFailureRestaurant = await snapshotRestaurant(restaurant);

  const simulatedFailure = await diner.post("pay", {
    id: readyClaim.id,
    expectedBill: readyClaim.bill,
    fail: true,
    useCredit: false,
  });
  assert.equal(simulatedFailure.status, 402, "simulated failure should run on a ready bill");

  const afterFailureDiner = await snapshotDiner(diner);
  const afterFailureRestaurant = await snapshotRestaurant(restaurant);
  assertFinancialSnapshotUnchanged(afterFailureDiner, beforeFailureDiner, "failed payment must not change diner finances");
  assertFinancialSnapshotUnchanged(afterFailureRestaurant, beforeFailureRestaurant, "failed payment must not change restaurant finances");

  const pay = await diner.post("pay", {
    id: readyClaim.id,
    expectedBill: readyClaim.bill,
    useCredit: false,
  });
  assert.equal(pay.status, 200, "payment should succeed after review");

  const duplicatePayment = await diner.post("pay", {
    id: readyClaim.id,
    expectedBill: readyClaim.bill,
    useCredit: false,
  });
  assert.equal(duplicatePayment.status, 400);
  assert.equal(duplicatePayment.data.error, "Payment already processed or credit changed. Refresh before retrying.");

  const afterFirstPaymentDiner = await snapshotDiner(diner);
  const afterFirstPaymentRestaurant = await snapshotRestaurant(restaurant);
  assert.equal(afterFirstPaymentDiner.transactions.length, 1, "only one receipt should exist after retry and duplicate attempt");
  assert.equal(afterFirstPaymentDiner.balance.points, 500);
  assert.equal(afterFirstPaymentDiner.balance.credit, 0);
  assert.deepEqual(afterFirstPaymentDiner.totals, {
    count: 1,
    paid: 50000,
    credit: 0,
    commission: 5000,
    restaurantNet: 45000,
    points: 500,
  });
  assert.deepEqual(afterFirstPaymentRestaurant.totals, {
    count: 1,
    paid: 50000,
    credit: 0,
    commission: 5000,
    restaurantNet: 45000,
    points: 500,
  });

  const afterDuplicatePaymentDiner = await snapshotDiner(diner);
  const afterDuplicatePaymentRestaurant = await snapshotRestaurant(restaurant);
  assertFinancialSnapshotUnchanged(afterDuplicatePaymentDiner, afterFirstPaymentDiner, "duplicate successful payment attempt must not change diner finances");
  assertFinancialSnapshotUnchanged(afterDuplicatePaymentRestaurant, afterFirstPaymentRestaurant, "duplicate successful payment attempt must not change restaurant finances");

  const redeem = await diner.post("redeem");
  assert.equal(redeem.status, 200, "500 points should redeem for $10 credit");
  const afterRedeem = await snapshotDiner(diner);
  assert.equal(afterRedeem.balance.points, 0);
  assert.equal(afterRedeem.balance.credit, 1000);

  const secondOfferResponse = await createOffer(restaurant, record.id, {
    percent: 10,
    capacity: 2,
    startOffsetMinutes: -5,
    endOffsetMinutes: 24 * 60,
    terms: "Food only.",
  });
  assert.equal(secondOfferResponse.status, 200);

  const reusableOffer = await findOfferForRestaurant(
    restaurant,
    profile.name,
    (item) => item.percent === 10,
  );
  assert.equal((await claimByOfferId(diner, reusableOffer.id)).status, 200, "diner should claim a later offer");

  const secondClaim = await claimRecordForOffer(restaurant, reusableOffer.id);
  assert.equal(
    (await restaurant.post("bill", { code: secondClaim.code, bill: "100.00" })).status,
    200,
    "restaurant should prepare the second bill",
  );

  const readySecondClaim = await claimRecordById(diner, secondClaim.id);
  const payWithCredit = await diner.post("pay", {
    id: readySecondClaim.id,
    expectedBill: readySecondClaim.bill,
    useCredit: true,
    expectedCredit: afterRedeem.balance.credit,
  });
  assert.equal(payWithCredit.status, 200, "credit should apply to a later transaction");

  const afterCreditPayment = await snapshotDiner(diner);
  assert.equal(afterCreditPayment.balance.credit, 0);
  assert.equal(afterCreditPayment.balance.points, 80);
  assert.deepEqual(afterCreditPayment.totals, {
    count: 2,
    paid: 58000,
    credit: 1000,
    commission: 5900,
    restaurantNet: 53100,
    points: 580,
  });
});

test("API-level authorization, editing, rejection, pause/resume, expiry, and protected data scoping hold", async () => {
  const admin = await signInDemoAdmin();
  const restaurantA = await registerAndApproveRestaurant(admin, {
    name: `Scope A ${uniqueSuffix()}`,
    email: `scope-a-${uniqueSuffix()}@example.com`,
  });
  const restaurantB = await registerAndApproveRestaurant(admin, {
    name: `Scope B ${uniqueSuffix()}`,
    email: `scope-b-${uniqueSuffix()}@example.com`,
  });

  const offerAResponse = await createOffer(restaurantA.restaurant, restaurantA.record.id, {
    percent: 25,
    capacity: 2,
    startOffsetMinutes: -5,
    endOffsetMinutes: 24 * 60,
    terms: "Food only.",
  });
  assert.equal(offerAResponse.status, 200);
  const offerBResponse = await createOffer(restaurantB.restaurant, restaurantB.record.id, {
    percent: 30,
    capacity: 2,
    startOffsetMinutes: -5,
    endOffsetMinutes: 24 * 60,
    terms: "Food only.",
  });
  assert.equal(offerBResponse.status, 200);

  const offerA = await findOfferForRestaurant(restaurantA.restaurant, restaurantA.profile.name, (item) => item.percent === 25);
  const offerB = await findOfferForRestaurant(restaurantB.restaurant, restaurantB.profile.name, (item) => item.percent === 30);

  const restaurantBOwnView = await snapshotRestaurant(restaurantB.restaurant);
  assert.ok(!restaurantBOwnView.managed.some((item) => item.id === restaurantA.record.id), "restaurant B should not read restaurant A managed records");
  assert.ok(!restaurantBOwnView.offers.some((item) => item.id === offerA.id), "restaurant B should not read restaurant A offers");

  const unauthorizedEdit = await restaurantB.restaurant.post("editRestaurant", {
    id: restaurantA.record.id,
    name: "Hijacked",
    cuisine: "Fusion",
    suburb: "Nowhere",
    address: "1 Fake Street",
    description: "Should not save",
  });
  assert.equal(unauthorizedEdit.status, 400);
  assert.equal(unauthorizedEdit.data.error, "Access denied.");

  const diner = await signInDiner("Scope Diner");
  const dinerEdit = await diner.post("editRestaurant", {
    id: restaurantA.record.id,
    name: "Diner Edit",
    cuisine: "Fusion",
    suburb: "Nowhere",
    address: "2 Fake Street",
    description: "Should not save",
  });
  assert.equal(dinerEdit.status, 400);
  assert.equal(dinerEdit.data.error, "Access denied.");

  const ownerEdit = await restaurantA.restaurant.post("editRestaurant", {
    id: restaurantA.record.id,
    name: restaurantA.profile.name,
    cuisine: "Modern Italian",
    suburb: "Carlton North",
    address: "200 Lygon Street, Carlton North",
    description: "Owner-updated description",
  });
  assert.equal(ownerEdit.status, 200);

  const adminEdit = await admin.post("editRestaurant", {
    id: restaurantA.record.id,
    name: `${restaurantA.profile.name} Admin Reviewed`,
    cuisine: "Modern Italian",
    suburb: "Carlton North",
    address: "205 Lygon Street, Carlton North",
    description: "Admin-reviewed details",
  });
  assert.equal(adminEdit.status, 200);

  const updatedA = await loadRestaurantRecord(restaurantA.restaurant, `${restaurantA.profile.name} Admin Reviewed`);
  assert.equal(updatedA.description, "Admin-reviewed details");
  assert.equal(updatedA.address, "205 Lygon Street, Carlton North");

  const pause = await restaurantA.restaurant.post("toggleOffer", { id: offerA.id });
  assert.equal(pause.status, 200);
  const pausedOffer = await findOfferForRestaurant(
    restaurantA.restaurant,
    `${restaurantA.profile.name} Admin Reviewed`,
    (item) => item.id === offerA.id,
  );
  assert.equal(pausedOffer.active, 0);
  const pausedClaim = await claimByOfferId(diner, offerA.id);
  assert.equal(pausedClaim.status, 400);
  assert.equal(pausedClaim.data.error, "Already claimed, sold out or no longer available.");

  const resume = await restaurantA.restaurant.post("toggleOffer", { id: offerA.id });
  assert.equal(resume.status, 200);
  const resumedOffer = await findOfferForRestaurant(
    restaurantA.restaurant,
    `${restaurantA.profile.name} Admin Reviewed`,
    (item) => item.id === offerA.id,
  );
  assert.equal(resumedOffer.active, 1);

  const approvedClaim = await claimByOfferId(diner, offerA.id);
  assert.equal(approvedClaim.status, 200, "claim should succeed after resume");
  const claimA = await claimRecordForOffer(restaurantA.restaurant, offerA.id);

  const foreignBill = await restaurantB.restaurant.post("bill", {
    code: claimA.code,
    bill: "44.00",
  });
  assert.equal(foreignBill.status, 400);
  assert.equal(foreignBill.data.error, "Code unavailable, expired, paid, or outside the dining window.");

  const ownerBill = await restaurantA.restaurant.post("bill", {
    code: claimA.code,
    bill: "44.00",
  });
  assert.equal(ownerBill.status, 200);
  const readyClaim = await claimRecordById(diner, claimA.id);
  assert.equal(readyClaim.status, "ready");

  const diner2 = await signInDiner("Other Diner");
  const diner2View = await snapshotDiner(diner2);
  assert.ok(!diner2View.claims.some((item) => item.id === claimA.id), "another diner should not see someone else's claim");

  const foreignPay = await diner2.post("pay", {
    id: claimA.id,
    expectedBill: readyClaim.bill,
    useCredit: false,
  });
  assert.equal(foreignPay.status, 400);
  assert.equal(foreignPay.data.error, "This bill is no longer ready for payment.");

  const shortOfferResponse = await createOffer(restaurantA.restaurant, updatedA.id, {
    percent: 15,
    capacity: 1,
    startOffsetMinutes: -5,
    endOffsetMinutes: 0.02,
    terms: "Short window.",
  });
  assert.equal(shortOfferResponse.status, 200);
  const shortOffer = await findOfferForRestaurant(
    restaurantA.restaurant,
    `${restaurantA.profile.name} Admin Reviewed`,
    (item) => item.percent === 15,
  );
  await delay(2000);
  const expiredClaim = await claimByOfferId(diner2, shortOffer.id);
  assert.equal(expiredClaim.status, 400);
  assert.equal(expiredClaim.data.error, "Already claimed, sold out or no longer available.");

  const beforeReject = await new Session().get();
  assert.equal(beforeReject.status, 200);
  assert.ok(beforeReject.data.restaurants.some((item) => item.offer_id === offerB.id), "approved restaurant B offer should be discoverable before rejection");

  const reject = await admin.post("reviewRestaurant", {
    id: restaurantB.record.id,
    status: "rejected",
  });
  assert.equal(reject.status, 200);

  const rejectedRecord = await loadRestaurantRecord(restaurantB.restaurant, restaurantB.profile.name);
  assert.equal(rejectedRecord.status, "rejected");
  const rejectedCreate = await createOffer(restaurantB.restaurant, rejectedRecord.id, {
    percent: 35,
    capacity: 1,
    startOffsetMinutes: -5,
    endOffsetMinutes: 60,
    terms: "Blocked while rejected.",
  });
  assert.equal(rejectedCreate.status, 400);
  assert.equal(rejectedCreate.data.error, "Your restaurant must be approved first.");

  const afterReject = await new Session().get();
  assert.equal(afterReject.status, 200);
  assert.ok(!afterReject.data.restaurants.some((item) => item.offer_id === offerB.id), "rejected restaurant offers should disappear from public discovery");
});

test("parallel requests enforce capacity, duplicate-payment, single redemption, and single-credit spend", async () => {
  const admin = await signInDemoAdmin();
  const { restaurant, profile, record } = await registerAndApproveRestaurant(admin, {
    name: `Race ${uniqueSuffix()}`,
    email: `race-${uniqueSuffix()}@example.com`,
  });

  const offerResponse = await createOffer(restaurant, record.id, {
    percent: 50,
    capacity: 1,
    startOffsetMinutes: -5,
    endOffsetMinutes: 24 * 60,
    terms: "Parallel claim test.",
  });
  assert.equal(offerResponse.status, 200);
  const capacityOffer = await findOfferForRestaurant(restaurant, profile.name, (item) => item.percent === 50);

  const dinerA = await signInDiner("Race A");
  const dinerB = await signInDiner("Race B");
  const claimResults = await Promise.all([
    claimByOfferId(dinerA, capacityOffer.id),
    claimByOfferId(dinerB, capacityOffer.id),
  ]);
  assert.equal(claimResults.filter((item) => item.status === 200).length, 1, "exactly one claim should win capacity one");
  assert.equal(claimResults.filter((item) => item.status === 400).length, 1, "one claim should be rejected when sold out");

  const publicAfterCapacity = await getData(new Session());
  const soldOutOffer = publicAfterCapacity.restaurants.find((item) => item.offer_id === capacityOffer.id);
  assert.ok(soldOutOffer, "sold-out offer should still be represented in API data");
  assert.equal(soldOutOffer.claimed, 1);
  assert.equal(soldOutOffer.capacity, 1);

  const winner =
    (await snapshotDiner(dinerA)).claims.some((item) => item.offer_id === capacityOffer.id) ? dinerA : dinerB;
  const loser = winner === dinerA ? dinerB : dinerA;
  assert.equal((await snapshotDiner(winner)).claims.filter((item) => item.offer_id === capacityOffer.id).length, 1);
  assert.equal((await snapshotDiner(loser)).claims.filter((item) => item.offer_id === capacityOffer.id).length, 0);

  const winnerClaim = await claimRecordForOffer(restaurant, capacityOffer.id);
  assert.equal((await restaurant.post("bill", { code: winnerClaim.code, bill: "1000.00" })).status, 200);
  const readyWinnerClaim = await claimRecordById(winner, winnerClaim.id);

  const duplicatePaymentResults = await Promise.all([
    winner.post("pay", { id: readyWinnerClaim.id, expectedBill: readyWinnerClaim.bill, useCredit: false }),
    winner.post("pay", { id: readyWinnerClaim.id, expectedBill: readyWinnerClaim.bill, useCredit: false }),
  ]);
  assert.equal(duplicatePaymentResults.filter((item) => item.status === 200).length, 1, "only one payment should succeed for a single claim");
  assert.equal(duplicatePaymentResults.filter((item) => item.status === 400).length, 1, "duplicate payment should be rejected");

  const afterDuplicatePayment = await snapshotDiner(winner);
  const afterDuplicatePaymentRestaurant = await snapshotRestaurant(restaurant);
  assert.deepEqual(afterDuplicatePayment.totals, {
    count: 1,
    paid: 50000,
    credit: 0,
    commission: 5000,
    restaurantNet: 45000,
    points: 500,
  });
  assert.deepEqual(afterDuplicatePayment.balance, { points: 500, credit: 0 });
  assert.deepEqual(afterDuplicatePaymentRestaurant.totals, {
    count: 1,
    paid: 50000,
    credit: 0,
    commission: 5000,
    restaurantNet: 45000,
    points: 500,
  });

  const redeemRace = await Promise.all([winner.post("redeem"), winner.post("redeem")]);
  assert.equal(redeemRace.filter((item) => item.status === 200).length, 1, "only one redemption should consume a single 500-point balance");
  assert.equal(redeemRace.filter((item) => item.status === 400).length, 1);

  const afterRedeem = await snapshotDiner(winner);
  assert.deepEqual(afterRedeem.balance, { points: 0, credit: 1000 });
  assert.deepEqual(afterRedeem.totals, {
    count: 1,
    paid: 50000,
    credit: 0,
    commission: 5000,
    restaurantNet: 45000,
    points: 500,
  });

  const creditOfferOneResponse = await createOffer(restaurant, record.id, {
    percent: 10,
    capacity: 2,
    startOffsetMinutes: -5,
    endOffsetMinutes: 24 * 60,
    terms: "Credit race 1.",
  });
  const creditOfferTwoResponse = await createOffer(restaurant, record.id, {
    percent: 20,
    capacity: 2,
    startOffsetMinutes: -5,
    endOffsetMinutes: 24 * 60,
    terms: "Credit race 2.",
  });
  assert.equal(creditOfferOneResponse.status, 200);
  assert.equal(creditOfferTwoResponse.status, 200);

  const creditOfferOne = await findOfferForRestaurant(restaurant, profile.name, (item) => item.terms === "Credit race 1.");
  const creditOfferTwo = await findOfferForRestaurant(restaurant, profile.name, (item) => item.terms === "Credit race 2.");
  assert.equal((await claimByOfferId(winner, creditOfferOne.id)).status, 200);
  assert.equal((await claimByOfferId(winner, creditOfferTwo.id)).status, 200);

  const creditClaimOne = await claimRecordForOffer(restaurant, creditOfferOne.id);
  const creditClaimTwo = await claimRecordForOffer(restaurant, creditOfferTwo.id);
  assert.equal((await restaurant.post("bill", { code: creditClaimOne.code, bill: "100.00" })).status, 200);
  assert.equal((await restaurant.post("bill", { code: creditClaimTwo.code, bill: "100.00" })).status, 200);

  const readyCreditClaimOne = await claimRecordById(winner, creditClaimOne.id);
  const readyCreditClaimTwo = await claimRecordById(winner, creditClaimTwo.id);
  const creditRaceResults = await Promise.all([
    winner.post("pay", { id: readyCreditClaimOne.id, expectedBill: readyCreditClaimOne.bill, useCredit: true, expectedCredit: afterRedeem.balance.credit }),
    winner.post("pay", { id: readyCreditClaimTwo.id, expectedBill: readyCreditClaimTwo.bill, useCredit: true, expectedCredit: afterRedeem.balance.credit }),
  ]);
  assert.equal(creditRaceResults.filter((item) => item.status === 200).length, 1, "only one competing payment should spend the available credit");
  assert.equal(creditRaceResults.filter((item) => item.status === 400).length, 1);

  const afterCreditRace = await snapshotDiner(winner);
  const afterCreditRaceRestaurant = await snapshotRestaurant(restaurant);
  const creditedTransactions = afterCreditRace.transactions.filter((item) => item.credit === 1000);
  assert.equal(creditedTransactions.length, 1, "exactly one transaction should consume the redeemed credit balance");
  const creditedTransaction = creditedTransactions[0];
  assert.equal(afterCreditRace.transactions.length, 2, "only one additional receipt should be created when the single credit balance is contested");
  assert.equal(afterCreditRace.balance.credit, 0);
  assert.equal(afterCreditRace.balance.points, creditedTransaction.points);
  assert.equal(afterCreditRace.totals.credit, 1000, "exactly $10 of platform credit should be persisted across all transactions");
  assert.equal(afterCreditRace.totals.count, 2);
  assert.equal(afterCreditRace.totals.paid, 50000 + creditedTransaction.paid);
  assert.equal(afterCreditRace.totals.commission, 5000 + creditedTransaction.commission);
  assert.equal(afterCreditRace.totals.restaurantNet, 45000 + creditedTransaction.restaurant_net);
  assert.equal(afterCreditRace.totals.points, 500 + creditedTransaction.points);
  assert.equal(afterCreditRaceRestaurant.totals.count, 2);
  assert.equal(afterCreditRaceRestaurant.totals.credit, 1000);
  const stillReadyClaims = afterCreditRace.claims.filter(
    (item) => [creditClaimOne.id, creditClaimTwo.id].includes(item.id) && !item.transaction_id,
  );
  assert.equal(stillReadyClaims.length, 1, "one contested claim should remain unpaid after the losing payment attempt");
});

test("cross-site requests and role misuse are rejected", async () => {
  const crossSite = await new Session().post(
    "sendCode",
    { name: "Cross Site", phone: "+61400000123" },
    { "sec-fetch-site": "cross-site" },
  );
  assert.equal(crossSite.status, 403);
  assert.equal(crossSite.data.error, "Cross-site request rejected.");

  const unauthenticatedAdmin = await new Session().post("reviewRestaurant", {
    id: "missing",
    status: "approved",
  });
  assert.equal(unauthenticatedAdmin.status, 401);
  assert.equal(unauthenticatedAdmin.data.error, "Please sign in to continue.");

  const diner = await signInDiner("Role Check");
  const roleMisuse = await diner.post("createOffer", {
    restaurantId: "missing",
    percent: 20,
    capacity: 2,
    start: new Date(Date.now() - 60_000).toISOString(),
    end: new Date(Date.now() + 3_600_000).toISOString(),
    terms: "Food only.",
  });
  assert.equal(roleMisuse.status, 400);
  assert.equal(roleMisuse.data.error, "You do not have permission for this action.");
});

test("changed bills invalidate stale diner confirmation", async () => {
  const admin = await signInDemoAdmin();
  const { restaurant, profile, record } = await registerAndApproveRestaurant(admin, {
    name: `Bill ${uniqueSuffix()}`,
    email: `bill-${uniqueSuffix()}@example.com`,
  });

  assert.equal(
    (
      await createOffer(restaurant, record.id, {
        percent: 20,
        capacity: 2,
        startOffsetMinutes: -5,
        endOffsetMinutes: 24 * 60,
        terms: "Food only.",
      })
    ).status,
    200,
  );

  const offer = await findOfferForRestaurant(restaurant, profile.name, (item) => item.percent === 20);
  const diner = await signInDiner("Bill Review");
  assert.equal((await claimByOfferId(diner, offer.id)).status, 200);

  const claim = await claimRecordForOffer(restaurant, offer.id);
  assert.equal((await restaurant.post("bill", { code: claim.code, bill: "20.00" })).status, 200);
  const firstReady = await claimRecordById(diner, claim.id);
  assert.equal(firstReady.bill, 2000);

  assert.equal((await restaurant.post("bill", { code: claim.code, bill: "25.00" })).status, 200);
  const stalePayment = await diner.post("pay", {
    id: claim.id,
    expectedBill: firstReady.bill,
    useCredit: false,
  });
  assert.equal(stalePayment.status, 400);
  assert.equal(stalePayment.data.error, "The bill changed. Refresh and review it again.");
});
