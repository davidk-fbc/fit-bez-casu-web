"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { PlaceholderImage } from "@/components/PlaceholderImage";
import { CloseIcon } from "@/components/icons";
import { ctaAttrs } from "@/lib/analytics/cta";
import type { ResolvedCookbookAsset } from "@/lib/cookbooks/assets";

export type CookbookPreview = ResolvedCookbookAsset & {
  name: string;
  caption: string;
  /** The Štědrý večer page - the one that sells the cookbook, so the wide slot. */
  emphasis: boolean;
  /** Set when the exported page ends in blank paper - see lib/cookbooks/assets.ts. */
  tileCrop?: string;
};

type CookbookPreviewGalleryProps = {
  previews: readonly CookbookPreview[];
  /** Short line telling her the previews can be opened bigger. */
  zoomHint: string;
};

/**
 * The three previews from the cookbook, each openable full-screen.
 *
 * Why a client component at all: opening a preview bigger is the one thing
 * on this page that has to happen without leaving it, and it has to work on
 * a phone, where the page shown in a tile is too small to read. The overlay
 * gives the page the whole viewport and leaves the browser's own pinch-zoom
 * alone on top of that.
 *
 * Opening a preview reports `cta_click` from location `cookbook_preview`
 * through the site's existing delegated listener - deliberately a different
 * location from the three buy buttons, because wanting to read a page is
 * not wanting to pay.
 *
 * A preview whose file is not in the repo yet renders the project's
 * PlaceholderImage, labelled with the export that belongs there, and is not
 * clickable - there is nothing to enlarge, and a stand-in page must never
 * look like a page of the real cookbook.
 */
export function CookbookPreviewGallery({ previews, zoomHint }: CookbookPreviewGalleryProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  // A preview is a whole page of the cookbook, fetched at full width so it
  // survives pinch-zoom - which takes a moment on a phone. Without this the
  // overlay is just a dark screen while it arrives.
  const [loaded, setLoaded] = useState<Record<string, boolean>>({});
  const triggersRef = useRef<(HTMLButtonElement | null)[]>([]);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const openable = previews.filter((preview) => preview.available);

  const close = useCallback(() => {
    setOpenIndex((current) => {
      // Focus goes back to the tile she opened, not to the top of the page.
      if (current !== null) triggersRef.current[current]?.focus();
      return null;
    });
  }, []);

  const step = useCallback(
    (direction: 1 | -1) => {
      setOpenIndex((current) => {
        if (current === null) return current;
        const order = previews.map((preview, index) => ({ preview, index })).filter(({ preview }) => preview.available);
        const position = order.findIndex(({ index }) => index === current);
        if (position === -1) return current;
        const next = order[(position + direction + order.length) % order.length];
        return next.index;
      });
    },
    [previews],
  );

  useEffect(() => {
    if (openIndex === null) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (openable.length < 2) return;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        step(1);
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        step(-1);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [openIndex, close, step, openable.length]);

  const open = openIndex === null ? null : previews[openIndex];

  return (
    <>
      <ul className="grid min-w-0 gap-6 lg:grid-cols-7 lg:items-end lg:gap-8">
        {previews.map((preview, index) => (
          <li
            key={preview.id}
            className={`min-w-0 ${preview.emphasis ? "lg:col-span-3" : "lg:col-span-2"}`}
          >
            {preview.available ? (
              <button
                type="button"
                ref={(element) => {
                  triggersRef.current[index] = element;
                }}
                onClick={() => setOpenIndex(index)}
                {...ctaAttrs({ id: "cookbook_preview_open", location: "cookbook_preview", target: "christmas_cookbook" })}
                className="group block w-full cursor-zoom-in rounded-[1.1rem] text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-accent-purple)]"
              >
                <span className="block overflow-hidden rounded-[1.1rem] border border-[#e6ddd2] bg-white shadow-[0_22px_55px_-28px_rgba(60,30,80,0.45)] transition group-hover:shadow-[0_28px_65px_-24px_rgba(60,30,80,0.55)]">
                  <Image
                    src={preview.src}
                    alt={preview.alt}
                    width={preview.width}
                    height={preview.height}
                    sizes={preview.emphasis ? "(max-width: 1023px) 92vw, 42vw" : "(max-width: 1023px) 92vw, 28vw"}
                    // With a tileCrop the box is shorter than the page and
                    // the image is anchored to its top, so the tile ends
                    // where the page's content does. The full page is what
                    // opens on click either way.
                    style={preview.tileCrop ? { aspectRatio: preview.tileCrop } : undefined}
                    className={`w-full ${preview.tileCrop ? "h-auto object-cover object-top" : "h-auto"}`}
                  />
                </span>
                <span className="mt-4 block text-base font-bold text-[var(--color-text)] sm:text-lg">
                  {preview.name}
                </span>
                <span className="mt-1 block text-sm leading-relaxed text-[var(--color-text-muted)] sm:text-base">
                  {preview.caption}
                </span>
                <span className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-accent-purple)]">
                  Zvětšit ukázku
                </span>
              </button>
            ) : (
              <div>
                <PlaceholderImage
                  label={preview.requirement}
                  className="aspect-[1240/1754] w-full rounded-[1.1rem] border border-[#e6ddd2]"
                />
                <p className="mt-4 text-base font-bold text-[var(--color-text)] sm:text-lg">{preview.name}</p>
                <p className="mt-1 text-sm leading-relaxed text-[var(--color-text-muted)] sm:text-base">
                  {preview.caption}
                </p>
              </div>
            )}
          </li>
        ))}
      </ul>

      {openable.length > 0 && (
        <p className="mt-6 text-sm text-[var(--color-text-muted)] sm:text-base">{zoomHint}</p>
      )}

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Ukázka z kuchařky: ${open.name}`}
          onClick={close}
          className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-[rgba(12,4,24,0.985)] p-4 sm:p-8"
        >
          <div className="flex w-full max-w-5xl items-center justify-between gap-4">
            <p className="min-w-0 text-base font-bold text-white sm:text-lg">{open.name}</p>
            <button
              type="button"
              ref={closeButtonRef}
              onClick={close}
              aria-label="Zavřít ukázku"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <CloseIcon className="h-5 w-5" />
            </button>
          </div>

          {/* Stops a click on the page itself from closing the overlay, so she
              can pinch and pan the preview without it disappearing. */}
          <div
            onClick={(event) => event.stopPropagation()}
            className="flex min-h-0 w-full max-w-5xl flex-1 items-center justify-center overflow-auto"
          >
            {!loaded[open.id] && (
              <p className="text-sm text-white/70">Načítám ukázku…</p>
            )}
            <Image
              src={open.src}
              alt={open.alt}
              width={open.width}
              height={open.height}
              // A fixed, large candidate rather than a viewport-relative one:
              // on a phone "100vw" fetches a ~390px file, which turns to mush
              // the moment she pinches to read the page. This is the page's
              // own width at 150 DPI, so the enlarged preview stays readable
              // zoomed in, on any screen.
              sizes="1240px"
              onLoad={() => setLoaded((current) => ({ ...current, [open.id]: true }))}
              className="h-auto max-h-full w-auto max-w-full rounded-lg bg-white object-contain"
            />
          </div>

          <div
            onClick={(event) => event.stopPropagation()}
            className="flex w-full max-w-5xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="text-sm leading-relaxed text-white/80 sm:text-base">{open.caption}</p>
            {openable.length > 1 && (
              <div className="flex shrink-0 gap-3">
                <button
                  type="button"
                  onClick={() => step(-1)}
                  className="min-h-11 rounded-full border border-white/25 bg-white/10 px-5 text-sm font-semibold text-white transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  Předchozí
                </button>
                <button
                  type="button"
                  onClick={() => step(1)}
                  className="min-h-11 rounded-full border border-white/25 bg-white/10 px-5 text-sm font-semibold text-white transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  Další
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
