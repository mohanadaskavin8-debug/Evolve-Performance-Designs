import { useState } from 'react';
import { useLocation } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { useAddShopCartLines, useGetShopCart, getGetShopCartQueryKey } from '@workspace/api-client-react';
import { useToast } from '@/hooks/use-toast';
import { ToastAction } from '@/components/ui/toast';
import { getStoredCartId, storeCartId, useCartId } from '@/lib/utils';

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
