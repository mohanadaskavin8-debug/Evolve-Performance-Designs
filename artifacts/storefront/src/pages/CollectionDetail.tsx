import { useRoute } from 'wouter';
import { useGetShopCollectionByHandle } from '@workspace/api-client-react';
import { PageIntro } from '@/components/PageIntro';
import { ProductGrid } from '@/components/ProductGrid';
import NotFound from '@/pages/not-found';

/** A Shopify collection, e.g. /collections/summer-drop (handy for links in posts or emails). */
export default function CollectionDetail() {
  const [, params] = useRoute('/collections/:slug');
  const slug = params?.slug || '';

  const {
    data: collection,
    isLoading,
    error,
  } = useGetShopCollectionByHandle(slug, {
    query: { enabled: !!slug, queryKey: ['collection', slug], retry: false },
  });

  const notFound = (error as { status?: number } | null)?.status === 404;
  if (notFound) return <NotFound />;

  return (
    <div>
      <PageIntro
        title={collection?.title ?? (isLoading ? 'Loading…' : 'Collection')}
        intro={collection?.description || undefined}
        crumbs={[
          ['/', 'Home'],
          ['/products', 'All designs'],
        ]}
      />
      <section className="mx-auto max-w-[1440px] px-5 md:px-12">
        <ProductGrid
          products={collection?.products ?? []}
          loading={isLoading}
          error={!!error}
          empty="There’s nothing in this collection right now."
        />
      </section>
    </div>
  );
}
