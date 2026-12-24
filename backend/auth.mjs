// Sign-in for this site, on the site's own Worker and its own D1 database.
//
// Two methods, served side by side:
//   - email + password (the site's own sign-in; works today, so the buy
//     controls stay live while Google waits on the owner's client)
//   - Google OAuth, fully wired, which turns itself on the moment
//     GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are on the Worker.
//
// Sessions live in shipsite_sessions behind the shipsite_session cookie:
// id, token_hash (SHA-256 hex of the token), user_sub, user_email, expires_at.
// QA's buyer test inserts rows of exactly that shape, so /api/auth/me and the
// buy routes read them the same way they read a session this file created.
const SESSION_COOKIE = "shipsite_session";
const SESSION_DAYS = 30;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
const randomHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));

export function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  return crypto.subtle.digest("SHA-256", data).then((digest) => hex(new Uint8Array(digest)));
}

const nowIso = () => new Date().toISOString();

function cookieHeader(name, value, maxAge) {
  const parts = [`${name}=${value}`, "Path=/", "HttpOnly", "SameSite=Lax", `Max-Age=${maxAge}`];
  return parts.join("; ");
}

export function sessionCookie(token) {
  return cookieHeader(SESSION_COOKIE, token, SESSION_DAYS * 86_400);
}

export function clearSessionCookie() {
  return cookieHeader(SESSION_COOKIE, "", 0);
}

export function stateCookie(state) {
  return cookieHeader("shipsite_oauth_state", state, 600);
}

export function clearStateCookie() {
  return cookieHeader("shipsite_oauth_state", "", 0);
}

async function getSessionRow(env, request) {
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([A-Za-z0-9_-]+)`));
  if (!match || !env.DB) return null;
  const tokenHash = await sha256Hex(match[1]);
  try {
    return await env.DB.prepare(
      "SELECT id, user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash = ?",
    )
      .bind(tokenHash)
      .first();
  } catch {
    return null;
  }
}

// The one session reader every guarded route uses.
export async function getSession(env, request) {
  const row = await getSessionRow(env, request);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) return null;
  return { sessionId: row.id, sub: row.user_sub, email: row.user_email ?? "" };
}

export async function createSession(env, sub, email) {
  const token = randomHex(32);
  const id = `ses_${randomHex(8)}`;
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString();
  if (env.DB) {
    await env.DB.prepare(
      "INSERT INTO shipsite_sessions (id, token_hash, user_sub, user_email, expires_at) VALUES (?, ?, ?, ?, ?)",
    )
      .bind(id, await sha256Hex(token), sub, email, expires)
      .run();
  }
  return { token, expires };
}

export async function destroySession(env, request) {
  const row = await getSessionRow(env, request);
  if (row && env.DB) {
    await env.DB.prepare("DELETE FROM shipsite_sessions WHERE id = ?").bind(row.id).run();
  }
}

export async function ensureAccount(env, { sub, email, provider, passwordHash = null }) {
  if (!env.DB) return;
  await env.DB.prepare(
    `INSERT INTO accounts (sub, email, password_hash, provider, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(sub) DO UPDATE SET email = excluded.email, updated_at = excluded.updated_at`,
  )
    .bind(sub, email, passwordHash, provider, nowIso(), nowIso())
    .run();
}

// --- Password hashing: PBKDF2-SHA-256, one iteration count stored with the hash.
async function pbkdf2(password, saltHex, iterations) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const salt = Uint8Array.from(saltHex.match(/../g).map((b) => Number.parseInt(b, 16)));
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations, hash: "SHA-256" }, key, 256);
  return hex(new Uint8Array(bits));
}

export async function hashPassword(password) {
  const salt = randomHex(16);
  const iterations = 100_000;
  const digest = await pbkdf2(password, salt, iterations);
  return `pbkdf2:${iterations}:${salt}:${digest}`;
}

export async function verifyPassword(password, stored) {
  const [scheme, iterations, salt, digest] = String(stored).split(":");
  if (scheme !== "pbkdf2" || !iterations || !salt || !digest) return false;
  const candidate = await pbkdf2(password, salt, Number(iterations));
  // Constant-time comparison, no early exit on the first differing byte.
  if (candidate.length !== digest.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i++) diff |= candidate.charCodeAt(i) ^ digest.charCodeAt(i);
  return diff === 0;
}

export async function findAccountByEmail(env, email) {
  if (!env.DB) return null;
  return env.DB.prepare("SELECT sub, email, password_hash FROM accounts WHERE email = ?").bind(email).first();
}

// Email sign-in. mode "signup" creates the account (its password set), mode
// "signin" verifies it. Returns {ok, sub, email} or {error}.
export async function emailSignIn(env, { mode, email, password }) {
  const normalized = String(email ?? "").trim().toLowerCase();
  if (!EMAIL.test(normalized)) return { error: "email_shape" };
  const passwordText = String(password ?? "");
  if (passwordText.length < 8) return { error: "password_short" };
  const existing = await findAccountByEmail(env, normalized);
  if (mode === "signup") {
    if (existing) return { error: "email_taken" };
    const sub = `acc_${randomHex(12)}`;
    const hash = await hashPassword(passwordText);
    await ensureAccount(env, { sub, email: normalized, provider: "password", passwordHash: hash });
    return { ok: true, sub, email: normalized };
  }
  if (!existing || !existing.password_hash) return { error: "invalid_credentials" };
  const good = await verifyPassword(passwordText, existing.password_hash);
  if (!good) return { error: "invalid_credentials" };
  return { ok: true, sub: existing.sub, email: existing.email };
}

// --- Google OAuth: dormant until the owner's client id/secret are on the Worker,
// then live without any further code change.
export function googleReady(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

export function safeReturnPath(value) {
  const text = String(value ?? "");
  if (text.startsWith("/") && !text.startsWith("//") && !text.includes("\\")) return text;
  return "/";
}

export function googleAuthUrl(env, origin, state) {
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: `${origin}/api/auth/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

export async function googleExchange(env, origin, code) {
  const body = new URLSearchParams({
    code,
    client_id: env.GOOGLE_CLIENT_ID,
    client_secret: env.GOOGLE_CLIENT_SECRET,
    redirect_uri: `${origin}/api/auth/google/callback`,
    grant_type: "authorization_code",
  });
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!response.ok) return null;
  const tokens = await response.json();
  if (!tokens.id_token) return null;
  const [, payload] = tokens.id_token.split(".");
  try {
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    const claims = JSON.parse(json);
    if (!claims.sub || !claims.email || claims.email_verified === false) return null;
    return { sub: claims.sub, email: String(claims.email).toLowerCase() };
  } catch {
    return null;
  }
}
