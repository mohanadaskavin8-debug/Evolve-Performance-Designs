import { Link } from 'wouter';
import { CATEGORIES } from '@/lib/categories';
import { KanjiMark } from '@/components/KanjiMark';
import { RisingText } from '@/components/RisingText';

export default function NotFound() {
  return (
    <section className="relative isolate flex min-h-[70vh] items-center overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            'radial-gradient(600px 400px at 70% 30%, rgba(255,79,163,0.25), transparent 70%), radial-gradient(500px 360px at 20% 90%, rgba(63,230,224,0.15), transparent 70%)',
        }}
      />
      <KanjiMark
        className="pointer-events-none absolute right-[6%] top-1/2 -z-10 hidden h-[80%] -translate-y-1/2 text-sakura/25 md:block"
        strokeWidth={6}
      />
      <div className="mx-auto w-full max-w-[1440px] px-5 py-16 md:px-12">
        <p
          className="font-display text-[120px] leading-none text-transparent md:text-[200px]"
          style={{ WebkitTextStroke: '2px var(--color-sakura)', filter: 'drop-shadow(0 0 24px rgba(255,79,163,0.5))' }}
          aria-hidden="true"
        >
          404
        </p>
        <h1 className="mt-2 font-display text-4xl md:text-6xl">
          <RisingText lines={['This page got lost.']} stagger={30} />
        </h1>
        <p className="fade-in mt-4 max-w-md text-lg text-haze" style={{ animationDelay: '0.4s' }}>
          The link may be old or mistyped. Here are some good places to go instead.
        </p>
        <div className="fade-in mt-8 flex flex-wrap gap-3" style={{ animationDelay: '0.55s' }}>
          <Link href="/" className="btn btn-primary">
            Back to home
          </Link>
          {CATEGORIES.map((c) => (
            <Link key={c.slug} href={`/category/${c.slug}`} className="btn btn-ghost">
              {c.name}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
