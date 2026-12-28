import type { CSSProperties } from 'react';
import { Link } from 'wouter';
import { ArrowRight, Check } from 'lucide-react';
import type { ShopProduct } from '@workspace/api-client-react';
import { EDITIONS, EDITION_WRITE_UPS, editionOf, type EditionKey, type EditionWriteUp } from '@/content/editions';
import { getCategory } from '@/lib/categories';
import { photoAspect, photoFor } from '@/lib/shop';
import { cn, getProductImage } from '@/lib/utils';
import { shopifySized } from '@/components/ProductPhoto';
import { SprayLine } from '@/components/SprayLine';
import { EditionLettering } from '@/components/BrushLettering';

/**
 * COMP / ADVANCED in the hero's brush lettering, tilted like the hero labels,
 * with a dark shadow and a glow in the edition's colour so it reads over photos.
 * The letters are as tall as the font size; set it with a text-[…] class.
 */
export function EditionLabel({ edition, className }: { edition: EditionKey; className?: string }) {
  const { label, colour } = EDITIONS[edition];
  return (
    <span
      className={cn('inline-flex -rotate-[4deg] leading-none', className)}
      style={{ filter: `drop-shadow(0 2px 3px rgb(0 0 0 / 0.85)) drop-shadow(0 0 10px ${colour}66)` }}
      data-testid="label-edition"
    >
      <span className="sr-only">Edition: {label}</span>
      <EditionLettering edition={edition} className="block" />
    </span>
  );
}

/** "Support ▮▮▮ Firm": three bars, filled to the edition's level. */
function SupportMeter({ support, colour }: { support: EditionWriteUp['support']; colour: string }) {
  return (
    <p className="flex items-center gap-3">
      <span className="text-[13px] font-bold uppercase tracking-[0.18em] text-haze">Support</span>
      <span className="flex gap-1" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <span
            key={n}
            className="h-2.5 w-8 rounded-full"
            style={{
              background: n <= support.level ? colour : 'rgb(255 255 255 / 0.12)',
              boxShadow: n <= support.level ? `0 0 10px ${colour}88` : undefined,
            }}
          />
        ))}
      </span>
      <span className="font-bold" style={{ color: colour }}>
        {support.word}
      </span>
    </p>
  );
}

function FeatureList({ features, colour }: { features: string[]; colour: string }) {
  return (
    <ul className="grid gap-2 text-[15px]">
      {features.map((f) => (
        <li key={f} className="flex items-start gap-2.5">
          <Check className="mt-0.5 h-4 w-4 shrink-0" style={{ color: colour }} aria-hidden="true" />
          {f}
        </li>
      ))}
    </ul>
  );
}

/**
 * Home page: "COMP or ADVANCED?" (in place of the old "Pick your gear"),
 * one card per edition of each kind of wrap, with the owner's write-ups.
 * Once designs are tagged in Shopify, each card also shows a few of them
 * and its button opens that category filtered to the edition.
 */
export function EditionsSection({ wraps, elbows }: { wraps: ShopProduct[]; elbows: ShopProduct[] }) {
  return (
    <section className="mx-auto max-w-[1440px] px-5 pt-20 md:px-12 md:pt-24" data-testid="section-editions">
      <h2 className="section-title relative isolate w-fit">
        COMP or ADVANCED?
        <SprayLine
          color="#ff2e93"
          seed={11}
          className="absolute -bottom-[0.32em] -left-[0.2em] -z-10 h-[0.6em] w-[108%]"
        />
      </h2>
      <p className="mt-2 max-w-2xl text-haze">
        Every wrist and elbow wrap is made in one of two editions. Here’s the difference.
      </p>
      <div className="mt-9 grid gap-5 lg:grid-cols-3 lg:gap-6">
        {EDITION_WRITE_UPS.map((w) => (
          <EditionCard
            key={`${w.edition}-${w.category}`}
            writeUp={w}
            designs={(w.category === 'elbow-wraps' ? elbows : wraps).filter((p) => editionOf(p) === w.edition)}
          />
        ))}
      </div>
    </section>
  );
}

function EditionCard({ writeUp, designs }: { writeUp: EditionWriteUp; designs: ShopProduct[] }) {
  const { label, colour } = EDITIONS[writeUp.edition];
  const category = getCategory(writeUp.category)!;
  const shown = designs.filter((p) => p.imageUrl).slice(0, 4);
  const more = designs.length - shown.length;
  return (
    <article
      className="relative isolate flex flex-col overflow-hidden rounded-[28px] bg-plum/75 p-6 ring-1 ring-paper/10 md:p-8"
      style={{ '--edition': colour } as CSSProperties}
      data-testid={`edition-${writeUp.edition}-${writeUp.category}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-24 -z-10 h-64 w-64 rounded-full opacity-25 blur-3xl"
        style={{ background: colour }}
      />
      {/* The owner's "COMP | Elbow Wraps", stacked so every card's title lines up at any width. */}
      <h3>
        <span className="sr-only">{label}</span>
        <EditionLabel edition={writeUp.edition} className="text-[40px] md:text-[46px]" />
        <span className="sr-only"> | </span>
        <span className="mt-2 block text-[24px] leading-tight md:text-[28px]">{category.name}</span>
      </h3>
      <p className="mt-4 text-[19px] font-bold leading-snug md:text-[21px]">{writeUp.headline}</p>
      {writeUp.body.map((para) => (
        <p key={para} className="mt-3 leading-relaxed text-haze">
          {para}
        </p>
      ))}
      <div className="mt-6 space-y-5 border-t border-paper/10 pt-5">
        <SupportMeter support={writeUp.support} colour={colour} />
        <FeatureList features={writeUp.features} colour={colour} />
      </div>
      {shown.length > 0 && (
        <div className="mt-6 flex items-center gap-2.5">
          {shown.map((p) => {
            const photo = photoFor(p, 4 / 5);
            return (
              <Link
                key={p.id}
                href={`/products/${p.handle}`}
                className="w-[22%] max-w-[84px] overflow-hidden rounded-xl bg-night ring-1 ring-paper/10 transition-transform hover:-translate-y-1"
                style={{ aspectRatio: photoAspect(p, photo, 4 / 5) }}
                title={p.title}
              >
                <img
                  src={shopifySized(getProductImage(p.handle, photo), 240)}
                  alt={p.title}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </Link>
            );
          })}
          {more > 0 && <span className="text-sm font-bold text-haze">+{more} more</span>}
        </div>
      )}
      <div className="mt-auto pt-7">
        <Link
          href={
            designs.length
              ? `/category/${writeUp.category}?edition=${writeUp.edition}`
              : `/category/${writeUp.category}`
          }
          className="btn btn-edition w-full sm:w-auto"
        >
          Shop {designs.length ? `${label} ` : ''}
          {category.name}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

/** Product page: which edition this design is, with that edition's write-up. */
export function EditionDetails({ writeUp }: { writeUp: EditionWriteUp }) {
  const { label, colour } = EDITIONS[writeUp.edition];
  return (
    <div className="mt-9 border-t border-paper/10 pt-7" data-testid="details-edition">
      <h2 className="flex items-center gap-3 text-xl">
        <span className="sr-only">{label}</span>
        <EditionLabel edition={writeUp.edition} className="text-[28px]" />
        edition
      </h2>
      <p className="mt-3 font-bold">{writeUp.headline}</p>
      {writeUp.body.map((para) => (
        <p key={para} className="mt-2 leading-relaxed text-haze">
          {para}
        </p>
      ))}
      <div className="mt-5 space-y-4">
        <SupportMeter support={writeUp.support} colour={colour} />
        <FeatureList features={writeUp.features} colour={colour} />
      </div>
    </div>
  );
}
