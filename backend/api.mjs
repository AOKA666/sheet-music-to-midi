// The site's own API, called by its pages. worker.mjs hands every /api/ request
// here before the asset layer sees it.
//
// What is open at launch: the free tool runs in the visitor's browser, the
// contact form stores its message in D1, and the measurement kit posts events.
// Sales are paused in the pricing contract (public_sales: false), so the pay
// routes answer without opening a checkout and no page shows a buy control.
import { planPayload } from "./plans.mjs";

const JSON_TYPE = "application/json; charset=utf-8";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_MESSAGE = 20_000;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": JSON_TYPE, "cache-control": "no-store" } });

const redirect = (location, status = 303) =>
  new Response(null, { status, headers: { location, "cache-control": "no-store" } });

const noBody = () => new Response(null, { status: 204, headers: { "cache-control": "no-store" } });

async function readJson(request) {
  const type = request.headers.get("content-type") ?? "";
  if (!type.includes("application/json")) return null;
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

async function storeEvent(env, event) {
  if (!env.DB) return;
  try {
    await env.DB.prepare("INSERT INTO site_events (created_at, name, path, props, sid) VALUES (?, ?, ?, ?, ?)")
      .bind(new Date().toISOString(), event.name, event.path ?? "", JSON.stringify(event.props ?? {}), event.sid ?? "")
      .run();
  } catch (error) {
    console.warn(`event-store-failed: ${error?.message ?? error}`);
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
  if (request.method !== "POST") return noBody();
  const body = await readJson(request);
  const name = typeof body?.name === "string" ? body.name : "";
  if (/^[a-z][a-z0-9_]{1,39}$/.test(name)) {
    await storeEvent(env, {
      name,
      path: String(body.path ?? ""),
      props: body.props && typeof body.props === "object" ? body.props : {},
      sid: String(body.sid ?? "").slice(0, 64),
    });
  }
  return noBody();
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
  // The cloud reading lane belongs to the paid plans, which are paused; the
  // free reading runs in the browser and never calls these.
  if (path === "/api/cloud/recognize") {
    return json(
      {
        error: "sales_paused",
        message: "The cloud reading lane is part of the paid plans and sales are paused. The free reading runs in your browser.",
      },
      503,
    );
  }
  if (path.startsWith("/api/cloud/result/")) return json({ error: "not_found" }, 404);
  // Sign-in is deferred until the site has its own domain; the header shows no
  // account area, and these answer honestly if an old page asks.
  if (path === "/api/auth/config" && get) return json({ enabled: false, provider: "google", reason: "free_first_launch" });
  if (path === "/api/auth/me" && get) return json({ user: null });

  return json({ error: "not_found" }, 404);
}
