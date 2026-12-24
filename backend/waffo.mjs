// The payment provider's official SDK, wrapped once for this Worker.
// P34: the SDK's own mechanisms (webhook signature verification with its
// bundled per-environment keys, session issuance) do the verifying; this file
// only chooses the right credentials for the environment the Worker runs in.
//
// Keys come from the Worker's secrets, never from code:
//   preview  (SHIPSITE_ENVIRONMENT=preview)   → PAYMENT_TEST_MERCHANT_ID / PAYMENT_TEST_PRIVATE_KEY
//   production (SHIPSITE_ENVIRONMENT=production) → PAYMENT_MERCHANT_ID / PAYMENT_PRIVATE_KEY
// so production always charges with the live keys and live price ids.
import { WaffoPancake, WaffoPancakeError, verifyWebhook } from "@waffo/pancake-ts";

export { WaffoPancakeError, verifyWebhook };

// tier id -> provider product id. Waffo products live per environment and
// publish() promotes a product's test version with the live keys, so one id
// serves test and live checkouts; the key the Worker charges with decides the
// environment. The ids are public data.
import catalog from "./waffo-catalog.json";

export const STORE_ID = (env) => env?.WAFFO_STORE_ID ?? (typeof process !== "undefined" ? process.env?.WAFFO_STORE_ID : "") ?? "";

export function paymentMode(env) {
  return env.SHIPSITE_ENVIRONMENT === "production" ? "prod" : "test";
}

export function paymentKeysBound(env) {
  if (paymentMode(env) === "prod") {
    return Boolean(env.PAYMENT_MERCHANT_ID && env.PAYMENT_PRIVATE_KEY);
  }
  return Boolean(env.PAYMENT_TEST_MERCHANT_ID && env.PAYMENT_TEST_PRIVATE_KEY);
}

export function makeClient(env) {
  const [merchantId, privateKey] =
    paymentMode(env) === "prod"
      ? [env.PAYMENT_MERCHANT_ID, env.PAYMENT_PRIVATE_KEY]
      : [env.PAYMENT_TEST_MERCHANT_ID, env.PAYMENT_TEST_PRIVATE_KEY];
  if (!merchantId || !privateKey) return null;
  return new WaffoPancake({ merchantId, privateKey, environment: paymentMode(env) });
}

export function productForTier(env, tierId) {
  const found = catalog.tiers?.[tierId];
  return found ? { id: found.id, period: found.period ?? "none" } : null;
}

export function catalogForMode(env) {
  const out = {};
  for (const [tier, product] of Object.entries(catalog.tiers ?? {})) out[tier] = product.id;
  return out;
}

// Server-side verification for a checkout this Worker created: the provider
// order itself is read back with this project's own credentials before
// anything is granted, so a success URL alone proves nothing. The SDK has no
// session retrieval, so this reads the settled order — by this site's own
// merchant reference (the return path) or by the provider order id a signed
// webhook names — through client.graphql.query({ query, variables }).
const ORDER_FIELDS = (subscription) => subscription
  ? "id status currency orderMerchantExternalId metadata testMode billingPeriod currentPeriodStart currentPeriodEnd priceSnapshot { total currency }"
  : "id status currency orderMerchantExternalId metadata testMode createdAt total { amount currency }";

export async function retrieveOrder(client, { reference, orderId, storeId, subscription = false }) {
  const fields = ORDER_FIELDS(subscription);
  let query;
  let variables;
  if (orderId) {
    query = `query($id: String) { ${subscription ? "subscriptionOrder" : "onetimeOrder"}(id: $id) { ${fields} } }`;
    variables = { id: orderId };
  } else {
    query = `query($s: String, $ref: StringFilter) {
       ${subscription ? "subscriptionOrders" : "onetimeOrders"}(
         storeId: $s, filter: { orderMerchantExternalId: $ref }, limit: 5, orderBy: [created_at_desc]
       ) { ${fields} }
     }`;
    variables = { s: storeId ?? "", ref: { eq: reference } };
  }
  const result = await client.graphql.query({ query, variables });
  const data = result?.data ?? {};
  const order = orderId
    ? (data.onetimeOrder ?? data.subscriptionOrder ?? null)
    : ((data.onetimeOrders ?? data.subscriptionOrders ?? [])[0] ?? null);
  if (!order) throw new WaffoPancakeError("provider order not retrievable", 404, { layer: "sdk" });
  return order;
}

// Webhook events name an order id but not its kind; try onetime, then
// subscription, so the one lookup settles which this order is.
export async function retrieveAnyOrder(client, opts) {
  try {
    return { order: await retrieveOrder(client, { ...opts, subscription: false }), subscription: false };
  } catch {
    return { order: await retrieveOrder(client, { ...opts, subscription: true }), subscription: true };
  }
}

// The facts a grant is matched on, normalised across the two order kinds.
export function orderFacts(order, subscription = false) {
  return {
    id: order?.id ?? null,
    reference: String(order?.orderMerchantExternalId ?? ""),
    amount: subscription ? Number(order?.priceSnapshot?.total ?? NaN) : Number(order?.total?.amount ?? NaN),
    currency: order?.currency ?? null,
    status: String(order?.status ?? ""),
    testMode: Boolean(order?.testMode),
    metadata: String(order?.metadata ?? ""),
  };
}
