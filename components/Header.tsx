import Link from "next/link";
import { Button } from "./Button";
import { Logo } from "./Logo";
import { MobileNavigation } from "./MobileNavigation";
import { HEADER_CTA, NAV_LINKS } from "@/lib/navigation";
import { ctaAttrs } from "@/lib/analytics/cta";

export function Header() {
  return (
    <header className="relative z-40 border-b border-white/[0.08] bg-[var(--color-dark)]">
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-60"
        style={{ background: "var(--gradient-brand)" }}
      />
      {/*
        Not <Container>: the header is the one row on the site that has to
        hold the logo, every menu entry and the CTA side by side, so it gets
        max-w-7xl where the rest of the site uses max-w-6xl. The padding
        matches Container exactly, so the logo still lines up with the
        content below it.

        WHY THE GAP AND THE BREAKPOINT ARE LOAD-BEARING (19. 12. 2026)
        -------------------------------------------------------------
        justify-between alone distributes whatever space is LEFT OVER. Once
        the three groups filled the row it gave them nothing, so the logo ran
        straight into the first menu entry ("Fit bez časuFit Talíř" read as
        one word) and the last entry touched the button. Measured on
        production: 30px gaps at 1280px before the menu grew, 0px after.
        gap-x-8 is a floor that justify-between cannot eat into.

        The second half is the breakpoint. The desktop row used to appear at
        lg (1024px) while needing ~1140px, so between 1024 and 1140 the CTA
        hung off the right edge - 75px of it at 1024px exactly. It now
        appears at xl (1280px), which is the first width where the full row
        fits inside max-w-7xl with the gaps intact. Below that the phone menu
        takes over, which is why no entry ever has to be dropped for space:
        adding one here means re-measuring, not deleting.
      */}
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-x-8 px-6 py-6 sm:px-8">
        <Logo />

        <nav aria-label="Hlavní navigace" className="hidden items-center gap-5 xl:flex 2xl:gap-7">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              {...ctaAttrs(link.cta && { ...link.cta, location: "desktop_nav" })}
              className="whitespace-nowrap text-[15px] font-semibold text-white/85 transition hover:text-white"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden xl:block">
          <Button
            href={HEADER_CTA.href}
            {...ctaAttrs({ ...HEADER_CTA.cta, location: "header_cta" })}
            variant="gradient"
            withArrow={false}
            className="whitespace-nowrap px-6 py-3 shadow-[0_14px_35px_-10px_rgba(139,60,249,0.75)] transition hover:scale-[1.03] 2xl:px-8"
          >
            {HEADER_CTA.label}
          </Button>
        </div>

        <MobileNavigation />
      </div>
    </header>
  );
}
