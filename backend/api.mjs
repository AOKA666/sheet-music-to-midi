// The site's own API, called by its pages. worker.mjs hands every /api/ request
// here before the asset layer sees it.
//
// What is open at launch: the free tool runs in the visitor's browser, the
// contact form stores its message in D1, and the measurement kit posts events.
// The site launches free first (owner-accounts.md): sign-in is not offered and
// lib/site-config.json keeps publicSalesAllowed false, so the pay routes answer
// without opening a checkout and no page shows a buy control.
import { planPayload } from "./plans.mjs";

const JSON_TYPE = "application/json; charset=utf-8";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_MESSAGE = 20_000;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": JSON_TYPE, "cache-control": "no-store" } });

const redirect = (location, status = 303) =>
  new Response(null, { status, headers: { location, "cache-control": "no-store" } });

const noBody = () => new Response(null, { status: 204, headers: { "cache-control": "no-store" } });

const PAYMENT_EVENTS = new Set(["purchase", "refund", "checkout_started", "checkout_completed"]);
const EVENT_NAME = /^[a-z][a-z0-9_]{1,39}$/;
const MAX_EVENT_PROPS = 4_000;

const newEventId = () => {
  const hex = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `evt_${hex}`;
};

async function readJson(request) {
  // navigator.sendBeacon with a Blob of type application/json, and a plain
  // fetch, both land here; text/plain is the type a Blob loses in some older
  // browsers, so it is read too.
  const type = request.headers.get("content-type") ?? "";
  if (!type.includes("application/json") && !type.includes("text/plain")) return null;
  try {
    return await request.json();
  } catch {
    return null;
  }
}

async function storeContact(env, row) {
  if (!env.DB) return false;
  try {
    await env.DB.prepare(
      "INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)",
    )
      .bind(row.id, row.path, JSON.stringify(row.payload), row.createdAt)
      .run();
    return true;
  } catch (error) {
    console.warn(`contact-store-failed: ${error?.message ?? error}`);
    return false;
  }
}

// The contract's table: shipsite_events, read by Shipsite and QA (owner-accounts.md).
// A transient D1 write failure must not silently drop a reported event (QA's
// re-check of ver_ef182454 lost task_complete/export rows this way), so one
// short retry happens before the failure is logged and answered x-stored: 0.
async function storeEvent(env, event, attempt = 0) {
  if (!env.DB) return false;
  try {
    await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(newEventId(), event.name, event.path ?? "", JSON.stringify(event.props ?? {}), new Date().toISOString(), event.sid ?? "")
      .run();
    // The contract keeps the table bounded: events older than 90 days are
    // dropped as the table is written to, not on every single write.
    if (Math.random() < 0.025) {
      try {
        const cutoff = new Date(Date.now() - 90 * 86_400_000).toISOString();
        await env.DB.prepare("DELETE FROM shipsite_events WHERE occurred_at < ?").bind(cutoff).run();
      } catch (error) {
        console.warn(`event-prune-failed: ${error?.message ?? error}`);
      }
    }
    return true;
  } catch (error) {
    if (attempt < 1) {
      await new Promise((resolve) => setTimeout(resolve, 150));
      return storeEvent(env, event, attempt + 1);
    }
    console.warn(`event-store-failed: ${error?.message ?? error}`);
    return false;
  }
}

// The real result count the pages show beside the offer: completed readings the
// tool itself reported in the window, counted on this site's own server. Never
// a made-up number: an unavailable table answers 503 and the page renders
// nothing rather than a figure.
async function handleStats(env, url) {
  const days = Math.min(90, Math.max(1, Number.parseInt(url.searchParams.get("days") ?? "7", 10) || 7));
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  if (!env.DB) return json({ results: 0, days, since, available: false }, 503);
  try {
    const row = await env.DB.prepare(
      "SELECT count(*) AS n FROM shipsite_events WHERE name = 'task_complete' AND occurred_at >= ?",
    )
      .bind(since)
      .first();
    return json({ results: Number(row?.n ?? 0), days, since, available: true });
  } catch (error) {
    console.warn(`stats-failed: ${error?.message ?? error}`);
    return json({ results: 0, days, since, available: false }, 503);
  }
}

async function handleContact(request, env) {
  if (request.method !== "POST") return json({ stored: false, error: "method_not_allowed" }, 405);
  const body = await readJson(request);
  if (!body) return json({ stored: false, error: "bad_request" }, 400);
  const email = String(body.email ?? "").trim();
  const message = String(body.message ?? "").trim();
  if (!EMAIL.test(email)) return json({ stored: false, error: "email-shape" }, 400);
  if (message.length < 10) return json({ stored: false, error: "message-empty" }, 400);
  if (message.length > MAX_MESSAGE) return json({ stored: false, error: "message-too-long" }, 413);
  // The contract's row shape: id "msg_" + 16 lowercase hex, the page it came
  // from, a JSON payload of the form's own fields, and an ISO time.
  const hex = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const stored = await storeContact(env, {
    id: `msg_${hex}`,
    createdAt: new Date().toISOString(),
    path: String(body.page ?? "").slice(0, 200),
    payload: {
      name: String(body.name ?? "").slice(0, 120),
      email: email.slice(0, 320),
      message,
    },
  });
  if (!stored) return json({ stored: false, error: "storage_unavailable" }, 503);
  return json({ stored: true }, 200);
}

async function handleEvents(request, env) {
  if (request.method === "GET" || request.method === "HEAD") return noBody();
  if (request.method !== "POST") return json({ stored: false, error: "method_not_allowed" }, 405);
  const body = await readJson(request);
  const name = typeof body?.name === "string" ? body.name : "";
  if (!EVENT_NAME.test(name)) return json({ stored: false, error: "bad_event_name" }, 400);
  // A payment is only ever written by the Worker itself (a signed webhook): a
  // browser can send anything, and a payment the page reported is no payment.
  if (PAYMENT_EVENTS.has(name)) return json({ stored: false, error: "server_only_event" }, 400);
  const props = body.props && typeof body.props === "object" && !Array.isArray(body.props) ? body.props : {};
  const propsJson = JSON.stringify(props);
  if (propsJson.length > MAX_EVENT_PROPS) return json({ stored: false, error: "props_too_large" }, 400);
  const stored = await storeEvent(env, {
    name,
    path: String(body.path ?? "").slice(0, 300),
    props,
    sid: String(body.sid ?? "").slice(0, 64),
  });
  return new Response(null, { status: 204, headers: { "cache-control": "no-store", "x-stored": stored ? "1" : "0" } });
}

export async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (!path.startsWith("/api/")) return null;
  const method = request.method;
  const get = method === "GET" || method === "HEAD";

  // The contact form (components/native/ContactForm.tsx).
  if (path === "/api/contact" || path === "/api/_site/contact") return handleContact(request, env);
  if (path === "/api/_site/events") return handleEvents(request, env);
  if (path === "/api/stats/results" && get) return handleStats(env, url);

  if (path === "/api/pay/plan" && get) return json(planPayload(env));
  if (path === "/api/pay/status" && get) {
    return json({
      keysBound: Boolean(env.PAYMENT_MERCHANT_ID && env.PAYMENT_PRIVATE_KEY),
      mode: "test",
      project: env.SHIPSITE_PROJECT_ID ?? "",
      products: [],
      sales: "paused",
    });
  }
  // Sales are paused: a visitor who reaches these addresses lands on a page
  // that says so rather than on raw JSON.
  if (path === "/api/pay/checkout" || path === "/api/pay/return" || path === "/api/pay/portal") {
    return redirect("/pricing/?sales=paused");
  }
  if (path === "/api/pay/webhook") {
    // Nothing is for sale, so nothing is granted. Answering 200 keeps the
    // provider from retrying a delivery it can never fulfil.
    return json({ ok: true, ignored: true, reason: "public_sales_paused" });
  }
  // The cloud reading lane belongs to the paid plans, which are paused, and its
  // OCR key is not on the Worker; the free reading runs in the browser and never
  // calls these. The answers follow the backend contract: a lane with no key
  // answers cloud_ocr_not_connected, and a caller with no session is told to
  // sign in.
  if (path === "/api/cloud/recognize") {
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    if (!env.REPLICATE_API_TOKEN) {
      return json(
        {
          error: "cloud_ocr_not_connected",
          message:
            "The cloud reading lane is not connected on this site yet. The free reading runs entirely in your browser and needs no account.",
        },
        503,
      );
    }
    return json({ error: "sign_in_required" }, 401);
  }
  if (path.startsWith("/api/cloud/result/")) {
    // A job is only readable by the account that started it; no account can be
    // signed in while sign-in is not configured, so every read is anonymous.
    return json({ error: "sign_in_required" }, 401);
  }
  // Sign-in is deferred on the free-first launch; the header shows no account
  // area, and these answer honestly if a page or a person asks for it.
  if (path === "/api/auth/config" && get) {
    return json({
      sign_in_ready: false,
      enabled: false,
      provider: "google",
      methods: ["google"],
      reason: "google_auth_not_configured",
    });
  }
  if (path === "/api/auth/me" && get) return json({ user: null });
  if (path === "/api/auth/google/start") {
    // A person who opens this address gets the page, not raw JSON; a script
    // calling it gets the reason as JSON.
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      if ((request.headers.get("accept") ?? "").includes("text/html")) return redirect("/#score-tool", 302);
      return json({ error: "google_auth_not_configured" }, 409);
    }
    if ((request.headers.get("accept") ?? "").includes("text/html")) return redirect("/#score-tool", 302);
    return json({ error: "sign_in_unavailable" }, 409);
  }

  return json({ error: "not_found" }, 404);
}
