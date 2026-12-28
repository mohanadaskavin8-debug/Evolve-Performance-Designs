import { Link, useRoute, useSearch } from 'wouter';
import { ACCENT_STYLES, CATEGORIES, getCategory } from '@/lib/categories';
import { fromPrice, joinList, productsInCategory, shortSize, sizesOffered, useAllProducts } from '@/lib/shop';
import { percentLabel, useSale } from '@/lib/sale';
import { SITE } from '@/content/site';
import { PageIntro } from '@/components/PageIntro';
import { ProductGrid } from '@/components/ProductGrid';
import NotFound from '@/pages/not-found';
import { EDITIONS, editionOf, type EditionKey } from '@/content/editions';
import { cn } from '@/lib/utils';
import { EditionLettering } from '@/components/BrushLettering';

export default function Category() {
  const [, params] = useRoute('/category/:slug');
  const category = getCategory(params?.slug);
  const { data, isLoading, isError } = useAllProducts();
  const sale = useSale();
  const wanted = new URLSearchParams(useSearch()).get('edition');

  if (!category) return <NotFound />;

  // Wraps can be filtered by edition (COMP / ADVANCED) once designs are tagged in Shopify.
  const all = productsInCategory(data?.products ?? [], category.slug);
  const editions = (['comp', 'advanced'] as EditionKey[]).filter((e) => all.some((p) => editionOf(p) === e));
  const edition = editions.find((e) => e === wanted) ?? null;
  const products = edition ? all.filter((p) => editionOf(p) === edition) : all;
  const others = CATEGORIES.filter((c) => c.slug !== category.slug);
  const price = fromPrice(products, sale);
  const sizes = sizesOffered(products).map(shortSize);

  return (
    <div>
      <PageIntro title={category.name} intro={category.intro} accent={category.accent} crumbs={[['/', 'Home']]}>
        <div className="flex flex-wrap gap-2.5">
          {sale.active && (
            <span className="chip bg-night/85 font-paint tracking-wide text-gold ring-1 ring-gold/40">
              {SITE.sale.badge} · {percentLabel(sale)} OFF
            </span>
          )}
          {!isLoading && products.length > 0 && <span className="chip">{products.length} designs</span>}
          {price && <span className={`chip ${ACCENT_STYLES[category.accent].chip}`}>From {price}</span>}
          {sizes.length > 1 && <span className="chip">Sizes {joinList(sizes)}</span>}
        </div>
      </PageIntro>

      <section className="mx-auto max-w-[1440px] px-5 md:px-12">
        {editions.length > 0 && (
          <nav aria-label="Edition" className="mb-7 flex flex-wrap gap-2.5" data-testid="filter-edition">
            <Link
              href={`/category/${category.slug}`}
              className={cn('chip', !edition && 'bg-paper text-night')}
              aria-current={!edition ? 'page' : undefined}
            >
              All designs
            </Link>
            {editions.map((e) => (
              <Link
                key={e}
                href={`/category/${category.slug}?edition=${e}`}
                className="chip bg-night/80 px-4 text-[17px] leading-none transition-shadow"
                style={{
                  boxShadow:
                    e === edition
                      ? `inset 0 0 0 2px ${EDITIONS[e].colour}, 0 0 24px ${EDITIONS[e].colour}55`
                      : 'inset 0 0 0 1.5px rgb(255 255 255 / 0.16)',
                }}
                aria-current={e === edition ? 'page' : undefined}
              >
                <span className="sr-only">{EDITIONS[e].label}</span>
                <EditionLettering edition={e} outline={5} className="block -rotate-[4deg]" />
              </Link>
            ))}
          </nav>
        )}
        <ProductGrid products={products} loading={isLoading} error={isError} />
      </section>

      <section className="mx-auto max-w-[1440px] px-5 pt-16 md:px-12 md:pt-20">
        <div className="flex flex-col items-start justify-between gap-5 rounded-[28px] bg-plum/70 p-7 ring-1 ring-paper/10 md:flex-row md:items-center md:p-10">
          <div>
            <h2 className="text-2xl md:text-3xl">Complete your kit</h2>
            <p className="mt-1.5 text-haze">{others.map((o) => `${o.name}: ${o.tagline.toLowerCase()}`).join(' ')}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            {others.map((o) => (
              <Link key={o.slug} href={`/category/${o.slug}`} className={`btn ${ACCENT_STYLES[o.accent].button}`}>
                Shop {o.name.toLowerCase()}
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
