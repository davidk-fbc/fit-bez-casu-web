/**
 * The dataLayer event that says the visitor's cookie decision is now known.
 *
 * WHY THIS EXISTS
 * ---------------
 * Consent Mode's `gtag('consent', 'update', ...)` is not an event: it is a
 * command, and GTM gives you no trigger for it. So a tag that may only run
 * with marketing consent has nothing to be triggered by except container
 * load - which always happens *before* this app knows the decision, because
 * the decision is read from localStorage in a client effect.
 *
 * Firing such a tag at container load and letting GTM's consent settings
 * hold it back does not work either. Google is explicit about it: "Even if
 * consent is later granted, the tags don't fire unless consent is granted
 * when they were first triggered."
 * (https://support.google.com/tagmanager/answer/12962079)
 *
 * Measured consequence before this event existed: the Meta Pixel tag fired
 * at container load with ad_storage still denied, so its template queued
 * `fbq('consent', 'revoke')` ahead of its own `init` and `PageView`. When
 * the library then loaded, it ran the queue in order and the PageView was
 * counted but never sent - zero requests to facebook.com/tr on any Fit bez
 * času host, in every consent scenario, including a consent already stored
 * from a previous visit.
 *
 * This event is the trigger those tags need: it says "the decision is known
 * now, and here it is". The name is deliberately the one the GTM container
 * already uses for the same purpose (a CMP-era trigger on
 * `cookie_consent_update`), so there is one convention, not two.
 *
 * WHAT IT IS NOT
 * --------------
 * Not a consent signal. Consent Mode v2 remains the single source of truth
 * for what a tag is allowed to do - components/analytics/consent-mode.tsx
 * pushes the `update` first, and this event only afterwards, so any tag
 * reacting to it already sees the new state. The two parameters below are
 * for *trigger conditions* ("fire only when consent_marketing is granted"),
 * never as a substitute for a tag's own consent settings.
 *
 * Not a page view either. It fires once per decision, so a tag using it has
 * to handle repeat page views in a single-page navigation itself (a History
 * Change trigger), rather than assuming one event per visit.
 */
export const CONSENT_UPDATE_EVENT = "cookie_consent_update";

/** The two categories the cookie banner actually offers, already decided. */
export type ConsentCategorySelection = {
  analytics: "granted" | "denied";
  marketing: "granted" | "denied";
};

// The last decision pushed in this document. A module-scope value, not a ref
// in the component, so that the guard survives a remount of the provider and
// React's development double-invocation of effects: the same decision must
// never be pushed twice in one page view, or a tag triggered by it would
// count the page view twice. A real change (granted -> denied -> granted) has
// a different signature every time and is pushed every time, because each one
// is a new decision the tags have to see.
let lastPushedSelection: string | null = null;

/**
 * Pushes the decision once. Call it only when the decision is actually known
 * (a fresh click, or a stored preference that has been read), and always
 * after the Consent Mode update for the same decision.
 */
export function pushConsentUpdate(selection: ConsentCategorySelection): void {
  const signature = `${selection.analytics}|${selection.marketing}`;

  if (lastPushedSelection === signature) {
    return;
  }

  lastPushedSelection = signature;

  window.dataLayer = window.dataLayer ?? [];
  window.dataLayer.push({
    event: CONSENT_UPDATE_EVENT,
    consent_analytics: selection.analytics,
    consent_marketing: selection.marketing,
  });
}
