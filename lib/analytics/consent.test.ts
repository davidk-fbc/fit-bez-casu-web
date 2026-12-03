// Run with: npx tsx --test lib/analytics/consent.test.ts
//
// This event is the only thing that lets a GTM tag run *after* the visitor's
// cookie decision is known. Everything that can go wrong with it is silent:
// pushed before the Consent Mode update and a tag sees the old state; pushed
// twice and a page view is counted twice; renamed and every trigger built on
// it stops firing; gated here and the decision moves out of GTM. These tests
// check those - the behaviour by running the push, the wiring by reading the
// source.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { CONSENT_UPDATE_EVENT, pushConsentUpdate } from "./consent";

function readSource(relativePath: string): string {
  return readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), "utf8");
}

/** Source without comments, for the assertions that scan for what must not appear. */
function code(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

const BRIDGE = readSource("../../components/analytics/consent-mode.tsx");
const MODULE = readSource("./consent.ts");

type PushedEntry = { event?: string; consent_analytics?: string; consent_marketing?: string };

function fakeWindow(): { dataLayer?: PushedEntry[] } {
  const fake: { dataLayer?: PushedEntry[] } = {};
  (globalThis as unknown as { window: unknown }).window = fake;
  return fake;
}

test("CONSENT 1: the event keeps the name the GTM container already knows", () => {
  // A CMP-era trigger on this exact name already exists in the container.
  // Renaming it here silently unhooks every tag built on it.
  assert.equal(CONSENT_UPDATE_EVENT, "cookie_consent_update");

  // One place defines it: the bridge imports the constant instead of
  // repeating the string.
  assert.match(BRIDGE, /import \{ pushConsentUpdate \} from "@\/lib\/analytics\/consent"/);
  assert.ok(
    !code(BRIDGE).includes('"cookie_consent_update"'),
    "the event name lives in lib/analytics/consent.ts, not in the component",
  );
});

test("CONSENT 2: one decision, one dataLayer entry carrying both categories", () => {
  const fake = fakeWindow();

  pushConsentUpdate({ analytics: "granted", marketing: "granted" });

  assert.deepEqual(fake.dataLayer, [
    { event: "cookie_consent_update", consent_analytics: "granted", consent_marketing: "granted" },
  ]);
});

test("CONSENT 3: the same decision never pushes twice, a real change always does", () => {
  const fake = fakeWindow();

  // Same decision as the test above, and the module is the same instance:
  // a repeat (remount, React's double-invoked effect, a re-save of unchanged
  // settings) must stay silent.
  pushConsentUpdate({ analytics: "granted", marketing: "granted" });
  const afterRepeat = fake.dataLayer;
  assert.ok(afterRepeat === undefined, "an unchanged decision pushes nothing");

  // Marketing revoked: a new decision the tags have to see.
  pushConsentUpdate({ analytics: "granted", marketing: "denied" });
  // Granted again: and again.
  pushConsentUpdate({ analytics: "granted", marketing: "granted" });
  // Everything refused.
  pushConsentUpdate({ analytics: "denied", marketing: "denied" });

  assert.deepEqual(
    (fake.dataLayer ?? []).map((entry) => `${entry.consent_analytics}/${entry.consent_marketing}`),
    ["granted/denied", "granted/granted", "denied/denied"],
  );
});

test("CONSENT 4: pushed after the Consent Mode update, and only once the decision is known", () => {
  const body = BRIDGE.slice(BRIDGE.indexOf("useEffect"));

  // Order matters: a tag triggered by the event reads the state the update
  // has just set.
  const update = body.indexOf('gtag("consent", "update", params)');
  const push = body.indexOf("pushConsentUpdate(");
  assert.ok(update > 0 && push > update, "the event is pushed after the consent update, never before");

  // Nothing is pushed while the decision is still unknown.
  assert.ok(
    body.indexOf('status !== "decided"') < update,
    "the effect returns early until a decision (fresh or stored) is known",
  );

  // Both the fresh decision and the stored one run through this same effect,
  // so its dependencies have to carry every part of the decision.
  assert.match(body, /\}, \[status, analytics, marketing\]\)/);
});

test("CONSENT 5: the event reports the decision, it does not make it", () => {
  // No tag loading, no pixel, no consent decision of its own in app code:
  // Consent Mode v2 plus the GTM container stay the single source of truth.
  for (const forbidden of ["fbq", "connect.facebook", "gtag(", "googletagmanager"]) {
    assert.ok(!code(MODULE).includes(forbidden), `the consent event module must not touch ${forbidden}`);
  }

  // It pushes unconditionally when called - the "may this tag run" question
  // belongs to GTM's consent settings.
  assert.ok(!code(MODULE).includes("if (selection.marketing"), "the push is not gated on the decision itself");
});

test("CONSENT 6: marketing still maps to all four Google ad signals", () => {
  const body = BRIDGE.slice(BRIDGE.indexOf("const params"));

  assert.match(body, /analytics_storage: analyticsState/);
  for (const key of ["ad_storage", "ad_user_data", "ad_personalization", "personalization_storage"]) {
    assert.match(body, new RegExp(`${key}: marketingState`), `${key} must follow the marketing category`);
  }
  assert.match(body, /functionality_storage: "granted"/);
  assert.match(body, /security_storage: "granted"/);
});
