import test from "node:test";
import assert from "node:assert/strict";
import {
  audToCents,
  buildOfferPlannerComparisons,
  createOfferDraftFromPlanner,
  estimateOfferPlanner,
} from "../lib/business-core.js";

test("offer planner matches the example acceptance economics", () => {
  const estimate = estimateOfferPlanner({
    targetDiners: 10,
    originalBillCents: audToCents(50, "Expected original food bill per diner", 100),
    variableCostCents: audToCents(15, "Estimated variable cost per diner", 0),
    discountPercent: 30,
  });

  assert.deepEqual(
    {
      discounted: estimate.discounted,
      commission: estimate.commission,
      restaurantNet: estimate.restaurantNet,
      contributionPerDiner: estimate.contributionPerDiner,
      totalContribution: estimate.totalContribution,
      negativeContribution: estimate.negativeContribution,
    },
    {
      discounted: 3500,
      commission: 350,
      restaurantNet: 3150,
      contributionPerDiner: 1650,
      totalContribution: 16500,
      negativeContribution: false,
    },
  );
});

test("offer planner keeps cent rounding aligned with payment math", () => {
  const estimate = estimateOfferPlanner({
    targetDiners: 3,
    originalBillCents: audToCents(19.99, "Expected original food bill per diner", 100),
    variableCostCents: audToCents(5.55, "Estimated variable cost per diner", 0),
    discountPercent: 33,
  });

  assert.equal(estimate.discounted, 1339);
  assert.equal(estimate.commission, 134);
  assert.equal(estimate.restaurantNet, 1205);
  assert.equal(estimate.contributionPerDiner, 650);
  assert.equal(estimate.totalContribution, 1950);
});

test("offer planner rejects invalid planner inputs", () => {
  assert.throws(
    () =>
      estimateOfferPlanner({
        targetDiners: 0,
        originalBillCents: 5000,
        variableCostCents: 1500,
        discountPercent: 30,
      }),
    /Target number of additional diners/,
  );

  assert.throws(
    () => audToCents(Number.NaN, "Expected original food bill per diner", 100),
    /Expected original food bill per diner must be a valid AUD amount/,
  );

  assert.throws(
    () =>
      estimateOfferPlanner({
        targetDiners: 4,
        originalBillCents: 5000,
        variableCostCents: -1,
        discountPercent: 30,
      }),
    /Estimated variable cost per diner/,
  );

  assert.throws(
    () =>
      estimateOfferPlanner({
        targetDiners: 4,
        originalBillCents: 5000,
        variableCostCents: 1500,
        discountPercent: 81,
      }),
    /Discount percentage/,
  );
});

test("offer planner flags negative contribution and drives offer prefill comparisons", () => {
  const estimate = estimateOfferPlanner({
    targetDiners: 4,
    originalBillCents: audToCents(10, "Expected original food bill per diner", 100),
    variableCostCents: audToCents(9.5, "Estimated variable cost per diner", 0),
    discountPercent: 20,
  });

  assert.equal(estimate.restaurantNet, 720);
  assert.equal(estimate.contributionPerDiner, -230);
  assert.equal(estimate.totalContribution, -920);
  assert.equal(estimate.negativeContribution, true);

  const comparison = buildOfferPlannerComparisons({
    targetDiners: 4,
    originalBillCents: 1000,
    variableCostCents: 950,
    discountPercent: 20,
  });
  assert.deepEqual(
    comparison.map((row) => row.discountPercent),
    [1, 10, 20, 30],
  );
  assert.equal(comparison.find((row) => row.discountPercent === 20)?.selected, true);

  assert.deepEqual(
    createOfferDraftFromPlanner({
      restaurantId: "r-demo",
      targetDiners: 4,
      discountPercent: 20,
    }),
    {
      restaurantId: "r-demo",
      percent: "20",
      capacity: "4",
    },
  );
});
