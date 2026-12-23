import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { useAddShopCartLines, useGetShopCart, getGetShopCartQueryKey } from '@workspace/api-client-react';
import { useToast } from '@/hooks/use-toast';
import { ToastAction } from '@/components/ui/toast';
import { getStoredCartId, storeCartId, useCartId } from '@/lib/utils';
import { IS_CLAUDE_PREVIEW } from '@/lib/preview';

/** The shopper's Shopify cart (or nothing yet). */
export function useCart() {
  const cartId = useCartId();
  const query = useGetShopCart(
    { cartId: cartId ?? undefined },
    { query: { queryKey: getGetShopCartQueryKey({ cartId: cartId ?? undefined }), enabled: !!cartId } },
  );
  return { cartId, ...query };
}

export function errorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const data = (err as { data?: { error?: string } } | null)?.data;
  if (data?.error) return data.error;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

/**
 * Add a variant to the cart, remember the cart id, refresh the header badge
 * and confirm with a toast that links to the cart.
 */
export function useAddToCart() {
  const addLines = useAddShopCartLines();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const [pendingVariantId, setPendingVariantId] = useState<string | null>(null);

  async function addToCart(opts: {
    variantId: string;
    quantity?: number;
    productTitle: string;
    variantTitle?: string;
  }) {
    setPendingVariantId(opts.variantId);
    try {
      const cart = await addLines.mutateAsync({
        data: { cartId: getStoredCartId(), variantId: opts.variantId, quantity: opts.quantity ?? 1 },
      });
      storeCartId(cart.id);
      queryClient.setQueryData(getGetShopCartQueryKey({ cartId: cart.id ?? undefined }), cart);
      const size = opts.variantTitle && opts.variantTitle !== 'Default Title' ? `, ${opts.variantTitle}` : '';
      const qty = opts.quantity && opts.quantity > 1 ? `${opts.quantity} × ` : '';
      toast({
        title: 'Added to your cart',
        description: `${qty}${opts.productTitle}${size}`,
        action: (
          <ToastAction altText="View cart" onClick={() => navigate('/cart')}>
            View cart
          </ToastAction>
        ),
      });
      return true;
    } catch (err) {
      toast({ variant: 'destructive', title: "Couldn't add that", description: errorMessage(err) });
      return false;
    } finally {
      setPendingVariantId(null);
    }
  }

  return { addToCart, pendingVariantId, isAdding: pendingVariantId !== null };
}

/**
 * "Buy now": put just this item in a brand-new Shopify cart and go straight to
 * Shopify's checkout. The shopper's own cart is left as it is, and the new
 * cart is not remembered, so it never shows up in the cart page.
 */
export function useBuyNow() {
  const addLines = useAddShopCartLines();
  const { toast } = useToast();
  const [isBuying, setIsBuying] = useState(false);

  // Coming back from checkout with the Back button restores this page as it
  // was; switch the spinner off again.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => e.persisted && setIsBuying(false);
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, []);

  async function buyNow(opts: { variantId: string; quantity?: number }) {
    if (IS_CLAUDE_PREVIEW) {
      toast({
        title: 'Checkout is off in this preview',
        description: "On the real site Buy now goes straight to Shopify's secure checkout with just this item.",
      });
      return;
    }
    setIsBuying(true);
    try {
      // No cartId: the server starts a new cart.
      const cart = await addLines.mutateAsync({ data: { variantId: opts.variantId, quantity: opts.quantity ?? 1 } });
      if (!cart.checkoutUrl) throw new Error('Checkout is not available right now. Please try again.');
      window.location.href = cart.checkoutUrl;
    } catch (err) {
      toast({ variant: 'destructive', title: "Couldn't start checkout", description: errorMessage(err) });
      setIsBuying(false);
    }
  }

  return { buyNow, isBuying };
}
