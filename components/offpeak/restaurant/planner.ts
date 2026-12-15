// Pure helpers for the restaurant offer-economics planner.
import { audToCents, integerInRange } from "@/lib/business";
import { examplePlannerInputs } from "../shared";

export type PlannerForm = typeof examplePlannerInputs;

export function plannerInputsMatchExample(form: Record<string, string>) {
  return (
    form.targetDiners === examplePlannerInputs.targetDiners &&
    form.originalBill === examplePlannerInputs.originalBill &&
    form.variableCost === examplePlannerInputs.variableCost &&
    form.discount === examplePlannerInputs.discount
  );
}

export function plannerSnapshot(form: Record<string, string>) {
  return {
    targetDiners: integerInRange(
      Number(form.targetDiners),
      "Target number of additional diners",
      1,
      1_000,
    ),
    originalBillCents: audToCents(
      Number(form.originalBill),
      "Expected original food bill per diner",
      100,
    ),
    variableCostCents: audToCents(
      Number(form.variableCost),
      "Estimated variable cost per diner",
      0,
    ),
    discountPercent: integerInRange(Number(form.discount), "Discount percentage", 1, 80),
  };
}
