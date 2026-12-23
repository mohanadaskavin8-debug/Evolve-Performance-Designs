import { useLocation, useSearch } from 'wouter';
import { CATEGORIES, type CategorySlug } from '@/lib/categories';
import { productsInCategory, useAllProducts } from '@/lib/shop';
import { PageIntro } from '@/components/PageIntro';
import { ProductGrid } from '@/components/ProductGrid';
import { cn } from '@/lib/utils';

type Filter = 'all' | CategorySlug;

export default function Shop() {
  const search = useSearch();
  const [, navigate] = useLocation();
  const { data, isLoading, isError } = useAllProducts();
  const all = data?.products ?? [];

  const requested = new URLSearchParams(search).get('type');
  const filter: Filter = CATEGORIES.some((c) => c.slug === requested) ? (requested as CategorySlug) : 'all';
  const visible = filter === 'all' ? all : productsInCategory(all, filter);

  const options: { value: Filter; label: string; count: number }[] = [
    { value: 'all', label: 'All', count: all.length },
    ...CATEGORIES.map((c) => ({
      value: c.slug as Filter,
      label: c.name,
      count: productsInCategory(all, c.slug).length,
    })),
  ];

  const choose = (value: Filter) =>
    navigate(value === 'all' ? '/products' : `/products?type=${value}`, { replace: true });

  return (
    <div>
      <PageIntro
        title="All designs"
        intro="Every strap and wrap from the drop in one place. Tap a design to see it up close."
        crumbs={[['/', 'Home']]}
      >
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter designs">
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => choose(o.value)}
              aria-pressed={filter === o.value}
              className={cn(
                'h-11 rounded-full px-5 font-bold transition-colors',
                filter === o.value ? 'bg-paper text-night' : 'bg-paper/10 text-paper hover:bg-paper/20',
              )}
            >
              {o.label}
              {!isLoading && (
                <span className={cn('ml-2 text-sm', filter === o.value ? 'text-night/60' : 'text-haze')}>
                  {o.count}
                </span>
              )}
            </button>
          ))}
        </div>
      </PageIntro>

      <section className="mx-auto max-w-[1440px] px-5 md:px-12">
        <ProductGrid products={visible} loading={isLoading} error={isError} />
      </section>
    </div>
  );
}
