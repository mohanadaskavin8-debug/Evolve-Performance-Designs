import { getGetShopSaleQueryKey, useGetShopSale, type ShopSale } from '@workspace/api-client-react';

/**
 * Store-wide sale. The sale itself is an automatic percentage discount the
 * owner turns on in Shopify Admin; the API checks that Shopify really applies
 * it (api-server/src/lib/sale.ts). The site shows sale prices, ON SALE tags
 * and the sale banner only while that is true, so what shoppers see always
 * matches what checkout charges. The wording lives in SITE.sale.
 */
export const NO_SALE: ShopSale = { active: false, percentOff: null, title: null };

export function useSale(): ShopSale {
  const { data } = useGetShopSale({
    query: { staleTime: 5 * 60_000, retry: false, queryKey: getGetShopSaleQueryKey() },
  });
  return data?.active && data.percentOff ? data : NO_SALE;
}

/** Price after the sale, rounded to the cent the way Shopify rounds it. */
export function salePrice(cents: number, sale: ShopSale): number {
  if (!sale.active || !sale.percentOff) return cents;
  return cents - Math.round((cents * sale.percentOff) / 100);
}

/** 20 → "20%" */
export function percentLabel(sale: ShopSale): string {
  return `${sale.percentOff ?? 0}%`;
}
