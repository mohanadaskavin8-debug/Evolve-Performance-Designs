import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Gift, LogOut, Mail, ShoppingBag, Sparkles, Star } from 'lucide-react';
import type { AccountCustomer, OrderPoints, RewardCode, ShopProduct } from '@workspace/api-client-react';
import { useAccount, useRedeem, signIn, signOut } from '@/lib/account';
import { errorMessage } from '@/lib/cart';
import { CATEGORIES, categorizeProduct, type CategorySlug } from '@/lib/categories';
import { hasRealOptions, photoAspect, photoFor, shortSize, useAllProducts } from '@/lib/shop';
import { cn, formatPrice } from '@/lib/utils';
import { IS_CLAUDE_PREVIEW } from '@/lib/preview';
import { useToast } from '@/hooks/use-toast';
import { PageIntro } from '@/components/PageIntro';
import { ProductPhoto } from '@/components/ProductPhoto';

const TALL = 0.8;

/** EP GEAR Rewards: sign in, see points, and swap 250 points for a free item. */
export default function Account() {
  const { enabled, customer, program, isLoading, isError, refetch } = useAccount();
  const search = useSearch();
  const { toast } = useToast();
  const [, navigate] = useLocation();

  // Shopify sends shoppers back here with ?signin=failed when sign-in didn't finish.
  useEffect(() => {
    if (new URLSearchParams(search).get('signin') === 'failed') {
      toast({ variant: 'destructive', title: "Sign-in didn't finish", description: 'Please try again.' });
      navigate('/account', { replace: true });
    }
  }, [search, toast, navigate]);

  const title = customer ? (customer.firstName ? `Hi, ${customer.firstName}` : 'Your rewards') : 'EP GEAR Rewards';
  const intro = customer
    ? `Every $1 you spend earns ${program.pointsPerDollar} point. ${program.freeItemPoints} points gets you any design free.`
    : `Earn ${program.pointsPerDollar} point for every $1 you spend. Collect ${program.freeItemPoints} and pick any design, free.`;

  return (
    <div className="pb-24">
      <PageIntro title={title} accent="gold" intro={intro} />
      <div className="mx-auto max-w-[1440px] px-5 md:px-12">
        {isLoading ? (
          <div className="h-64 animate-pulse rounded-3xl bg-plum/70" />
        ) : isError ? (
          <div className="rounded-3xl bg-plum/70 px-6 py-14 text-center ring-1 ring-paper/10">
            <p className="font-display text-2xl">We couldn't load your rewards</p>
            <p className="mt-2 text-haze">Check your connection and try again.</p>
            <button type="button" onClick={() => refetch()} className="btn btn-ghost mt-6">
              Try again
            </button>
          </div>
        ) : customer ? (
          <SignedIn customer={customer} onSignOut={() => signOut(refetch)} />
        ) : (
          <SignedOut
            enabled={enabled}
            freeItemPoints={program.freeItemPoints}
            onSignIn={() => signIn('/account', refetch)}
          />
        )}
      </div>
    </div>
  );
}

// ── Signed out ────────────────────────────────────────────────────────────────

function SignedOut({
  enabled,
  freeItemPoints,
  onSignIn,
}: {
  enabled: boolean;
  freeItemPoints: number;
  onSignIn: () => void;
}) {
  const steps = [
    { icon: Mail, title: 'Sign in with your email', text: "We'll email you a 6-digit code. No password to remember." },
    { icon: Star, title: 'Earn 1 point per $1', text: 'Points land in your account once your order is paid.' },
    {
      icon: Gift,
      title: `${freeItemPoints} points = a free item`,
      text: 'Pick any design and size. We add it to your cart free.',
    },
  ];
  return (
    <div className="grid gap-6 lg:grid-cols-12 lg:gap-10">
      <div className="lg:col-span-5">
        <div className="relative overflow-hidden rounded-3xl bg-plum p-7 ring-1 ring-gold/30 md:p-9">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-gold/20 blur-3xl"
          />
          <p className="font-display text-[56px] leading-none text-gold md:text-[72px]">$1 = 1</p>
          <p className="mt-1 font-display text-2xl">point on every order</p>
          {enabled ? (
            <>
              <button
                type="button"
                onClick={onSignIn}
                className="btn btn-primary mt-8 w-full"
                data-testid="button-sign-in"
              >
                Sign in or create account <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </button>
              <p className="mt-4 text-sm text-haze">
                Ordered with us before? Sign in with the same email and those orders count too.
              </p>
            </>
          ) : (
            <p className="mt-8 rounded-2xl bg-paper/5 px-5 py-4 text-haze ring-1 ring-paper/10">
              Accounts open soon. Every order you place with your email will still count once they do.
            </p>
          )}
        </div>
      </div>
      <div className="lg:col-span-7">
        <h2 className="font-display text-2xl md:text-3xl">How it works</h2>
        <ol className="mt-5 grid gap-3">
          {steps.map((step, i) => (
            <motion.li
              key={step.title}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.08 }}
              className="flex items-start gap-4 rounded-3xl bg-plum/70 p-5 ring-1 ring-paper/10"
            >
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gold/15 text-gold">
                <step.icon className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <p className="font-display text-lg">{step.title}</p>
                <p className="mt-1 text-haze">{step.text}</p>
              </div>
            </motion.li>
          ))}
        </ol>
        <FinePrint />
      </div>
    </div>
  );
}

function FinePrint() {
  return (
    <p className="mt-6 text-sm leading-relaxed text-haze">
      Points are counted on what you pay for gear after discounts, not on shipping or tax. Refunded items take their
      points back, and free items don't earn points. Points don't expire.
    </p>
  );
}

// ── Signed in ─────────────────────────────────────────────────────────────────

function SignedIn({ customer, onSignOut }: { customer: AccountCustomer; onSignOut: () => void }) {
  const { points } = customer;
  const canClaim = points.available >= points.freeItemPoints;
  return (
    <div className="flex flex-col gap-10">
      {IS_CLAUDE_PREVIEW && (
        <p className="rounded-2xl bg-aqua/10 px-5 py-3 text-sm text-aqua ring-1 ring-aqua/30">
          This is a pretend account to show how rewards look. On the real site it shows the shopper's own orders.
        </p>
      )}
      <PointsCard customer={customer} />
      {canClaim ? (
        <FreeItemPicker />
      ) : (
        <div className="flex flex-col items-start justify-between gap-4 rounded-3xl bg-plum/70 p-6 ring-1 ring-paper/10 md:flex-row md:items-center md:p-8">
          <div>
            <p className="font-display text-xl">Keep stacking</p>
            <p className="mt-1 text-haze">{points.toNextReward} more points and you can pick any design for free.</p>
          </div>
          <Link href="/products" className="btn btn-gold">
            Shop the drop <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </Link>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <History orders={customer.orders} />
        <Rewards rewards={customer.rewards} />
      </div>
      <div className="flex flex-col items-start gap-3 border-t border-paper/10 pt-6 text-haze md:flex-row md:items-center md:justify-between">
        <p>
          Signed in as <span className="text-paper">{customer.email}</span>
        </p>
        <button type="button" onClick={onSignOut} className="btn btn-ghost" data-testid="button-sign-out">
          <LogOut className="h-5 w-5" aria-hidden="true" /> Sign out
        </button>
      </div>
      <FinePrint />
    </div>
  );
}

function PointsCard({ customer }: { customer: AccountCustomer }) {
  const { available, freeItemPoints, pending, toNextReward } = customer.points;
  const ready = Math.floor(available / freeItemPoints);
  const towardNext = available % freeItemPoints;
  // Full bar while a free item is waiting; otherwise progress toward the next one.
  const pct = ready > 0 ? 100 : Math.round((towardNext / freeItemPoints) * 100);
  return (
    <section
      aria-label="Your points"
      className="relative overflow-hidden rounded-3xl bg-plum p-7 ring-1 ring-gold/30 md:p-10"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-gold/20 blur-3xl"
      />
      <div className="relative flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-haze">Your points</p>
          <p className="mt-2 font-display text-[72px] leading-none text-gold md:text-[104px]" data-testid="text-points">
            {available.toLocaleString()}
          </p>
          {pending > 0 && (
            <p className="mt-3 text-haze">
              + {pending} on the way, once {pending === 1 ? 'an order' : 'your latest orders'} finish paying
            </p>
          )}
        </div>
        <div className="w-full md:max-w-md">
          <p className="font-display text-xl">
            {ready > 0 ? (
              <>
                <Sparkles className="mr-2 inline h-5 w-5 text-gold" aria-hidden="true" />
                {ready === 1 ? 'You have a free item waiting' : `You have ${ready} free items waiting`}
              </>
            ) : (
              `${toNextReward} points to your next free item`
            )}
          </p>
          <div
            className="mt-4 h-4 overflow-hidden rounded-full bg-paper/10"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={freeItemPoints}
            aria-valuenow={ready > 0 ? freeItemPoints : towardNext}
            aria-label="Progress to your next free item"
          >
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-sakura to-gold shadow-[0_0_20px_rgba(255,178,62,0.7)]"
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
            />
          </div>
          <p className="mt-2 flex justify-between text-sm text-haze">
            <span>{ready > 0 ? `${towardNext} toward the next one` : '0'}</span>
            <span>{freeItemPoints} = free item</span>
          </p>
        </div>
      </div>
    </section>
  );
}

function FreeItemPicker() {
  const { data, isLoading } = useAllProducts();
  const [filter, setFilter] = useState<CategorySlug | 'all'>('all');
  const [chosen, setChosen] = useState<ShopProduct | null>(null);
  const products = useMemo(() => (data?.products ?? []).filter((p) => p.availableForSale && p.imageUrl), [data]);
  const shown = filter === 'all' ? products : products.filter((p) => categorizeProduct(p) === filter);

  return (
    <section aria-labelledby="pick-free">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 id="pick-free" className="font-display text-3xl md:text-4xl">
            Pick your free item
          </h2>
          <p className="mt-2 text-haze">Any design, any size. It goes straight into your cart at $0.</p>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
          {[{ slug: 'all' as const, name: 'Everything' }, ...CATEGORIES].map((c) => (
            <button
              key={c.slug}
              type="button"
              onClick={() => setFilter(c.slug)}
              aria-pressed={filter === c.slug}
              className={cn(
                'rounded-full px-4 py-2 font-bold transition-colors',
                filter === c.slug ? 'bg-gold text-night' : 'bg-paper/10 text-haze hover:text-paper',
              )}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>
      {isLoading ? (
        <div className="mt-6 grid grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="aspect-[4/5] animate-pulse rounded-2xl bg-plum/70" />
          ))}
        </div>
      ) : (
        <ul className="mt-6 grid grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6">
          {shown.map((p) => {
            const photo = photoFor(p, TALL);
            const selected = chosen?.id === p.id;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setChosen(selected ? null : p)}
                  aria-pressed={selected}
                  className={cn(
                    'group block w-full rounded-2xl text-left transition-transform hover:-translate-y-1',
                    selected && 'ring-2 ring-gold ring-offset-2 ring-offset-night',
                  )}
                  data-testid={`pick-${p.handle}`}
                >
                  {photo && (
                    <ProductPhoto
                      src={photo}
                      alt=""
                      fit="cover"
                      className="w-full rounded-2xl"
                      style={{ aspectRatio: photoAspect(p, photo, TALL) }}
                    />
                  )}
                  <span className="mt-2 block truncate font-display text-sm sm:text-base">{p.title}</span>
                  <span className="text-xs sm:text-sm">
                    <s className="text-haze">{formatPrice(p.priceMinInCents)}</s>{' '}
                    <span className="font-bold text-gold">Free</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <AnimatePresence>
        {chosen && <ClaimBar key={chosen.id} product={chosen} onClose={() => setChosen(null)} />}
      </AnimatePresence>
    </section>
  );
}

/** Sticky bar to choose a size and claim the chosen design. */
function ClaimBar({ product, onClose }: { product: ShopProduct; onClose: () => void }) {
  const { claim, isClaiming } = useRedeem();
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const options = hasRealOptions(product.variants);
  const inStock = product.variants.filter((v) => v.availableForSale);
  // Only one size to choose (or no sizes at all): pick it straight away.
  const [variantId, setVariantId] = useState<string | null>(
    !options || inStock.length === 1 ? (inStock[0]?.id ?? null) : null,
  );

  async function onClaim() {
    if (!variantId) return;
    try {
      const { reward } = await claim(variantId);
      toast({
        title: 'Your free item is in your cart',
        description: `${reward.productTitle}${reward.variantTitle ? `, ${reward.variantTitle}` : ''}. Code ${reward.code} is applied.`,
      });
      navigate('/cart');
    } catch (err) {
      toast({ variant: 'destructive', title: "Couldn't claim that", description: errorMessage(err) });
    }
  }

  return (
    <motion.div
      initial={{ y: 80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 80, opacity: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="sticky bottom-4 z-30 mt-6 rounded-3xl bg-plum/95 p-4 shadow-[0_20px_60px_rgba(0,0,0,0.5)] ring-1 ring-gold/40 backdrop-blur-xl md:p-5"
      role="region"
      aria-label="Claim your free item"
    >
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <p className="truncate font-display text-xl">{product.title}</p>
          {options && (
            <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Size">
              {product.variants.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  role="radio"
                  aria-checked={variantId === v.id}
                  disabled={!v.availableForSale}
                  onClick={() => setVariantId(v.id)}
                  className={cn(
                    'h-10 min-w-10 rounded-full px-3 font-bold transition-colors disabled:cursor-not-allowed disabled:line-through disabled:opacity-40',
                    variantId === v.id ? 'bg-gold text-night' : 'bg-paper/10 hover:bg-paper/20',
                  )}
                >
                  {shortSize(v.title)}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex shrink-0 gap-2 [&>button]:flex-1 md:[&>button]:flex-none">
          <button type="button" onClick={onClose} className="btn btn-ghost">
            Cancel
          </button>
          <button
            type="button"
            onClick={onClaim}
            disabled={!variantId || isClaiming}
            className="btn btn-reward"
            data-testid="button-claim"
          >
            {isClaiming ? (
              <>
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                Adding
              </>
            ) : (
              <>
                <Gift className="h-5 w-5" aria-hidden="true" /> {variantId ? 'Get it free' : 'Choose a size'}
              </>
            )}
          </button>
        </div>
      </div>
    </motion.div>
  );
}

const STATUS_TEXT: Record<OrderPoints['status'], string> = {
  earned: 'Earned',
  pending: 'Waiting for payment',
  none: 'No points',
};

function History({ orders }: { orders: OrderPoints[] }) {
  return (
    <section aria-labelledby="history" className="rounded-3xl bg-plum/70 p-6 ring-1 ring-paper/10 md:p-8">
      <h2 id="history" className="font-display text-2xl">
        Points from your orders
      </h2>
      {orders.length === 0 ? (
        <p className="mt-4 text-haze">
          No orders yet. Your first order starts the count.{' '}
          <Link href="/products" className="font-bold text-aqua hover:underline">
            Browse the drop
          </Link>
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-paper/10">
          {orders.map((o) => (
            <li key={o.id} className="flex items-center justify-between gap-4 py-3">
              <div>
                <p className="font-bold">Order {o.name}</p>
                <p className="text-sm text-haze">
                  {new Date(o.processedAt).toLocaleDateString(undefined, {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}{' '}
                  · {STATUS_TEXT[o.status]}
                </p>
              </div>
              <span className={cn('font-display text-lg', o.status === 'earned' ? 'text-gold' : 'text-haze')}>
                {o.points > 0 ? `+${o.points}` : '0'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Rewards({ rewards }: { rewards: RewardCode[] }) {
  return (
    <section aria-labelledby="free-items" className="rounded-3xl bg-plum/70 p-6 ring-1 ring-paper/10 md:p-8">
      <h2 id="free-items" className="font-display text-2xl">
        Your free items
      </h2>
      {rewards.length === 0 ? (
        <p className="mt-4 text-haze">Free items you claim show up here with their one-time code.</p>
      ) : (
        <>
          <ul className="mt-4 divide-y divide-paper/10">
            {[...rewards].reverse().map((r) => (
              <li key={r.code} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="truncate font-bold">
                    {r.productTitle}
                    {r.variantTitle && r.variantTitle !== 'Default Title' ? `, ${r.variantTitle}` : ''}
                  </p>
                  <p className="text-sm text-haze">
                    {new Date(r.createdAt).toLocaleDateString(undefined, {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}{' '}
                    · {r.points} points
                  </p>
                </div>
                <code className="shrink-0 rounded-full bg-gold/15 px-3 py-1 text-sm font-bold text-gold">{r.code}</code>
              </li>
            ))}
          </ul>
          <p className="mt-4 flex items-start gap-2 text-sm text-haze">
            <ShoppingBag className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            Each code works once, on the item you picked. If you took it out of your cart, add that item again and enter
            the code at checkout.
          </p>
        </>
      )}
    </section>
  );
}
