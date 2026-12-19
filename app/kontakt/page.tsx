import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Container } from "@/components/Container";
import { JsonLd } from "@/components/JsonLd";
import { MailIcon, PhoneIcon } from "@/components/icons";
import { CONTACT_PATH } from "@/lib/navigation";
import { DEFAULT_OG_IMAGE, SITE_NAME } from "@/lib/seo";
import { absoluteUrl, getBreadcrumbListSchema, getPageSchema } from "@/lib/structured-data";

// Kontakt a podpora, 19. 12. 2026. Modelled on the page the Fit Talíř app
// already has, but for the whole of Fit bez času rather than one product.
//
// WHAT THIS PAGE DELIBERATELY DOES NOT HAVE
// -----------------------------------------
// The page it is modelled on carries a contact form. This one does not, and
// that is a decision rather than an omission: a form needs a route that
// receives it and a mailbox or automation that it reaches, and wiring one up
// touches the e-mail automations that are explicitly out of scope. A form
// that posts nowhere would be worse than no form at all - she would type her
// question, press send and never hear back, and nothing would record that it
// happened. Until the receiving end is agreed, the address below is the
// contact route, and it is a real one.
//
// Every detail here is taken from what Fit bez času already publishes - the
// address, the phone number and the sentence about business days all come
// from the app's own contact page. Nothing is invented, and no response time
// is promised beyond what is already said there.

const SUPPORT_EMAIL = "podpora@fitbezcasu.cz";
// Shown exactly as the app's contact page shows it; the tel: form strips the
// spaces because that is what a phone dialler needs.
const SUPPORT_PHONE_DISPLAY = "+420 601 282 785";
const SUPPORT_PHONE_HREF = "tel:+420601282785";

const PAGE_TITLE = "Kontakt a podpora | Fit bez času";
const PAGE_DESCRIPTION =
  "Napiš nám, pokud řešíš dotaz k aplikaci Fit Talíř, jídelníčku, 21denní výzvě, kuchařce nebo své objednávce.";
const PAGE_URL = absoluteUrl(CONTACT_PATH);

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  alternates: {
    canonical: PAGE_URL,
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
    url: PAGE_URL,
    siteName: SITE_NAME,
    locale: "cs_CZ",
    type: "website",
    images: [DEFAULT_OG_IMAGE],
  },
};

const CONTACT_PAGE_SCHEMA = getPageSchema({
  type: "ContactPage",
  path: CONTACT_PATH,
  name: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  breadcrumbPath: CONTACT_PATH,
});

const CONTACT_BREADCRUMB = getBreadcrumbListSchema(CONTACT_PATH, [
  { name: "Domů", path: "/" },
  { name: "Kontakt a podpora", path: CONTACT_PATH },
]);

// What she might be writing about, named so she can see her own case on the
// list instead of guessing whether this is the right address. One address
// handles all of it, so these are orientation, not six different routes.
const TOPICS = [
  {
    title: "Aplikace Fit Talíř",
    description: "Přihlášení, předplatné, generování jídelníčku nebo cokoli, co v aplikaci nefunguje, jak má.",
  },
  {
    title: "Jídelníček pro zdravé hubnutí",
    description: "Dotazy k objednávce jídelníčku, k jeho obsahu nebo k tomu, jak s ním začít.",
  },
  {
    title: "21denní výzva",
    description: "Přihlášení do výzvy, přístup k materiálům a otázky k jejímu průběhu.",
  },
  {
    title: "Kuchařky",
    description: "Objednávka kuchařky, platba a doručení PDF do e-mailu.",
  },
  {
    title: "Osobní podpora a program",
    description: "Rozbor jídelníčku, průběžná podpora a tříměsíční program, který teprve připravujeme.",
  },
  {
    title: "Materiály zdarma",
    description: "Když ti nedorazil materiál, o který sis napsala, nebo ti nepřišel potvrzovací e-mail.",
  },
] as const;

export default function ContactPage() {
  return (
    <>
      <JsonLd data={CONTACT_PAGE_SCHEMA} />
      <JsonLd data={CONTACT_BREADCRUMB} />
      <Header />
      <main className="min-w-0 flex-1 overflow-x-clip">
        <section className="relative overflow-hidden bg-[var(--color-dark)] py-20 sm:py-24 lg:py-28">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-28 -top-36 h-[34rem] w-[34rem] rounded-full bg-[var(--color-accent-purple)] opacity-25 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-48 left-0 h-[28rem] w-[28rem] rounded-full bg-[var(--color-accent-blue)] opacity-20 blur-3xl"
          />
          <div className="noise-layer" />
          <Container className="relative max-w-4xl text-center">
            <p className="mb-5 text-sm font-bold tracking-[0.22em] text-[#68b7ff]">KONTAKT A PODPORA</p>
            <h1 className="text-balance text-4xl font-bold leading-[1.08] tracking-[-0.035em] text-white sm:text-5xl lg:text-6xl">
              Napiš nám, co potřebuješ vyřešit
            </h1>
            <div className="mx-auto mt-7 flex max-w-2xl flex-col gap-3 text-base leading-relaxed text-[var(--color-text-on-dark-muted)] sm:text-lg">
              <p>
                Máš dotaz k aplikaci, objednávce, platbě nebo přístupu? Ozvi se nám a společně to dáme do pořádku.
              </p>
              <p className="font-semibold text-white">Na všechny produkty Fit bez času stačí jedna adresa.</p>
            </div>
          </Container>
        </section>

        <section className="bg-[var(--color-surface)] py-[var(--space-section)]">
          <Container className="max-w-4xl">
            <div className="grid min-w-0 gap-6 sm:grid-cols-2">
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="group flex min-w-0 flex-col gap-3 rounded-2xl border border-[var(--color-border)] bg-white p-7 transition hover:border-[var(--color-accent-purple)] hover:shadow-[0_18px_40px_-24px_rgba(139,60,249,0.55)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent-purple)]"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--color-accent-purple)]/10 p-2.5 text-[var(--color-accent-purple)]">
                  <MailIcon className="h-full w-full" />
                </span>
                <span className="text-sm font-bold uppercase tracking-[0.14em] text-[var(--color-text-muted)]">
                  E-mail
                </span>
                <span className="break-words text-lg font-bold text-[var(--color-text)] group-hover:text-[var(--color-accent-purple)]">
                  {SUPPORT_EMAIL}
                </span>
              </a>

              <a
                href={SUPPORT_PHONE_HREF}
                className="group flex min-w-0 flex-col gap-3 rounded-2xl border border-[var(--color-border)] bg-white p-7 transition hover:border-[var(--color-accent-blue)] hover:shadow-[0_18px_40px_-24px_rgba(31,110,249,0.5)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent-blue)]"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--color-accent-blue)]/10 p-2.5 text-[var(--color-accent-blue)]">
                  <PhoneIcon className="h-full w-full" />
                </span>
                <span className="text-sm font-bold uppercase tracking-[0.14em] text-[var(--color-text-muted)]">
                  Telefon
                </span>
                <span className="break-words text-lg font-bold text-[var(--color-text)] group-hover:text-[var(--color-accent-blue)]">
                  {SUPPORT_PHONE_DISPLAY}
                </span>
              </a>
            </div>

            <p className="mt-6 text-center text-sm leading-relaxed text-[var(--color-text-muted)]">
              Podporu vyřizujeme zpravidla v pracovní dny.
            </p>
          </Container>
        </section>

        <section className="bg-[linear-gradient(180deg,#f7f7fb_0%,#f8f5ff_100%)] py-[var(--space-section)]">
          <Container className="max-w-4xl">
            <h2 className="text-balance text-center text-3xl font-bold leading-[1.12] tracking-[-0.03em] text-[var(--color-text)] sm:text-4xl">
              S čím se na nás můžeš obrátit
            </h2>
            <p className="mx-auto mt-5 max-w-2xl text-center text-base leading-relaxed text-[var(--color-text-muted)] sm:text-lg">
              Ať řešíš kterýkoli z našich produktů, napiš na stejnou adresu. Pomůže nám, když v e-mailu rovnou
              uvedeš, čeho se dotaz týká.
            </p>

            <ul className="mt-10 grid min-w-0 gap-5 sm:grid-cols-2">
              {TOPICS.map((topic) => (
                <li
                  key={topic.title}
                  className="min-w-0 rounded-2xl border border-[var(--color-border)] bg-white p-6"
                >
                  <h3 className="text-lg font-bold leading-snug text-[var(--color-text)]">{topic.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-muted)]">{topic.description}</p>
                </li>
              ))}
            </ul>

            <p className="mt-10 text-center text-sm leading-relaxed text-[var(--color-text-muted)]">
              Podmínky nákupu a zpracování údajů najdeš v{" "}
              <a
                href="https://fittalir.fitbezcasu.cz/obchodni-podminky"
                className="font-semibold text-[var(--color-accent-purple)] underline-offset-2 hover:underline"
              >
                obchodních podmínkách
              </a>{" "}
              a v{" "}
              <a
                href="https://fittalir.fitbezcasu.cz/ochrana-osobnich-udaju"
                className="font-semibold text-[var(--color-accent-purple)] underline-offset-2 hover:underline"
              >
                ochraně osobních údajů
              </a>
              .
            </p>
          </Container>
        </section>
      </main>
      <Footer />
    </>
  );
}
