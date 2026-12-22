#!/usr/bin/env node
/**
 * Sets up Wonder Plus in a Stripe TEST account: the product, its monthly and yearly prices, and the customer portal
 * (cancel, update the card). Step 1 of docs/deployment.md "Billing function (Stripe)" (D-082).
 *
 *   STRIPE_SECRET_KEY=sk_test_... node scripts/stripe-test-setup.mjs            says what it would make, makes nothing
 *   STRIPE_SECRET_KEY=sk_test_... node scripts/stripe-test-setup.mjs --apply    makes it
 *   --monthly=499 --yearly=3999   amounts in the smallest unit (cents); the defaults are the placeholder prices
 *   --lower-monthly=199 --lower-yearly=1499   the same for the lower regional tier (D-083, the countries of
 *                                 LOWER_TIER_COUNTRIES in the billing function)
 *   --currency=usd
 *
 * Owner-run, owner-approved: it writes to the Stripe account whose key it is given. It refuses a live key (`sk_live_`
 * or a restricted live key), reads the key from the environment only, and never prints or stores it. Safe to run
 * again: a price is found by its lookup key (`wonder_plus_monthly`, `wonder_plus_yearly`) and not made twice. A price
 * cannot be edited in Stripe once made, so a changed amount is made as a new price and the lookup key moves to it.
 * It prints the two price ids to set as `STRIPE_PRICE_PLUS_MONTHLY` and `STRIPE_PRICE_PLUS_YEARLY`. The webhook
 * endpoint is not made here: it needs the address of the deployed function.
 */
import { pathToFileURL } from "node:url";

const API = "https://api.stripe.com/v1";
export const PRODUCT_KEY = "wonder_plus";
export const PRICES = [
  {
    lookup: "wonder_plus_monthly",
    interval: "month",
    amount: 499,
    setting: "STRIPE_PRICE_PLUS_MONTHLY",
  },
  {
    lookup: "wonder_plus_yearly",
    interval: "year",
    amount: 3999,
    setting: "STRIPE_PRICE_PLUS_YEARLY",
  },
  {
    lookup: "wonder_plus_monthly_lower",
    interval: "month",
    amount: 199,
    setting: "STRIPE_PRICE_PLUS_MONTHLY_LOWER",
  },
  {
    lookup: "wonder_plus_yearly_lower",
    interval: "year",
    amount: 1499,
    setting: "STRIPE_PRICE_PLUS_YEARLY_LOWER",
  },
];

/** A key may be used only if it is a test key. Anything else, including an empty one, is refused. */
export function testKeyOnly(key) {
  return typeof key === "string" && /^(sk|rk)_test_[A-Za-z0-9]+$/.test(key);
}

const form = (fields) => new URLSearchParams(fields).toString();

async function call(fetchFn, key, method, path, fields) {
  const response = await fetchFn(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      ...(fields
        ? { "Content-Type": "application/x-www-form-urlencoded" }
        : {}),
    },
    body: fields ? form(fields) : undefined,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(
      `Stripe refused ${method} ${path}: ${body?.error?.message ?? response.status}`,
    );
  return body;
}

/**
 * Makes (or, without `apply`, only describes) what Wonder Plus needs. `say` receives each line of the report; the key
 * is never given to it.
 */
export async function run({
  key,
  fetch: fetchFn = fetch,
  apply = false,
  monthly,
  yearly,
  lowerMonthly,
  lowerYearly,
  currency = "usd",
  say = console.log,
}) {
  if (!testKeyOnly(key))
    throw new Error(
      "A Stripe TEST key is needed in STRIPE_SECRET_KEY (it starts with sk_test_). A live key is refused.",
    );
  const amounts = {
    wonder_plus_monthly: monthly,
    wonder_plus_yearly: yearly,
    wonder_plus_monthly_lower: lowerMonthly,
    wonder_plus_yearly_lower: lowerYearly,
  };
  // every amount is checked before anything is made, so that a typo leaves no product behind
  const cents = {};
  for (const plan of PRICES) {
    const given = amounts[plan.lookup] ?? plan.amount;
    const amount = Number(given);
    if (given === "" || !Number.isInteger(amount) || amount <= 0)
      throw new Error(
        `The amount of ${plan.lookup} must be a whole number of cents.`,
      );
    cents[plan.lookup] = amount;
  }
  const ids = {};

  // the product, found by what it was marked with
  const found = await call(
    fetchFn,
    key,
    "GET",
    `/products/search?query=${encodeURIComponent(`metadata['wonder_key']:'${PRODUCT_KEY}' AND active:'true'`)}`,
  );
  let product = found.data?.[0];
  if (product) say(`product: found ${product.id}`);
  else if (apply) {
    product = await call(fetchFn, key, "POST", "/products", {
      name: "Wonder Plus",
      description: "The premium stories, songs and games of Wonder.",
      "metadata[wonder_key]": PRODUCT_KEY,
    });
    say(`product: made ${product.id}`);
  } else say('product: would make "Wonder Plus"');

  for (const plan of PRICES) {
    const amount = cents[plan.lookup];
    const existing = await call(
      fetchFn,
      key,
      "GET",
      `/prices?lookup_keys[]=${plan.lookup}&active=true`,
    );
    const current = existing.data?.[0];
    if (
      current &&
      current.unit_amount === amount &&
      current.currency === currency
    ) {
      ids[plan.lookup] = current.id;
      say(`${plan.lookup}: found ${current.id} (${amount} ${currency})`);
      continue;
    }
    if (!apply || !product) {
      say(
        `${plan.lookup}: would make a price of ${amount} ${currency} each ${plan.interval}${current ? ` and move the key from ${current.id}` : ""}`,
      );
      continue;
    }
    const made = await call(fetchFn, key, "POST", "/prices", {
      product: product.id,
      unit_amount: String(amount),
      currency,
      "recurring[interval]": plan.interval,
      lookup_key: plan.lookup,
      transfer_lookup_key: "true",
    });
    ids[plan.lookup] = made.id;
    say(`${plan.lookup}: made ${made.id} (${amount} ${currency})`);
  }

  // the portal where a grown-up cancels and changes the card
  if (apply) {
    const portal = await call(
      fetchFn,
      key,
      "POST",
      "/billing_portal/configurations",
      {
        "business_profile[headline]": "Wonder Plus",
        "features[subscription_cancel][enabled]": "true",
        "features[subscription_cancel][mode]": "at_period_end",
        "features[payment_method_update][enabled]": "true",
        "features[invoice_history][enabled]": "true",
        "metadata[wonder_key]": PRODUCT_KEY,
      },
    );
    say(`portal: made configuration ${portal.id}`);
  } else
    say(
      "portal: would make a configuration (cancel at period end, update card, invoices)",
    );

  if (Object.keys(ids).length) {
    say("");
    say(
      "Set these as the billing function’s settings (they are identifiers, not secrets):",
    );
    for (const plan of PRICES)
      if (ids[plan.lookup]) say(`  ${plan.setting}=${ids[plan.lookup]}`);
  }
  if (!apply) say("\nNothing was made. Run again with --apply to make it.");
  return ids;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const arg = (name) =>
    process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
  run({
    key: process.env.STRIPE_SECRET_KEY,
    apply: process.argv.includes("--apply"),
    monthly: arg("monthly"),
    yearly: arg("yearly"),
    lowerMonthly: arg("lower-monthly"),
    lowerYearly: arg("lower-yearly"),
    currency: arg("currency") ?? "usd",
  }).catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
