"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";
import { pushBeginCheckout } from "@/lib/analytics/checkout";
import type { BeginCheckout } from "@/lib/analytics/checkout";

/**
 * SimpleShop's own order form, embedded into our page.
 *
 * WHY IT IS EMBEDDED AND NOT LINKED
 * ---------------------------------
 * The form has a page of its own at form.simpleshop.cz. Sending her there
 * means the address bar changes brand at the exact moment she is asked for
 * her e-mail and her money, which is where orders get abandoned. Embedded,
 * the document stays on web.fitbezcasu.cz for the whole form; only the
 * payment gateway after submitting is SimpleShop's own page, which is the
 * one hand-off that has to happen.
 *
 * HOW, AND WHY EXACTLY THIS WAY
 * -----------------------------
 * This is SimpleShop's documented embed, not a form of our own: an empty
 * `[data-SimpleShopForm]` container, their SimpleShopService.js, and one
 * `sss("createForm", <key>)` call. Read in their script before writing this
 * (https://form.simpleshop.cz/prj/js/SimpleShopService.js):
 *
 * - `sss(...)` dispatches on its first argument, so `createForm` really
 *   does take the form key as its second argument - one call, one key.
 * - `createForm` finds the container by key and inserts an `<iframe>` on
 *   `form.simpleshop.cz/iframe/<key>/buy/...` into it, then keeps its
 *   height in step with the form's contents over `postMessage`. We do not
 *   build that iframe ourselves, and it cannot be opted out of; what
 *   matters is that no navigation happens and the document stays ours.
 * - It reads the first `<a>` inside the container, hashes its href and
 *   anchor text, and sends that along as `sshash` - their check that the
 *   mandatory "created in SimpleShop" credit is still there. So the
 *   container's markup below is kept verbatim from their snippet rather
 *   than restyled, and the `utm_campaign` number in it is SimpleShop's
 *   own: the same one their form page serves, not an account of ours.
 * - If the container already holds an iframe, the call does nothing, so a
 *   second call cannot produce a second form.
 *
 * It takes no price, no product name and no field list from us. The form
 * is configured in SimpleShop's administration, and whatever it says there
 * - including TEST mode while the order is still being set up - is what she
 * sees here.
 */

declare global {
  interface Window {
    /**
     * SimpleShop's entry point. It exists only once their script has run,
     * which is why createForm is called from `onReady` and from an effect,
     * never during render.
     */
    sss?: (...args: unknown[]) => void;
  }
}

const SERVICE_SRC = "https://form.simpleshop.cz/prj/js/SimpleShopService.js";
const SERVICE_ORIGIN = "https://form.simpleshop.cz";

/**
 * The message their form sends its own container once it has rendered and
 * measured itself. Read in their script: the form's page posts
 * `{ action: "SimpleShop-setHeight", iframeID, height }` from inside the
 * iframe, and their parent-side listener resizes the iframe to match.
 *
 * It is the only evidence available here that the form is really in front
 * of her: the iframe is on their origin, so nothing in it can be read, and
 * an `<iframe>` element that exists - or even one whose `load` fired on an
 * error page - says nothing about whether she can order. A form that failed
 * to load never posts this, and then nothing is reported.
 */
const FORM_RENDERED_ACTION = "SimpleShop-setHeight";

/**
 * Jak dlouho se čeká, než se formulář prohlásí za nenačtený.
 *
 * Deset vteřin je dost na pomalou mobilní síť i na jejich skript, a pořád
 * méně, než kolik člověk vydrží koukat na prázdné místo. Kratší lhůta by
 * záchranný odkaz ukazovala lidem, kterým se formulář za chvíli načte.
 */
const RESCUE_AFTER_MS = 10_000;

/**
 * The inside of the container, kept word for word from SimpleShop's embed
 * code, for two reasons: their `createForm` hashes the link in it, and
 * until the form arrives this sentence is the only thing standing in its
 * place. They restyle it themselves (small and grey) once the form is in.
 *
 * Set through `dangerouslySetInnerHTML` so React does not manage the
 * container's children - the iframe SimpleShop puts there is not React's,
 * and reconciliation must never take it away.
 */
const CONTAINER_HTML = {
  __html:
    '<div>Prodejní formulář je vytvořen v systému <a href="https://www.simpleshop.cz/?utm_source=simpleshop&utm_medium=form&utm_campaign=102306" target="_blank">SimpleShop.cz</a>.</div>',
};

type SimpleShopFormProps = {
  formKey: string;
  /**
   * Adresa formuláře u SimpleShopu. Nabídne se jako záchrana, když se
   * vložený formulář nevykreslí - viz RESCUE_AFTER_MS níž.
   */
  fallbackUrl?: string;
  /**
   * Reported to GA4 as `begin_checkout` once the form has rendered. Plain
   * data, so the page passing it stays a server component. Leave it out and
   * the embed measures nothing.
   */
  beginCheckout?: BeginCheckout;
};

export function SimpleShopForm({ formKey, fallbackUrl, beginCheckout }: SimpleShopFormProps) {
  // One form per mount. Their createForm is already safe to call twice, but
  // relying on somebody else's implementation for that is not, and this
  // also covers the double effect run in Strict Mode.
  const created = useRef(false);

  const createForm = useCallback(() => {
    if (created.current) return;
    if (typeof window.sss !== "function") return;
    created.current = true;
    window.sss("createForm", formKey);
  }, [formKey]);

  // Arriving here by client-side navigation: the script is already in the
  // document, so `onReady` has nothing to wait for, but the container is
  // brand new and empty. This effect fills it. On a first, full load the
  // script is not there yet, this does nothing, and `onReady` below takes
  // over.
  useEffect(() => {
    createForm();
  }, [createForm]);

  /*
    "She got as far as the order form, and it worked."

    Reported from their render message rather than from this component
    mounting, because mounting only means we asked for a form. It is sent
    once per opening of the page: their script keeps re-posting heights as
    the form grows and shrinks under her, a re-render re-attaches this
    listener, and neither may turn into a second checkout in the report. A
    ref, not state, because nothing on screen depends on it.

    Coming back to the page later mounts this again and does report again,
    which is right: that is a second attempt at the order, not the same one
    counted twice.
  */
  const reported = useRef(false);

  /**
   * Záchranný odkaz, když se vložený formulář nevykreslí.
   *
   * KDY SE UKÁŽE
   * ------------
   * Teprve když po RESCUE_AFTER_MS nepřišla od SimpleShopu zpráva, že
   * formulář stojí. Ne dřív a ne nikdy jako druhé objednávkové tlačítko:
   * dokud formulář funguje, nemá kupující co vybírat a nabídnutá "druhá
   * cesta" by ji jen posílala pryč z naší domény.
   *
   * MĚŘÍ SE TOTÉŽ TICHO
   * -------------------
   * Řídí ho tentýž signál jako `begin_checkout` - zpráva o vykreslení.
   * Když dorazí, checkout se nahlásí a odkaz se neukáže; když nedorazí,
   * nenahlásí se nic a odkaz se ukáže. Dva stavy, jeden důkaz, takže si
   * nemůžou protiřečit.
   */
  const [rescue, setRescue] = useState(false);

  useEffect(() => {
    // Captured once, so the listener below keeps the payload it was created
    // with even if the prop is handed a new object on a re-render.
    const checkout = beginCheckout;
    if (!checkout) return;

    // An arrow const, not a declaration: a hoisted function would lose the
    // narrowing above and could be called before it.
    const handleMessage = (event: MessageEvent) => {
      if (reported.current) return;
      // Their origin only - any page may post into this window.
      if (event.origin !== SERVICE_ORIGIN) return;

      const data = event.data as { action?: unknown; iframeID?: unknown } | null;
      if (!data || typeof data !== "object") return;
      if (data.action !== FORM_RENDERED_ACTION) return;
      // Their iframe id is `<form key>.<timestamp>`, so this is the form for
      // this product and not another embed that happens to be on the page.
      if (typeof data.iframeID !== "string" || !data.iframeID.startsWith(`${formKey}.`)) return;

      reported.current = true;
      pushBeginCheckout(checkout);
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [beginCheckout, formKey]);

  useEffect(() => {
    if (!fallbackUrl) return;

    // `done` a ne stav: posluchač i časovač se musí dohodnout hned, ne až
    // po dalším vykreslení.
    let done = false;
    const timer = window.setTimeout(() => {
      if (!done) setRescue(true);
    }, RESCUE_AFTER_MS);

    const handleRendered = (event: MessageEvent) => {
      if (event.origin !== SERVICE_ORIGIN) return;
      const data = event.data as { action?: unknown; iframeID?: unknown } | null;
      if (!data || typeof data !== "object") return;
      if (data.action !== FORM_RENDERED_ACTION) return;
      if (typeof data.iframeID !== "string" || !data.iframeID.startsWith(`${formKey}.`)) return;
      done = true;
      window.clearTimeout(timer);
      // Formulář dorazil pozdě, ale dorazil: odkaz zmizí, ať kupující
      // nevybírá mezi dvěma cestami k témuž.
      setRescue(false);
    };

    window.addEventListener("message", handleRendered);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("message", handleRendered);
    };
  }, [fallbackUrl, formKey]);

  return (
    <>
      {/* What SimpleShop inserts the form into. */}
      <div data-SimpleShopForm={formKey} dangerouslySetInnerHTML={CONTAINER_HTML} />

      {/* Jen když se formulář opravdu nevykreslil. Není to objednávkové
          tlačítko - je to východisko z rozbité stránky, a tak i vypadá. */}
      {rescue && fallbackUrl ? (
        <div
          role="status"
          className="mt-6 rounded-2xl border border-[var(--color-border-light)] bg-white p-5 text-center text-sm leading-relaxed text-[var(--color-text-muted)]"
        >
          <p className="font-semibold text-[var(--color-text)]">Objednávkový formulář se nenačetl.</p>
          <p className="mt-2">
            Může za to pomalé připojení nebo blokování skriptů v prohlížeči. Zkus stránku načíst znovu, nebo
            objednávku dokonči přímo u našeho obchodního systému.
          </p>
          <a
            href={fallbackUrl}
            className="mt-4 inline-block font-semibold text-[var(--color-accent-purple)] underline underline-offset-4 transition hover:text-[var(--color-text)]"
          >
            Otevřít objednávkový formulář
          </a>
        </div>
      ) : null}

      {/* After the container, so there is something to insert into by the
          time createForm runs. */}
      <Script src={SERVICE_SRC} strategy="afterInteractive" onReady={createForm} />
    </>
  );
}
