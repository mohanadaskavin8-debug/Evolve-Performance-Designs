import { RefreshCw } from 'lucide-react';

/** Friendly message when products can't be loaded from Shopify. */
export function ShopUnavailable({ className = '' }: { className?: string }) {
  return (
    <div className={`rounded-3xl bg-plum/70 px-6 py-12 text-center ring-1 ring-paper/10 ${className}`} role="status">
      <p className="font-display text-2xl">Designs are taking a break</p>
      <p className="mx-auto mt-2 max-w-md text-haze">
        We couldn’t load products just now. Please refresh the page in a minute.
      </p>
      <button type="button" onClick={() => window.location.reload()} className="btn btn-ghost mt-6 h-12">
        <RefreshCw className="h-4 w-4" aria-hidden="true" /> Refresh
      </button>
    </div>
  );
}
