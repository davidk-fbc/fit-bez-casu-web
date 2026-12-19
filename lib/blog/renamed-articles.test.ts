// Run with: npm test
//
// Přejmenování článku se dělá na dvou místech, která se nenasazují společně:
// slug je v databázi, přesměrování v kódu. Tyhle testy hlídají, že kód tu
// změnu přežije v obou pořadích - viz lib/blog/renamed-articles.ts.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { RENAMED_ARTICLE_SLUGS, renamedArticleSlug } from "./renamed-articles";

function readSource(relativePath: string): string {
  return readFileSync(fileURLToPath(new URL(`../../${relativePath}`, import.meta.url)), "utf8");
}
const ROUTE = readSource("app/blog/[identifier]/page.tsx");

test("PREJMENOVANI 1: článek o komunitě vede na článek o podpoře", () => {
  assert.equal(
    renamedArticleSlug("komunita-fit-bez-casu-jak-funguje"),
    "podpora-pri-zmene-zivotniho-stylu"
  );
  assert.equal(renamedArticleSlug("jak-zacit-cvicit-kdyz-nemas-cas"), null);
});

test("PREJMENOVANI 2: žádný záznam neukazuje sám na sebe ani na další záznam", () => {
  for (const [from, to] of Object.entries(RENAMED_ARTICLE_SLUGS)) {
    assert.notEqual(from, to, `${from} by se přesměrovával sám na sebe`);
    assert.ok(
      !(to in RENAMED_ARTICLE_SLUGS),
      `${from} -> ${to} -> ... je řetěz přesměrování, ne jeden skok`
    );
  }
});

test("PREJMENOVANI 3: přesměrování platí teprve, když se článek nenajde", () => {
  // Tohle je celá podstata: dokud databáze drží starý slug, článek se najde
  // a na mapu se vůbec nedojde. Kdyby se volala dřív, nasazení před změnou
  // databáze by poslalo čtenářku funkčního článku na neexistující adresu.
  const passes = ROUTE.split("const article = await getArticleBySlug(identifier);").slice(1);
  assert.equal(passes.length, 2, "metadata i samotná stránka musí článek dohledávat");
  for (const pass of passes) {
    const guard = pass.indexOf("if (!article)");
    const lookup = pass.indexOf("renamedArticleSlug(identifier)");
    const fallback = pass.indexOf("notFound()");
    assert.ok(guard !== -1 && lookup !== -1 && fallback !== -1, "chybí některý z kroků");
    assert.ok(guard < lookup, "mapa se smí číst až po neúspěšném dohledání");
    assert.ok(lookup < fallback, "přesměrování musí předcházet 404");
  }
  assert.match(ROUTE, /permanentRedirect\(`\/blog\/\$\{renamed\}`\)/);
});

test("PREJMENOVANI 4: 308, ne 307 - adresa se změnila natrvalo", () => {
  assert.ok(ROUTE.includes("permanentRedirect"), "permanentRedirect = 308");
  assert.ok(!/\bredirect\(`\/blog\//.test(ROUTE), "dočasné redirect() by zahodilo SEO hodnotu");
});

test("PREJMENOVANI 5: dočasná náhrada komunitních CTA je pryč", () => {
  // Bloky v databázi byly přepsané v prosinci 2026, takže náhrada za běhu
  // už nemá co nahrazovat a nesmí tu zůstat ležet jako mrtvý kód.
  assert.ok(
    !existsSync(fileURLToPath(new URL("./retired-community-cta.ts", import.meta.url))),
    "lib/blog/retired-community-cta.ts má být smazaný"
  );
  const renderer = readSource("components/blog/ArticleContent.tsx");
  assert.ok(!renderer.includes("retired-community-cta"), "a nikdo ho nesmí importovat");
  assert.ok(!renderer.includes("sellsRetiredCommunity"));
  assert.ok(!renderer.includes("komunita-fit-bez-casu"), "ani mapovat starou komunitní URL");
});
