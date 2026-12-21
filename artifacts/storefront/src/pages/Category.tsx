import { Link, useRoute } from 'wouter';
import { CATEGORIES, getCategory } from '@/lib/categories';
import { fromPrice, joinList, productsInCategory, shortSize, sizesOffered, useAllProducts } from '@/lib/shop';
import { PageIntro } from '@/components/PageIntro';
import { ProductGrid } from '@/components/ProductGrid';
import NotFound from '@/pages/not-found';

export default function Category() {
  const [, params] = useRoute('/category/:slug');
  const category = getCategory(params?.slug);
  const { data, isLoading, isError } = useAllProducts();

  if (!category) return <NotFound />;

  const products = productsInCategory(data?.products ?? [], category.slug);
  const other = CATEGORIES.find((c) => c.slug !== category.slug)!;
  const price = fromPrice(products);
  const sizes = sizesOffered(products).map(shortSize);

  return (
    <div>
      <PageIntro title={category.name} intro={category.intro} accent={category.accent} crumbs={[['/', 'Home']]}>
        <div className="flex flex-wrap gap-2.5">
          {!isLoading && products.length > 0 && <span className="chip">{products.length} designs</span>}
          {price && (
            <span className={`chip text-night ${category.accent === 'aqua' ? 'bg-aqua' : 'bg-sakura'}`}>
              From {price}
            </span>
          )}
          {sizes.length > 1 && <span className="chip">Sizes {joinList(sizes)}</span>}
        </div>
      </PageIntro>

      <section className="mx-auto max-w-[1440px] px-5 md:px-12">
        <ProductGrid products={products} loading={isLoading} error={isError} />
      </section>

      <section className="mx-auto max-w-[1440px] px-5 pt-16 md:px-12 md:pt-20">
        <div className="flex flex-col items-start justify-between gap-5 rounded-[28px] bg-plum/70 p-7 ring-1 ring-paper/10 md:flex-row md:items-center md:p-10">
          <div>
            <h2 className="text-2xl md:text-3xl">Need {other.name.toLowerCase()} too?</h2>
            <p className="mt-1.5 text-haze">{other.tagline}</p>
          </div>
          <Link
            href={`/category/${other.slug}`}
            className={`btn ${other.accent === 'aqua' ? 'btn-ghost' : 'btn-primary'}`}
          >
            Shop {other.name.toLowerCase()}
          </Link>
        </div>
      </section>
    </div>
  );
}
