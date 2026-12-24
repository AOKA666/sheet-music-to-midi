// The site's own API, called by its pages. worker.mjs hands every /api/ request
// here before the asset layer sees it.
//
// What is open: the free tool runs in the visitor's browser, the contact form
// stores its message in D1, and the measurement kit posts events. Selling is
// live per the pricing contract (backend/plans.mjs): checkout, return, portal
// and the signed webhook run the real Waffo flow, and sign-in is the site's own
// email+password method beside Google OAuth (dormant until the owner's keys).
import {
  clearSessionCookie,
  clearStateCookie,
  createSession,
  destroySession,
  emailSignIn,
  ensureAccount,
  getSession,
  googleAuthUrl,
  googleExchange,
  googleReady,
  safeReturnPath,
  sessionCookie,
  stateCookie,
} from "./auth.mjs";
import { handleCheckout, handlePlan, handlePortal, handleReturn, handleWebhook, payStatus, planForHolder } from "./pay.mjs";

const JSON_TYPE = "application/json; charset=utf-8";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_MESSAGE = 20_000;

const json = (body, status = 200, extra = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": JSON_TYPE, "cache-control": "no-store", ...extra },
  });

const redirect = (location, status = 303, extra = {}) =>
  new Response(null, { status, headers: { location, "cache-control": "no-store", ...extra } });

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
// A browser navigation (a link or a form post, an Accept for text/html, no
// fetch marker) gets a redirect so a person never lands on raw JSON; a fetch
// keeps the JSON answer.
const wantsHtml = (request) =>
  (request.headers.get("accept") ?? "").includes("text/html") &&
  request.headers.get("x-requested-with") !== "fetch";

const randomState = () =>
  [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");

// The readable hint cookie tells the header's account area that a session may
// be stored, so a signed-out visit never logs a 401 against /api/auth/me.
const hintCookie = () => "shipsite_session_hint=1; Path=/; Max-Age=2592000; SameSite=Lax";
const clearHintCookie = () => "shipsite_session_hint=; Path=/; Max-Age=0; SameSite=Lax";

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

  // Payments (backend/pay.mjs, the contract's routes). The pricing page and QA
  // read /api/pay/plan with the session's own plan; checkout, return, portal
  // and the signed webhook run the real Waffo flow.
  if (path === "/api/pay/plan" && get) return handlePlan(env, request, url);
  if (path === "/api/pay/status" && get) return json(payStatus(env));
  if (path === "/api/pay/checkout" && get) return handleCheckout(env, request, url);
  if (path === "/api/pay/return" && get) return handleReturn(env, request, url);
  if (path === "/api/pay/portal" && get) return handlePortal(env, request);
  if (path === "/api/pay/webhook") {
    if (method !== "POST") return redirect("/", 302);
    return handleWebhook(env, request);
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
  // Sign-in: the site's own email+password method (live today, so the buy
  // controls stay live) beside Google OAuth, which turns itself on when the
  // owner's client id/secret reach the Worker.
  if (path === "/api/auth/config" && get) {
    const google = googleReady(env);
    return json({
      sign_in_ready: true,
      enabled: true,
      provider: google ? "google" : "password",
      methods: google ? ["google", "password"] : ["password"],
      google_ready: google,
    });
  }
  if (path === "/api/auth/me" && get) {
    const session = await getSession(env, request);
    if (!session) return json({ signedIn: false, user: null }, 401);
    const plan = await planForHolder(env, session, `u:${session.sub}`);
    return json({
      signedIn: true,
      user: { email: session.email, name: session.name ?? null, picture: session.picture ?? null },
      plan: plan.plan,
      subscription: Boolean(plan.paid && plan.plan !== "boost-pack"),
    });
  }
  if (path === "/api/auth/password" && method === "POST") {
    const body = await readJson(request);
    const result = await emailSignIn(env, { mode: body?.mode, email: body?.email, password: body?.password });
    if (!result.ok) return json({ ok: false, error: result.error ?? "invalid_credentials" }, 400);
    const created = await createSession(env, result.sub, result.email);
    return json({ ok: true }, 200, { "set-cookie": [sessionCookie(created.token), hintCookie()].join(", ") });
  }
  if (path === "/api/auth/logout" && method === "POST") {
    await destroySession(env, request);
    const clear = `${clearSessionCookie()}, ${clearHintCookie()}`;
    if (wantsHtml(request)) {
      return new Response(null, { status: 303, headers: { location: "/", "set-cookie": clear, "cache-control": "no-store" } });
    }
    return json({ ok: true }, 200, { "set-cookie": clear });
  }
  if (path === "/api/auth/google/start" && get) {
    const returnTo = safeReturnPath(url.searchParams.get("returnTo"));
    if (!googleReady(env)) return redirect(returnTo, 302);
    const state = randomState();
    return redirect(googleAuthUrl(env, url.origin, state), 302, { "set-cookie": stateCookie(state) });
  }
  if (path === "/api/auth/google/callback" && get) {
    const cookieState = (request.headers.get("cookie") ?? "").match(/(?:^|;\s*)shipsite_oauth_state=([A-Za-z0-9_-]+)/)?.[1] ?? "";
    const urlState = url.searchParams.get("state") ?? "";
    const returnTo = safeReturnPath(urlState);
    const code = url.searchParams.get("code") ?? "";
    const settled = code && cookieState && cookieState === urlState ? await googleExchange(env, url.origin, code) : null;
    if (!settled) return redirect(returnTo, 302, { "set-cookie": clearStateCookie() });
    await ensureAccount(env, { sub: settled.sub, email: settled.email, provider: "google" });
    const created = await createSession(env, settled.sub, settled.email);
    return redirect(returnTo, 302, {
      "set-cookie": [clearStateCookie(), sessionCookie(created.token), hintCookie()].join(", "),
    });
  }

  return json({ error: "not_found" }, 404);
}
