/**
 * The one event that says she reached an order form and it worked.
 *
 * WHY THIS NAME
 * -------------
 * `begin_checkout` is GA4's own name for exactly this moment, so the GA4 tag
 * in GTM maps the payload below with no translation, and the funnel
 * (page_view -> begin_checkout -> purchase) is the one GA4 already knows how
 * to draw. Meta's standard event for the same moment is `InitiateCheckout`;
 * that is a tag built on this same push inside the GTM container, not a
 * second event from here - see the note on consent below for why app code
 * never calls fbq itself.
 *
 * WHAT IS NOT HERE
 * ----------------
 * No `purchase`. Nothing on our order page knows whether she paid: she is
 * still filling the form in, and the payment happens on SimpleShop's
 * gateway afterwards. SimpleShop's own script does push a `purchase`
 * payload (and calls fbq Purchase) when their form reports a completed
 * order - that is theirs, it happens only after a real purchase, and it is
 * the single source of that event. Adding one here would double-count every
 * sale and count every form view as one.
 *
 * CONSENT
 * -------
 * This pushes into dataLayer unconditionally, exactly like `cta_click` in
 * lib/analytics/cta.ts. The push itself sends nothing anywhere: whether a
 * tag acts on the event is decided inside the GTM container, by the Consent
 * Mode v2 state that components/analytics/consent-mode.tsx maintains
 * (analytics -> analytics_storage for GA4, marketing -> ad_storage and its
 * three siblings for the Meta Pixel). Gating the push here, or calling
 * fbq() directly from app code, would move that decision out of GTM and
 * quietly break it - and `window.fbq` is a function on this site even when
 * marketing consent was refused, because the GTM template defines the queue
 * stub before its own consent check, so "fbq exists" is not a signal that
 * anything may be sent.
 */
export const BEGIN_CHECKOUT_EVENT = "begin_checkout";

/** One line of the order, in GA4's item shape. */
export type CheckoutItem = {
  item_id: string;
  item_name: string;
  item_category?: string;
  price: number;
  quantity: number;
};

/** GA4's ecommerce payload for one checkout, as the GA4 tag expects it. */
export type BeginCheckout = {
  currency: string;
  value: number;
  items: readonly CheckoutItem[];
};

/**
 * Pushes the event once. Callers decide *when* - and must only call this
 * when the form really is in front of her, never on mount, because an order
 * form that failed to load is not a checkout that began.
 */
export function pushBeginCheckout(checkout: BeginCheckout): void {
  window.dataLayer = window.dataLayer ?? [];
  // GA4's documented way of not letting the previous ecommerce object leak
  // into this event. There is nothing before it on this page today, but the
  // cost is one line and the failure it prevents is silent.
  window.dataLayer.push({ ecommerce: null });
  window.dataLayer.push({
    event: BEGIN_CHECKOUT_EVENT,
    ecommerce: {
      currency: checkout.currency,
      value: checkout.value,
      items: checkout.items.map((item) => ({ ...item })),
    },
  });
}
