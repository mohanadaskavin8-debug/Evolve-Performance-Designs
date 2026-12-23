import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Lock, Minus, Plus, Trash2, Truck } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useUpdateShopCartLine,
  useRemoveShopCartLine,
  useListFeaturedShopProducts,
  getGetShopCartQueryKey,
  getListFeaturedShopProductsQueryKey,
  type ShopCart,
  type ShopCartLine,
} from '@workspace/api-client-react';
import { formatPrice, getProductImage, storeCartId } from '@/lib/utils';
import { useCart, errorMessage } from '@/lib/cart';
import { moneyShort } from '@/lib/shop';
import { CATEGORIES } from '@/lib/categories';
import { SITE } from '@/content/site';
import { useToast } from '@/hooks/use-toast';
import { IS_CLAUDE_PREVIEW } from '@/lib/preview';
import { useImageAspect } from '@/lib/photo';
import { PageIntro } from '@/components/PageIntro';
import { ProductPhoto } from '@/components/ProductPhoto';
import { ProductGrid } from '@/components/ProductGrid';

export default function Cart() {
  const { cartId, data: cart, isLoading, isError, refetch } = useCart();

  // Shopify carts expire after a while — forget the old id so the badge resets.
  useEffect(() => {
    if (cartId && cart && cart.id === null) storeCartId(null);
  }, [cartId, cart]);

  const count = cart?.totalQuantity ?? 0;
  const loading = !!cartId && isLoading;
  const hasItems = !!cartId && !!cart?.lines.length;

  return (
    <div className="pb-24">
      <PageIntro
        title="Your cart"
        accent="sakura"
        intro={hasItems ? `${count} ${count === 1 ? 'item' : 'items'}, ready when you are.` : undefined}
      />
      <div className="mx-auto max-w-[1440px] px-5 md:px-12">
        {loading ? (
          <CartSkeleton />
        ) : isError && cartId ? (
          <div className="rounded-3xl bg-plum/70 px-6 py-14 text-center ring-1 ring-paper/10">
            <p className="font-display text-2xl">We couldn't load your cart</p>
            <p className="mt-2 text-haze">Check your connection and try again.</p>
            <button type="button" onClick={() => refetch()} className="btn btn-ghost mt-6">
              Try again
            </button>
          </div>
        ) : hasItems && cart ? (
          <FilledCart cart={cart} cartId={cartId} />
        ) : (
          <EmptyCart />
        )}
      </div>
    </div>
  );
}

function FilledCart({ cart, cartId }: { cart: ShopCart; cartId: string }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const updateLine = useUpdateShopCartLine();
  const removeLine = useRemoveShopCartLine();
  const [busyLine, setBusyLine] = useState<string | null>(null);
  const [checkingOut, setCheckingOut] = useState(false);

  // Coming back from Shopify's checkout with the browser's Back button can
  // restore this page as it was — don't leave the button spinning.
  useEffect(() => {
    const reset = () => setCheckingOut(false);
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, []);

  async function change(lineId: string, run: () => Promise<ShopCart>) {
    setBusyLine(lineId);
    try {
      const updated = await run();
      queryClient.setQueryData(getGetShopCartQueryKey({ cartId }), updated);
    } catch (err) {
      toast({ variant: 'destructive', title: "Couldn't update your cart", description: errorMessage(err) });
      queryClient.invalidateQueries({ queryKey: getGetShopCartQueryKey({ cartId }) });
    } finally {
      setBusyLine(null);
    }
  }

  const setQuantity = (line: ShopCartLine, quantity: number) =>
    change(line.id, () => updateLine.mutateAsync({ data: { cartId, lineId: line.id, quantity } }));
  const remove = (line: ShopCartLine) =>
    change(line.id, () => removeLine.mutateAsync({ data: { cartId, lineId: line.id } }));

  // Payment, shipping options and taxes all happen on Shopify's secure checkout.
  const checkout = () => {
    if (!cart.checkoutUrl) return;
    if (IS_CLAUDE_PREVIEW) {
      toast({
        title: 'Checkout is off in this preview',
        description: "On the real site this button opens Shopify's secure checkout.",
      });
      return;
    }
    setCheckingOut(true);
    window.location.href = cart.checkoutUrl;
  };

  return (
    <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
      <div className="lg:col-span-8">
        <FreeShippingBar subtotal={cart.subtotalInCents} />
        <ul className="mt-5 flex flex-col gap-3" aria-label="Items in your cart">
          <AnimatePresence initial={false}>
            {cart.lines.map((line) => (
              <motion.li
                key={line.id}
                layout
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -40, transition: { duration: 0.2 } }}
                transition={{ duration: 0.3 }}
              >
                <CartLine
                  line={line}
                  busy={busyLine === line.id}
                  onQuantity={(q) => setQuantity(line, q)}
                  onRemove={() => remove(line)}
                />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        <Link href="/products" className="mt-6 inline-flex items-center gap-2 font-bold text-aqua hover:underline">
          Keep shopping <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <aside className="lg:col-span-4" aria-label="Order summary">
        <div className="rounded-3xl bg-plum p-6 ring-1 ring-paper/10 md:p-8 lg:sticky lg:top-28">
          <h2 className="font-display text-2xl">Summary</h2>
          <dl className="mt-6 space-y-3 text-haze">
            <div className="flex justify-between gap-4">
              <dt>Subtotal</dt>
              <dd className="font-bold text-paper">{formatPrice(cart.subtotalInCents)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>Shipping and taxes</dt>
              <dd className="text-right">Worked out at checkout</dd>
            </div>
          </dl>
          <div className="mt-6 flex items-baseline justify-between border-t border-paper/10 pt-5">
            <span className="font-bold">Total so far</span>
            <span className="font-display text-3xl text-gold">{formatPrice(cart.subtotalInCents)}</span>
          </div>
          <button
            type="button"
            onClick={checkout}
            disabled={checkingOut || !cart.checkoutUrl || busyLine !== null}
            className="btn btn-primary mt-6 w-full"
            data-testid="button-checkout"
          >
            {checkingOut ? (
              <>
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                Opening checkout
              </>
            ) : (
              <>
                Checkout <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </>
            )}
          </button>
          <p className="mt-4 flex items-center justify-center gap-2 text-sm text-haze">
            <Lock className="h-4 w-4" aria-hidden="true" /> Secure checkout by Shopify
          </p>
        </div>
      </aside>
    </div>
  );
}

function CartLine({
  line,
  busy,
  onQuantity,
  onRemove,
}: {
  line: ShopCartLine;
  busy: boolean;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
}) {
  const size = line.variantTitle && line.variantTitle !== 'Default Title' ? line.variantTitle : null;
  const photo = line.imageUrl || getProductImage(line.productHandle);
  // The thumbnail takes the photo's own shape, so the photo fills it exactly.
  const photoAspect = useImageAspect(photo);
  return (
    <div
      className={`flex gap-4 rounded-3xl bg-plum/70 p-3 ring-1 ring-paper/10 transition-opacity md:gap-6 md:p-4 ${busy ? 'opacity-60' : ''}`}
      aria-busy={busy}
    >
      <Link href={`/products/${line.productHandle}`} tabIndex={-1} aria-hidden="true" className="shrink-0">
        <ProductPhoto
          src={photo}
          alt=""
          fit="cover"
          className="h-28 rounded-2xl md:h-36"
          style={{ aspectRatio: photoAspect }}
        />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-start justify-between gap-2">
          <div className="min-w-0">
            <Link
              href={`/products/${line.productHandle}`}
              className="font-display text-lg leading-tight hover:text-sakura md:text-xl"
            >
              {line.productTitle}
            </Link>
            <p className="mt-1 text-sm text-haze">
              {size && <>Size {size} · </>}
              {formatPrice(line.priceInCents)} each
            </p>
          </div>
          {/* Phones: remove sits next to the name so the row fits the screen */}
          <RemoveButton title={line.productTitle} busy={busy} onRemove={onRemove} className="-mr-1 -mt-1 sm:hidden" />
        </div>
        <div className="flex items-center justify-between gap-3 sm:justify-end sm:gap-4">
          <div
            className="flex h-11 items-center rounded-full bg-paper/10"
            role="group"
            aria-label={`Quantity of ${line.productTitle}`}
          >
            <button
              type="button"
              onClick={() => onQuantity(line.quantity - 1)}
              disabled={busy || line.quantity <= 1}
              aria-label="One less"
              className="grid h-11 w-10 place-items-center rounded-full transition-colors hover:text-sakura disabled:opacity-40"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="w-6 text-center font-bold" aria-live="polite">
              {line.quantity}
            </span>
            <button
              type="button"
              onClick={() => onQuantity(line.quantity + 1)}
              disabled={busy || line.quantity >= 20}
              aria-label="One more"
              className="grid h-11 w-10 place-items-center rounded-full transition-colors hover:text-sakura disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <span className="text-right font-bold text-gold sm:min-w-[5.5rem]">{formatPrice(line.lineTotalInCents)}</span>
          <RemoveButton title={line.productTitle} busy={busy} onRemove={onRemove} className="hidden sm:grid" />
        </div>
      </div>
    </div>
  );
}

function RemoveButton({
  title,
  busy,
  onRemove,
  className,
}: {
  title: string;
  busy: boolean;
  onRemove: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onRemove}
      disabled={busy}
      aria-label={`Remove ${title}`}
      className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-haze transition-colors hover:bg-sakura/15 hover:text-sakura disabled:opacity-40 ${className ?? ''}`}
    >
      <Trash2 className="h-5 w-5" />
    </button>
  );
}

/** "Add $X more for free shipping" with a glowing progress bar. */
function FreeShippingBar({ subtotal }: { subtotal: number }) {
  const threshold = SITE.freeShippingThresholdCents;
  if (!threshold) return null;
  const left = Math.max(0, threshold - subtotal);
  const pct = Math.min(100, Math.round((subtotal / threshold) * 100));
  return (
    <div className="rounded-3xl bg-plum/70 p-5 ring-1 ring-paper/10">
      <p className="flex items-center gap-3 font-bold" aria-live="polite">
        <Truck className={`h-5 w-5 shrink-0 ${left === 0 ? 'text-aqua' : 'text-gold'}`} aria-hidden="true" />
        {left === 0 ? (
          <span>Nice. Your order ships free.</span>
        ) : (
          <span>
            Add <span className="text-gold">{formatPrice(left)}</span> more for free shipping
          </span>
        )}
      </p>
      <div
        className="mt-4 h-2.5 overflow-hidden rounded-full bg-paper/10"
        role="progressbar"
        aria-label={`Progress toward free shipping on orders over ${moneyShort(threshold)}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-sakura to-aqua transition-[width] duration-700 ease-out"
          style={{ width: `${pct}%`, boxShadow: '0 0 16px rgba(63,230,224,0.6)' }}
        />
      </div>
    </div>
  );
}

function EmptyCart() {
  const { data, isLoading, isError } = useListFeaturedShopProducts({
    query: { staleTime: 60_000, queryKey: getListFeaturedShopProductsQueryKey() },
  });
  return (
    <>
      <div className="relative overflow-hidden rounded-3xl bg-plum/70 px-6 py-14 text-center ring-1 ring-paper/10 md:py-20">
        <p className="font-display text-3xl md:text-4xl">Your cart is empty</p>
        <p className="mx-auto mt-3 max-w-md text-haze">Pick a design you love. It only takes a tap to add it.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {CATEGORIES.map((c, i) => (
            <Link key={c.slug} href={`/category/${c.slug}`} className={`btn ${i === 0 ? 'btn-primary' : 'btn-ghost'}`}>
              Shop {c.name.toLowerCase()}
            </Link>
          ))}
        </div>
      </div>
      {!isError && (
        <section className="pt-16">
          <h2 className="section-title mb-6">Newest designs</h2>
          <ProductGrid products={(data ?? []).slice(0, 4)} loading={isLoading} skeletons={4} />
        </section>
      )}
    </>
  );
}

function CartSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-12 lg:gap-12" aria-busy="true" aria-label="Loading your cart">
      <div className="flex flex-col gap-3 lg:col-span-8">
        <div className="skeleton h-24 rounded-3xl" />
        {[0, 1].map((i) => (
          <div key={i} className="skeleton h-32 rounded-3xl md:h-40" />
        ))}
      </div>
      <div className="skeleton h-80 rounded-3xl lg:col-span-4" />
    </div>
  );
}
