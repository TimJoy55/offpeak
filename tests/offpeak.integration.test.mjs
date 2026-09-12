import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

const baseUrl = process.env.OFFPEAK_BASE_URL ?? "http://127.0.0.1:8787";
const baseOrigin = new URL(baseUrl).origin;

class Session {
  cookie = "";

  async get(path = "/api/offpeak") {
    return this.request("GET", path);
  }

  async post(action, payload = {}, extraHeaders = {}) {
    return this.request("POST", "/api/offpeak", {
      action,
      ...payload,
    }, extraHeaders);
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

      let data = null;
      const text = await response.text();
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          data = { raw: text };
        }
      }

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

function uniqueSuffix() {
  return `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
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

async function registerRestaurant() {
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
  };
  const response = await restaurant.post("registerRestaurant", profile);
  assert.equal(response.status, 200, "restaurant registration should succeed");
  return { restaurant, profile };
}

async function loadRestaurantRecord(session, restaurantName) {
  const response = await session.get();
  assert.equal(response.status, 200, "GET /api/offpeak should succeed");
  const record = response.data.managed.find((item) => item.name === restaurantName);
  assert.ok(record, `expected managed restaurant ${restaurantName}`);
  return record;
}

async function createOffer(session, restaurantId, { percent, capacity, startOffsetMinutes, endOffsetHours, terms }) {
  const start = new Date(Date.now() + startOffsetMinutes * 60_000).toISOString();
  const end = new Date(Date.now() + endOffsetHours * 60 * 60_000).toISOString();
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

test("core journey covers approval, offer claims, payment, points, redemption, and credit reuse", async () => {
  const { restaurant, profile } = await registerRestaurant();
  const pending = await loadRestaurantRecord(restaurant, profile.name);
  assert.equal(pending.status, "pending");

  const preApprovalOffer = await createOffer(restaurant, pending.id, {
    percent: 50,
    capacity: 1,
    startOffsetMinutes: -5,
    endOffsetHours: 24,
    terms: "Food only.",
  });
  assert.equal(preApprovalOffer.status, 400);
  assert.equal(preApprovalOffer.data.error, "Your restaurant must be approved first.");

  const admin = await signInDemoAdmin();
  const applications = await admin.get();
  const application = applications.data.applications.find((item) => item.name === profile.name);
  assert.ok(application, "admin should see the pending application");

  const approve = await admin.post("reviewRestaurant", {
    id: application.id,
    status: "approved",
  });
  assert.equal(approve.status, 200, "admin approval should succeed");

  const approved = await loadRestaurantRecord(restaurant, profile.name);
  assert.equal(approved.status, "approved");

  const firstOffer = await createOffer(restaurant, approved.id, {
    percent: 50,
    capacity: 1,
    startOffsetMinutes: -5,
    endOffsetHours: 24,
    terms: "Food only.",
  });
  assert.equal(firstOffer.status, 200, "approved restaurant should create offers");

  const offersAfterFirstCreate = await restaurant.get();
  const highValueOffer = offersAfterFirstCreate.data.offers.find((item) => item.restaurant === profile.name && item.percent === 50);
  assert.ok(highValueOffer, "restaurant should see the newly created offer");

  const diner = await signInDiner("Primary Diner");
  const discover = await diner.get();
  const offerCard = discover.data.restaurants.find((item) => item.offer_id === highValueOffer.id);
  assert.ok(offerCard, "diner should discover the approved offer");

  const claim = await diner.post("claim", { id: highValueOffer.id });
  assert.equal(claim.status, 200, "diner should claim the offer");

  const duplicateClaim = await diner.post("claim", { id: highValueOffer.id });
  assert.equal(duplicateClaim.status, 400);
  assert.equal(duplicateClaim.data.error, "Already claimed, sold out or no longer available.");

  const secondDiner = await signInDiner("Second Diner");
  const soldOutClaim = await secondDiner.post("claim", { id: highValueOffer.id });
  assert.equal(soldOutClaim.status, 400);
  assert.equal(soldOutClaim.data.error, "Already claimed, sold out or no longer available.");

  const restaurantClaims = await restaurant.get();
  const firstClaim = restaurantClaims.data.claims.find((item) => item.offer_id === highValueOffer.id);
  assert.ok(firstClaim, "restaurant should see the claimed offer");

  const simulatedFailure = await diner.post("pay", {
    id: firstClaim.id,
    expectedBill: 100000,
    fail: true,
  });
  assert.equal(simulatedFailure.status, 402, "simulated payment failure should be reported");

  const bill = await restaurant.post("bill", {
    code: firstClaim.code,
    bill: "1000.00",
  });
  assert.equal(bill.status, 200, "restaurant should submit the bill during the dining window");

  const readyClaim = (await diner.get()).data.claims.find((item) => item.id === firstClaim.id);
  assert.equal(readyClaim.status, "ready");
  assert.equal(readyClaim.bill, 100000);

  const pay = await diner.post("pay", {
    id: readyClaim.id,
    expectedBill: readyClaim.bill,
    useCredit: false,
  });
  assert.equal(pay.status, 200, "payment should succeed after review");

  const afterPay = await diner.get();
  assert.equal(afterPay.data.balance.points, 500, "first payment should award 500 points");
  assert.equal(afterPay.data.balance.credit, 0);
  assert.equal(afterPay.data.transactions.length, 1);
  assert.equal(afterPay.data.transactions[0].commission, 5000);
  assert.equal(afterPay.data.transactions[0].restaurant_net, 45000);

  const redeem = await diner.post("redeem");
  assert.equal(redeem.status, 200, "500 points should redeem for $10 credit");

  const afterRedeem = await diner.get();
  assert.equal(afterRedeem.data.balance.points, 0);
  assert.equal(afterRedeem.data.balance.credit, 1000);

  const doubleRedeem = await diner.post("redeem");
  assert.equal(doubleRedeem.status, 400);
  assert.equal(doubleRedeem.data.error, "You need 500 points to redeem $10 credit.");

  const secondOffer = await createOffer(restaurant, approved.id, {
    percent: 10,
    capacity: 2,
    startOffsetMinutes: -5,
    endOffsetHours: 24,
    terms: "Food only.",
  });
  assert.equal(secondOffer.status, 200);

  const refreshedOffers = await restaurant.get();
  const reusableOffer = refreshedOffers.data.offers.find((item) => item.restaurant === profile.name && item.percent === 10);
  assert.ok(reusableOffer, "restaurant should see the second offer");

  const secondClaimResponse = await diner.post("claim", { id: reusableOffer.id });
  assert.equal(secondClaimResponse.status, 200, "diner should claim a later offer");

  const secondRestaurantClaims = await restaurant.get();
  const secondClaim = secondRestaurantClaims.data.claims.find((item) => item.offer_id === reusableOffer.id);
  assert.ok(secondClaim, "restaurant should receive the second claim");

  const secondBill = await restaurant.post("bill", {
    code: secondClaim.code,
    bill: "100.00",
  });
  assert.equal(secondBill.status, 200, "restaurant should prepare the second bill");

  const readySecondClaim = (await diner.get()).data.claims.find((item) => item.id === secondClaim.id);
  const payWithCredit = await diner.post("pay", {
    id: readySecondClaim.id,
    expectedBill: readySecondClaim.bill,
    useCredit: true,
  });
  assert.equal(payWithCredit.status, 200, "credit should apply to a later transaction");

  const afterCreditPayment = await diner.get();
  assert.equal(afterCreditPayment.data.balance.credit, 0);
  assert.equal(afterCreditPayment.data.balance.points, 80);
  assert.equal(afterCreditPayment.data.transactions.length, 2);

  const latestTransaction = afterCreditPayment.data.transactions[0];
  assert.equal(latestTransaction.credit, 1000);
  assert.equal(latestTransaction.paid, 8000);
  assert.equal(latestTransaction.points, 80);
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
  const { restaurant, profile } = await registerRestaurant();
  const admin = await signInDemoAdmin();
  const application = (await admin.get()).data.applications.find((item) => item.name === profile.name);
  assert.ok(application, "admin should find the second pending application");
  assert.equal((await admin.post("reviewRestaurant", { id: application.id, status: "approved" })).status, 200);

  const approved = await loadRestaurantRecord(restaurant, profile.name);
  assert.equal((await createOffer(restaurant, approved.id, {
    percent: 20,
    capacity: 2,
    startOffsetMinutes: -5,
    endOffsetHours: 24,
    terms: "Food only.",
  })).status, 200);

  const offer = (await restaurant.get()).data.offers.find((item) => item.restaurant === profile.name && item.percent === 20);
  assert.ok(offer, "offer should be visible after creation");

  const diner = await signInDiner("Bill Review");
  assert.equal((await diner.post("claim", { id: offer.id })).status, 200);

  const claim = (await restaurant.get()).data.claims.find((item) => item.offer_id === offer.id);
  assert.ok(claim, "restaurant should receive the claimed offer");

  assert.equal((await restaurant.post("bill", { code: claim.code, bill: "20.00" })).status, 200);
  const firstReady = (await diner.get()).data.claims.find((item) => item.id === claim.id);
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
