/** AUD is always represented as integer cents. Credit is funded by the platform. */

export const MIN_BILL_CENTS = 100;
export const MAX_BILL_CENTS = 1_000_000;
export const MIN_DISCOUNT_PERCENT = 1;
export const MAX_DISCOUNT_PERCENT = 80;
export const MIN_PLANNER_DINERS = 1;
export const MAX_PLANNER_DINERS = 1_000;

/**
 * @param {number} value
 * @param {string} label
 * @param {number} minimum
 * @param {number} maximum
 */
export function integerInRange(value, label, minimum, maximum) {
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${label} must be between ${minimum} and ${maximum}.`);
  }
  return value;
}

/**
 * @param {number} amount
 * @param {string} label
 * @param {number} [minimumCents]
 * @param {number} [maximumCents]
 */
export function audToCents(
  amount,
  label,
  minimumCents = 0,
  maximumCents = MAX_BILL_CENTS,
) {
  if (!Number.isFinite(amount)) {
    throw new Error(`${label} must be a valid AUD amount.`);
  }

  const cents = Math.round(amount * 100);
  if (!Number.isSafeInteger(cents) || cents < minimumCents || cents > maximumCents) {
    throw new Error(
      `${label} must be between ${money(minimumCents)} and ${money(maximumCents)}.`,
    );
  }
  return cents;
}

/**
 * @param {number} bill
 * @param {number} percent
 * @param {number} [creditBalance]
 * @param {boolean} [useCredit]
 */
export function totals(bill, percent, creditBalance = 0, useCredit = false) {
  if (!Number.isSafeInteger(bill) || bill < MIN_BILL_CENTS || bill > MAX_BILL_CENTS) {
    throw new Error("Bill must be between $1 and $10,000.");
  }
  if (
    !Number.isInteger(percent) ||
    percent < MIN_DISCOUNT_PERCENT ||
    percent > MAX_DISCOUNT_PERCENT
  ) {
    throw new Error("Discount must be 1-80%.");
  }

  const discounted = Math.round((bill * (100 - percent)) / 100);
  const credit = useCredit ? Math.min(discounted, creditBalance) : 0;
  const paid = discounted - credit;
  const commission = Math.round(discounted * 0.1);

  return {
    subtotal: bill,
    discounted,
    credit,
    paid,
    commission,
    restaurantNet: discounted - commission,
    points: Math.floor(paid / 100),
  };
}

/**
 * @param {{
 *   targetDiners: number,
 *   originalBillCents: number,
 *   variableCostCents: number,
 *   discountPercent: number,
 * }} input
 */
export function estimateOfferPlanner(input) {
  const targetDiners = integerInRange(
    input.targetDiners,
    "Target number of additional diners",
    MIN_PLANNER_DINERS,
    MAX_PLANNER_DINERS,
  );
  const originalBillCents = integerInRange(
    input.originalBillCents,
    "Expected original food bill per diner",
    MIN_BILL_CENTS,
    MAX_BILL_CENTS,
  );
  const variableCostCents = integerInRange(
    input.variableCostCents,
    "Estimated variable cost per diner",
    0,
    MAX_BILL_CENTS,
  );
  const discountPercent = integerInRange(
    input.discountPercent,
    "Discount percentage",
    MIN_DISCOUNT_PERCENT,
    MAX_DISCOUNT_PERCENT,
  );

  const payment = totals(originalBillCents, discountPercent);
  const contributionPerDiner = payment.restaurantNet - variableCostCents;

  return {
    ...payment,
    targetDiners,
    variableCost: variableCostCents,
    discountPercent,
    contributionPerDiner,
    totalContribution: contributionPerDiner * targetDiners,
    negativeContribution: contributionPerDiner < 0,
  };
}

/**
 * @param {{
 *   targetDiners: number,
 *   originalBillCents: number,
 *   variableCostCents: number,
 *   discountPercent: number,
 * }} input
 * @param {number[]} [discountPercents]
 */
export function buildOfferPlannerComparisons(input, discountPercents) {
  const selected = integerInRange(
    input.discountPercent,
    "Discount percentage",
    MIN_DISCOUNT_PERCENT,
    MAX_DISCOUNT_PERCENT,
  );
  const options = Array.from(
    new Set(
      (discountPercents ?? [selected - 20, selected - 10, selected, selected + 10])
        .map((value) =>
          Math.min(MAX_DISCOUNT_PERCENT, Math.max(MIN_DISCOUNT_PERCENT, Math.round(value))),
        )
        .filter(Number.isInteger),
    ),
  ).sort((left, right) => left - right);

  return options.map((discountPercent) => ({
    ...estimateOfferPlanner({ ...input, discountPercent }),
    selected: discountPercent === selected,
  }));
}

/**
 * @param {{
 *   restaurantId?: string,
 *   targetDiners: number,
 *   discountPercent: number,
 * }} input
 */
export function createOfferDraftFromPlanner(input) {
  return {
    restaurantId: input.restaurantId ?? "",
    percent: String(
      integerInRange(
        input.discountPercent,
        "Discount percentage",
        MIN_DISCOUNT_PERCENT,
        MAX_DISCOUNT_PERCENT,
      ),
    ),
    capacity: String(
      integerInRange(
        input.targetDiners,
        "Target number of additional diners",
        MIN_PLANNER_DINERS,
        MAX_PLANNER_DINERS,
      ),
    ),
  };
}

/**
 * @param {number} cents
 */
export const money = (cents) =>
  new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: "AUD",
  }).format(cents / 100);
