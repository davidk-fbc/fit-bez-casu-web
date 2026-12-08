"use client";

import Script from "next/script";

/**
 * Zastaví Purchase, který si SimpleShop posílá sám - protože ho posílá ve
 * špatnou chvíli.
 *
 * CO SE DĚJE BEZ TOHOHLE
 * ----------------------
 * Náš objednávkový formulář je SimpleShopův iframe a s ním se na stránku
 * načítá i jejich SimpleShopService.js. Ten má na `window` vlastní
 * posluchače zpráv a na zprávu `SimpleShop-purchase` odpovídá tím, že
 * zavolá `fbq('track','Purchase')`, `gtag('event','purchase')` a pushne
 * ecommerce purchase do našeho dataLayeru.
 *
 * Potíž není v tom, že by to dělal - potíž je KDY: jejich vlastní
 * dokumentace říká, že konverzi odesílají "po vytvoření objednávky"
 * (https://podpora.redbit.cz/navod/nastaveni-trekovacich-a-konverznich-nastroju/),
 * tedy v okamžiku odeslání formuláře, kdy ještě nikdo nezaplatil. Nákup by
 * tak vykázala i objednávka, kterou kupující na platební bráně zruší nebo
 * nikdy neuhradí. A protože si k události dávají vlastní `event_id` (své
 * UUID objednávky), Meta by ji s naší serverovou konverzí ani
 * nespárovala - byly by to dva různé nákupy.
 *
 * Dnes se to projeví jen u platebních metod, u kterých se stránka
 * nepřesměruje na bránu (zpráva k nám u karty nedojde, protože okno odejde
 * na Comgate). To není zabezpečení, to je náhoda - a mohla by se změnit
 * zapnutím platby převodem.
 *
 * JAK SE TO ZASTAVÍ
 * -----------------
 * `beforeInteractive`, takže tenhle posluchač je na `window` zaregistrovaný
 * jako první - dřív než GTM i dřív než jejich skript. `message` se doručuje
 * přímo na `window` a posluchači se volají v pořadí registrace, takže
 * `stopImmediatePropagation()` zabrání tomu, aby se k téže zprávě dostala
 * jejich obsluha. Nic jiného se neblokuje: `SimpleShop-setHeight`
 * (dorovnávání výšky iframu) ani `SimpleShop-redirect` (odchod na bránu)
 * přes tohle projdou nedotčené.
 *
 * Údaje z té zprávy jdou dvěma cestami naráz a ani jedna z nich není o
 * kupující - je to jen číslo objednávky, částka a měna.
 *
 * Do `sessionStorage` pro návratovou stránku, která je použije jako
 * kontrolu, že doklad, který se chystá spojit s atribucí, je opravdu z
 * téhle objednávky.
 *
 * A v `detail` té vlastní události, aby je komponenta atribuce poslala
 * rovnou na server. `sessionStorage` totiž tuhle cestu nepřežije vždycky:
 * v prohlížeči uvnitř Instagramu nebo Facebooku se platba běžně otevře v
 * jiném kontextu a volba "Otevřít v prohlížeči" ho zahodí úplně. Co je na
 * serveru, se neztratí - a `detail` funguje i tam, kde je úložiště
 * zakázané.
 */

export const SIMPLESHOP_ORDER_STORAGE_KEY = "fbc-simpleshop-order";

/**
 * Vlastní událost, kterou si pojistka řekne o poslední aktualizaci
 * atribuce.
 *
 * Proč to nejde udělat posluchačem `message` přímo v komponentě atribuce:
 * pojistka volá `stopImmediatePropagation()`, což umlčí **všechny** další
 * posluchače téže zprávy na `window` - včetně našich. Pojistka proto zprávu
 * přepošle jako vlastní událost, a to ještě před tím, než původní zastaví.
 *
 * Je to poslední okamžik, kdy jsou cookies GA4 i Mety prokazatelně
 * založené (kupující mezitím vyplnila celý formulář) a kdy jsme ještě na
 * své stránce - hned potom okno odchází na platební bránu.
 */
export const SIMPLESHOP_ORDER_EVENT = "fbc:simpleshop-order";

const GUARD_SCRIPT = `
(function () {
  if (window.__fbcSimpleShopPurchaseGuard) return;
  window.__fbcSimpleShopPurchaseGuard = true;

  window.addEventListener('message', function (event) {
    if (event.origin !== 'https://form.simpleshop.cz') return;

    var data = event.data;
    if (!data || typeof data !== 'object' || data.action !== 'SimpleShop-purchase') return;

    var ecommerce = null;

    try {
      ecommerce = data.payload && data.payload.ecommerce ? data.payload.ecommerce : null;
      if (ecommerce) {
        window.sessionStorage.setItem(${JSON.stringify(SIMPLESHOP_ORDER_STORAGE_KEY)}, JSON.stringify({
          orderUuid: typeof ecommerce.transaction_id === 'string' ? ecommerce.transaction_id : null,
          value: Number(ecommerce.value),
          currency: typeof ecommerce.currency === 'string' ? ecommerce.currency : null,
          at: Date.now()
        }));
      }
    } catch (error) {
      /* privátní režim nebo zakázané úložiště: blokace musí platit i tak */
    }

    // Poslední šance doplnit atribuci, než okno odejde na platební bránu.
    // Posílá se jako vlastní událost, protože o řádek níž umlčíme všechny
    // ostatní posluchače té původní zprávy.
    try {
      window.dispatchEvent(new CustomEvent(${JSON.stringify(SIMPLESHOP_ORDER_EVENT)}, {
        detail: ecommerce ? {
          orderUuid: typeof ecommerce.transaction_id === 'string' ? ecommerce.transaction_id : null,
          value: Number(ecommerce.value),
          currency: typeof ecommerce.currency === 'string' ? ecommerce.currency : null
        } : null
      }));
    } catch (error) {
      /* starší prohlížeč: blokace musí platit i tak */
    }

    event.stopImmediatePropagation();
  }, true);
})();
`;

export function SimpleShopPurchaseGuard() {
  return (
    <Script
      id="simpleshop-purchase-guard"
      strategy="beforeInteractive"
      dangerouslySetInnerHTML={{ __html: GUARD_SCRIPT }}
    />
  );
}
