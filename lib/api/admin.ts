// Actions only a platform administrator can take.
import { field } from "@/lib/server";
import type { ActionHandler } from "./context";

const reviewRestaurant: ActionHandler = async ({ body, d, requireRole }) => {
  requireRole("admin");
  const nextStatus = field(body.status);
  if (!["approved", "rejected", "pending"].includes(nextStatus)) throw new Error("Invalid status.");
  await d.prepare("UPDATE restaurants SET status=? WHERE id=?").bind(nextStatus, field(body.id)).run();
};

export const adminActions: Record<string, ActionHandler> = {
  reviewRestaurant,
};
