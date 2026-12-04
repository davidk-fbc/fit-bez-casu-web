#!/usr/bin/env bash
#
# Vloží tajné klíče měření nákupů do produkčního prostředí ve Vercelu -
# bez toho, aby kterákoli hodnota prošla chatem, historií shellu nebo
# souborem v repozitáři.
#
# JAK TO FUNGUJE
# --------------
# Skript se na hodnoty zeptá interaktivně. Tajemství se čtou skrytě (na
# obrazovce se nic nevypíše), do Vercelu jdou rourou na stdin příkazu
# `vercel env add`, takže se neobjeví ani v `history`, ani v seznamu
# procesů. Nic se nikam neukládá; jediná hodnota, kterou skript na konci
# vypíše, je celá adresa webhooku - tu je potřeba vložit do SimpleShopu a
# nikam jinam.
#
# POUŽITÍ
#   bash scripts/nastav-mereni-nakupu.sh
#
# Spouštěj to u sebe, ne na serveru. Potřebuješ přihlášené Vercel CLI
# (`npx vercel login`) a projekt propojený s tímhle repozitářem
# (`npx vercel link`).

set -euo pipefail

PRODUKT_KLIC="vanocni-kucharka"
WEB="https://web.fitbezcasu.cz"
PROSTREDI="production"

vercel_cli() {
  if command -v vercel >/dev/null 2>&1; then
    vercel "$@"
  else
    npx --yes vercel "$@"
  fi
}

# Vercel neumí hodnotu přepsat; proto nejdřív smazat, pak přidat. Mazání
# se nepovedlo = proměnná tam nebyla, což je v pořádku.
nastav_promennou() {
  local jmeno="$1" hodnota="$2"

  if [ -z "$hodnota" ]; then
    printf '  %-45s přeskočeno (prázdné)\n' "$jmeno"
    return 0
  fi

  vercel_cli env rm "$jmeno" "$PROSTREDI" --yes >/dev/null 2>&1 || true
  if printf '%s' "$hodnota" | vercel_cli env add "$jmeno" "$PROSTREDI" >/dev/null 2>&1; then
    printf '  %-45s nastaveno\n' "$jmeno"
  else
    printf '  %-45s CHYBA, nastav ručně\n' "$jmeno"
    return 1
  fi
}

zeptej_se_skryte() {
  local jmeno="$1" popis="$2" hodnota=""
  printf '%s\n' "$popis" >&2
  printf '  %s (nevypíše se): ' "$jmeno" >&2
  read -rs hodnota
  printf '\n' >&2
  printf '%s' "$hodnota"
}

zeptej_se() {
  local jmeno="$1" popis="$2" hodnota=""
  printf '%s\n' "$popis" >&2
  printf '  %s: ' "$jmeno" >&2
  read -r hodnota
  printf '%s' "$hodnota"
}

echo
echo "=== Měření zaplacených objednávek: tajné klíče do Vercelu ($PROSTREDI) ==="
echo
echo "Nic z toho, co napíšeš, se nevypíše na obrazovku ani neuloží do souboru."
echo

# ---------------------------------------------------------------------
# 1. Token webhooku. Vyrábí ho tenhle skript, ne člověk: webhook
#    SimpleShopu nemá podpis, takže tohle je jediná kontrola, která jde
#    udělat ještě před dotazem do jejich API.
TOKEN="$(openssl rand -hex 32)"

#    Totéž pro denní doprocesování konverzí: cron Vercelu se jím
#    prokazuje, takže routu nemůže spouštět kdokoli.
CRON_TOKEN="$(openssl rand -hex 32)"

# ---------------------------------------------------------------------
# 2. Co musí přijít od tebe.
API_LOGIN="$(zeptej_se "SIMPLESHOP_API_LOGIN" "E-mail účtu SimpleShopu (slouží jako uživatelské jméno API).")"
API_KEY="$(zeptej_se_skryte "SIMPLESHOP_API_KEY" "API klíč ze SimpleShopu: Nastavení -> Propojení s dalšími systémy -> API a webhook.")"
PRODUKT_ID="$(zeptej_se "SIMPLESHOP_PRODUCT_VANOCNI_KUCHARKA_ID" "Interní ID produktu ve SimpleShopu (číslo, NE klíč formuláře LrpNl).")"
SERVICE_ROLE="$(zeptej_se_skryte "PURCHASE_SUPABASE_SERVICE_ROLE_KEY" "Supabase -> Project Settings -> API Keys -> service_role (projekt usuhuricohbyqpnwtmkq).")"
GA4_SECRET="$(zeptej_se_skryte "GA4_MEASUREMENT_PROTOCOL_API_SECRET" "GA4 -> Správce -> Datové streamy -> web stream -> Protokol měření -> Vytvořit.")"
META_TOKEN="$(zeptej_se_skryte "META_CAPI_ACCESS_TOKEN" "Events Manager -> dataset 709837008538034 -> Nastavení -> Conversions API -> Nastavení přímé integrace -> Nastavit bez Dataset Quality API -> Vygenerovat přístupový token.")"

# ---------------------------------------------------------------------
# 3. Nejdřív ověřit, pak zapisovat. Špatné ID produktu by znamenalo, že se
#    nezměří vůbec nic - a poznalo by se to až u ostré objednávky.
#
#    Přihlašovací údaje jdou curlu na stdin (`-K -`), ne v argumentech,
#    takže je nikdo neuvidí ani ve výpisu procesů. Z odpovědi se vypisuje
#    jen počet řádků a jestli v ní produkt je; export "Kdo koupil" totiž
#    obsahuje e-maily zákaznic a ty na obrazovku nepatří.
echo
echo "Ověřuji API klíč a ID produktu ve SimpleShopu..."

ODPOVED="$(mktemp)"
trap 'rm -f "$ODPOVED"' EXIT

STAV="$(
  printf 'user = "%s:%s"\nsilent\n' "$API_LOGIN" "$API_KEY" |
  curl -K - -o "$ODPOVED" -w '%{http_code}' \
    "https://api.simpleshop.cz/2.0/export/who-bought/product/${PRODUKT_ID}/?strict=0" || echo "000"
)"

case "$STAV" in
  200)
    RADKU="$(grep -c '' "$ODPOVED" || true)"
    if grep -qi 'kucha' "$ODPOVED"; then
      echo "  OK: klíč funguje a produkt $PRODUKT_ID je Vánoční kuchařka ($RADKU řádků exportu)."
    elif [ "$RADKU" -le 1 ]; then
      echo "  POZOR: klíč funguje, ale produkt $PRODUKT_ID nemá ani jednu objednávku."
      echo "  To může být správné (nikdo ještě nekoupil), ale taky to může být jiný produkt."
    else
      echo "  POZOR: produkt $PRODUKT_ID existuje, ale v exportu není nic, co by se jmenovalo jako kuchařka."
      echo "  Zkontroluj, jestli to není ID jiného produktu."
    fi
    ;;
  401|403)
    echo "  CHYBA: SimpleShop odmítl přihlášení (HTTP $STAV). Zkontroluj e-mail účtu a API klíč."
    ;;
  404)
    echo "  CHYBA: produkt s ID $PRODUKT_ID ve SimpleShopu neexistuje (HTTP 404)."
    ;;
  *)
    echo "  Nepodařilo se ověřit (HTTP $STAV). Síť, nebo jiný tvar odpovědi."
    ;;
esac

if [ "$STAV" != "200" ]; then
  printf '\nPokračovat i tak a zapsat hodnoty do Vercelu? [a/N] '
  read -r POKRACOVAT
  case "$POKRACOVAT" in
    a|A|y|Y) : ;;
    *) echo "Nic jsem nezapsal. Oprav údaje a pusť skript znovu."; exit 1 ;;
  esac
fi

echo
echo "Zapisuji do Vercelu..."
nastav_promennou "SIMPLESHOP_WEBHOOK_TOKEN" "$TOKEN"
nastav_promennou "SIMPLESHOP_API_LOGIN" "$API_LOGIN"
nastav_promennou "SIMPLESHOP_API_KEY" "$API_KEY"
nastav_promennou "SIMPLESHOP_PRODUCT_VANOCNI_KUCHARKA_ID" "$PRODUKT_ID"
nastav_promennou "PURCHASE_SUPABASE_SERVICE_ROLE_KEY" "$SERVICE_ROLE"
nastav_promennou "GA4_MEASUREMENT_PROTOCOL_API_SECRET" "$GA4_SECRET"
nastav_promennou "META_CAPI_ACCESS_TOKEN" "$META_TOKEN"
nastav_promennou "CRON_SECRET" "$CRON_TOKEN"

# Dokud produkt běží v testovacím režimu, chceme vidět, že test prošel -
# ale do ostrých statistik se stejně nic nedostane: GA4 jde jen na
# validační /debug/mp/collect a Metě se testovací doklad neposílá vůbec.
nastav_promennou "PURCHASE_ALLOW_TEST_DISPATCH" "1"

echo
echo "=== Vlož do SimpleShopu (produkt Vánoční kuchařka -> záložka Ostatní) ==="
echo
echo "Webhook po uhrazení:"
echo "$WEB/api/webhooks/simpleshop/$PRODUKT_KLIC?token=$TOKEN&id={id}&id_product={id_product}"
echo
echo "URL po objednání:"
echo "$WEB/dekujeme/$PRODUKT_KLIC?doklad={id}"
echo
echo "URL po uhrazení: nech PRÁZDNÉ. Vlastní stránka v téhle kolonce"
echo "nahrazuje systémovou stránku se soubory ke stažení, takže by rozbila"
echo "doručení kuchařky."
echo
echo "Token výš je jediné tajemství, které se tu vypsalo. Nikam ho neposílej"
echo "- patří jen do té jedné adresy webhooku. Kdyby uniklo, pusť tenhle"
echo "skript znovu: vygeneruje nový a starý přestane platit (pak už jen"
echo "přepiš adresu webhooku v SimpleShopu)."
echo
echo "Nakonec nasaď produkci znovu, aby se proměnné promítly:"
echo "  npx vercel --prod"
echo
