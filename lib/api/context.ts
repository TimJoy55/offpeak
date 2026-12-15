/* eslint-disable @typescript-eslint/no-explicit-any */
import { database } from "@/lib/server";

export type ActionBody = { action?: string; [key: string]: unknown };

export type ActionContext = {
  req: Request;
  body: ActionBody;
  d: ReturnType<typeof database>;
  user: any;
  requireRole: (role: string) => void;
  signIn: (userId: string) => Promise<Response>;
};

/** A handler returns a Response to send, or nothing to send the default `{ ok: true }`. */
export type ActionHandler = (ctx: ActionContext) => Promise<Response | void>;

export const json = (data: unknown, status = 200, headers = {}) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
