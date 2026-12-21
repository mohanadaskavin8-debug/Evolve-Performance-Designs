import { Link, useRoute } from 'wouter';
import { ArrowRight } from 'lucide-react';
import { CONTENT_PAGES } from '@/content/pages';
import { PageIntro } from '@/components/PageIntro';
import NotFound from '@/pages/not-found';

export default function ContentPage() {
  const [, params] = useRoute('/pages/:pageKey');
  const pageKey = params?.pageKey || '';
  const page = Object.hasOwn(CONTENT_PAGES, pageKey) ? CONTENT_PAGES[pageKey] : undefined;

  if (!page) return <NotFound />;

  return (
    <div className="pb-24">
      <PageIntro title={page.title} accent="aqua" />
      <div className="mx-auto max-w-[1440px] px-5 md:px-12">
        <article
          className="fade-in max-w-3xl rounded-3xl bg-plum/70 p-6 ring-1 ring-paper/10 md:p-12"
          style={{ animationDelay: '0.3s' }}
        >
          {/* Trusted HTML maintained in src/content/pages.ts */}
          <div
            className="prose prose-invert max-w-none text-[17px] prose-headings:font-display prose-headings:font-normal prose-headings:text-paper prose-h2:mb-3 prose-h2:mt-10 prose-h2:text-2xl first:prose-h2:mt-0 prose-p:leading-relaxed prose-p:text-haze prose-a:text-aqua prose-strong:text-paper"
            dangerouslySetInnerHTML={{ __html: page.body }}
          />
        </article>
        <div className="mt-8 flex max-w-3xl flex-wrap items-center justify-between gap-4 rounded-3xl p-1">
          <p className="text-haze">Still have a question?</p>
          <Link href="/support" className="btn btn-ghost">
            Contact us <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
