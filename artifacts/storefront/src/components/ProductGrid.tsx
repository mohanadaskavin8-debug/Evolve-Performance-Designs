import { AnimatePresence, motion } from 'framer-motion';
import type { ShopProduct } from '@workspace/api-client-react';
import { ProductCard, ProductCardSkeleton } from '@/components/ProductCard';
import { ShopUnavailable } from '@/components/ShopUnavailable';

/** Responsive grid of product cards with loading, error and empty states. */
export function ProductGrid({
  products,
  loading,
  error,
  empty = 'New designs are on the way. Check back soon.',
  skeletons = 8,
}: {
  products: ShopProduct[];
  loading?: boolean;
  error?: boolean;
  empty?: string;
  skeletons?: number;
}) {
  if (error) return <ShopUnavailable />;

  if (loading) {
    return (
      <div className="grid grid-cols-2 gap-3 md:gap-5 lg:grid-cols-4">
        {Array.from({ length: skeletons }, (_, i) => (
          <ProductCardSkeleton key={i} />
        ))}
      </div>
    );
  }

  if (products.length === 0) {
    return (
      <div className="rounded-3xl bg-plum/70 px-6 py-16 text-center text-haze ring-1 ring-paper/10" role="status">
        {empty}
      </div>
    );
  }

  return (
    <motion.div layout className="grid grid-cols-2 gap-3 md:gap-5 lg:grid-cols-4">
      <AnimatePresence mode="popLayout" initial={false}>
        {products.map((product, i) => (
          <motion.div
            key={product.id}
            layout
            initial={{ opacity: 0, y: 30, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.4, delay: Math.min(i, 8) * 0.04, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <ProductCard product={product} priority={i < 4} />
          </motion.div>
        ))}
      </AnimatePresence>
    </motion.div>
  );
}
