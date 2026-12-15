import { database, hash, id, seed, session } from "@/lib/server";
import { json, type ActionBody, type ActionContext, type ActionHandler } from "@/lib/api/context";
import { loadAppData } from "@/lib/api/read";
import { authActions } from "@/lib/api/auth";
import { adminActions } from "@/lib/api/admin";
import { restaurantActions } from "@/lib/api/restaurant";
import { dinerActions } from "@/lib/api/diner";

export const dynamic = "force-dynamic";

// Actions anyone may call, and actions that need a signed-in user. Each handler checks its own role.
const publicActions = new Map<string, ActionHandler>(Object.entries(authActions));
const signedInActions = new Map<string, ActionHandler>([
  ...Object.entries(adminActions),
  ...Object.entries(restaurantActions),
  ...Object.entries(dinerActions),
]);

export async function GET(req: Request) {
  try {
    await seed();
    const user = await session(req);
    return json(await loadAppData(user));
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

    const ctx: ActionContext = {
      req,
      body,
      d,
      user,
      requireRole(role) {
        if (!user || user.role !== role) throw new Error("You do not have permission for this action.");
      },
      async signIn(userId) {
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
      },
    };

    const action = typeof body.action === "string" ? body.action : "";
    const publicHandler = publicActions.get(action);
    if (publicHandler) return (await publicHandler(ctx)) ?? json({ ok: true });

    if (!user) return json({ error: "Please sign in to continue." }, 401);

    const handler = signedInActions.get(action);
    if (!handler) throw new Error("Unknown action.");

    return (await handler(ctx)) ?? json({ ok: true });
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
