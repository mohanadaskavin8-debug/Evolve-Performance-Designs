import { useQueryClient } from '@tanstack/react-query';
import {
  getGetAccountQueryKey,
  getGetShopCartQueryKey,
  useGetAccount,
  useRedeemReward,
} from '@workspace/api-client-react';
import { getStoredCartId, storeCartId } from '@/lib/utils';
import { IS_CLAUDE_PREVIEW } from '@/lib/preview';

/**
 * EP GEAR Rewards on the site. Sign-in happens on Shopify (email code, no
 * password); the server keeps the session in a secure cookie and works out
 * points from the shopper's Shopify orders. See routes/account.ts in the API.
 */

/** Signed-in state, points and program numbers. `enabled` is false until accounts are set up on the server. */
export function useAccount() {
  const query = useGetAccount({
    query: { queryKey: getGetAccountQueryKey(), staleTime: 60_000, retry: false, refetchOnWindowFocus: true },
  });
  const data = query.data;
  return {
    ...query,
    enabled: !!data?.enabled,
    customer: data?.customer ?? null,
    program: data?.program ?? { pointsPerDollar: 1, freeItemPoints: 250 },
  };
}

const PREVIEW_SIGNED_IN = 'ep_preview_signed_in';
const apiBase = () => `${IS_CLAUDE_PREVIEW ? '' : import.meta.env.BASE_URL.replace(/\/$/, '')}/api/account`;

/**
 * Starts Shopify sign-in and comes back to `returnTo`. In the Claude preview
 * there is no Shopify to sign in to, so it signs in to a pretend account.
 */
export function signIn(returnTo = '/account', refresh?: () => void) {
  if (IS_CLAUDE_PREVIEW) {
    try {
      localStorage.setItem(PREVIEW_SIGNED_IN, '1');
    } catch {
      // no storage in this viewer
    }
    (window as { __epPreviewSignedIn?: boolean }).__epPreviewSignedIn = true;
    refresh?.();
    return;
  }
  window.location.href = `${apiBase()}/login?returnTo=${encodeURIComponent(returnTo)}`;
}

export function signOut(refresh?: () => void) {
  if (IS_CLAUDE_PREVIEW) {
    try {
      localStorage.removeItem(PREVIEW_SIGNED_IN);
    } catch {
      // no storage in this viewer
    }
    (window as { __epPreviewSignedIn?: boolean }).__epPreviewSignedIn = false;
    refresh?.();
    return;
  }
  window.location.href = `${apiBase()}/logout`;
}

/** Points a price earns: 1 per whole dollar. */
export function pointsFor(cents: number, pointsPerDollar = 1): number {
  return Math.floor(Math.max(0, cents) / 100) * pointsPerDollar;
}

/**
 * Spend points on one free item: the server makes a one-time code, puts the
 * item in the shopper's cart and applies the code. Returns the new cart's id.
 */
export function useRedeem() {
  const redeem = useRedeemReward();
  const queryClient = useQueryClient();
  async function claim(variantId: string) {
    const result = await redeem.mutateAsync({ data: { variantId, cartId: getStoredCartId() } });
    storeCartId(result.cart.id);
    queryClient.setQueryData(getGetShopCartQueryKey({ cartId: result.cart.id ?? undefined }), result.cart);
    await queryClient.invalidateQueries({ queryKey: getGetAccountQueryKey() });
    return result;
  }
  return { claim, isClaiming: redeem.isPending };
}
