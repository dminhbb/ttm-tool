'use client';

import * as React from 'react';
import Link from 'next/link';
import { CalendarBlank, Eye, UserCircle } from '@phosphor-icons/react';
import { formatNewsDate } from '@/components/news-letter/format';
import { newsArticleHref, newsLetterImageUrl, type NewsLetterCard } from '@/lib/news-letter/types';

/** "Bản tin" trang chủ (owner 2026-12-03): hiển thị 3 bài viết mới nhất, mỗi bài một panel riêng.
 * Bấm vào panel mở bài viết đầy đủ (cơ chế đánh dấu đã đọc / đếm lượt xem chạy như reader cũ). */

type LoadState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; articles: NewsLetterCard[] };

/** One card/panel of an article on the home page: header image (if any), category + date + author,
 * title (links to the full article), italic summary. */
function NewsLetterCardPanel({ article }: { article: NewsLetterCard }) {
  return (
    <Link
      href={newsArticleHref(article)}
      className="group flex flex-col overflow-hidden rounded-xl border border-fb-border bg-white shadow-sm transition-shadow hover:shadow-md"
    >
      {article.headerImageId ? (
        // eslint-disable-next-line @next/next/no-img-element -- served by the app's own image API (stored in the database), not a static asset.
        <img src={newsLetterImageUrl(article.headerImageId)} alt="" className="aspect-[16/7] w-full object-cover" />
      ) : (
        <div className="flex aspect-[16/7] w-full items-center justify-center bg-fb-surface-muted text-[11px] font-bold uppercase tracking-[0.18em] text-fb-text-secondary">
          {article.categoryName ?? 'Bản tin'}
        </div>
      )}
      <div className="flex flex-1 flex-col gap-2 p-4">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-fb-blue">{article.categoryName ?? 'Bản tin'}</p>
        <h2 className="line-clamp-2 text-[15px] font-bold leading-snug text-fb-text-primary group-hover:text-fb-blue">{article.title}</h2>
        {article.summary && <p className="line-clamp-3 text-[13px] italic leading-relaxed text-fb-text-secondary">{article.summary}</p>}
        <ul className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-fb-text-secondary">
          <li className="inline-flex items-center gap-1"><UserCircle className="size-3.5" weight="bold" aria-hidden="true" />{article.authorName || '—'}</li>
          <li className="inline-flex items-center gap-1"><CalendarBlank className="size-3.5" weight="bold" aria-hidden="true" />{formatNewsDate(article.publishedAt)}</li>
          <li className="inline-flex items-center gap-1"><Eye className="size-3.5" weight="bold" aria-hidden="true" />{new Intl.NumberFormat('vi-VN').format(article.viewCount)} lượt xem</li>
        </ul>
      </div>
    </Link>
  );
}

export default function NewsLetterPage() {
  const [state, setState] = React.useState<LoadState>({ status: 'loading' });

  React.useEffect(() => {
    let active = true;
    fetch('/api/news-letter/latest', { cache: 'no-store' })
      .then(async (response) => {
        const data = (await response.json().catch(() => ({}))) as { articles?: NewsLetterCard[]; error?: string };
        if (!active) return;
        if (!response.ok) {
          setState({ status: 'error', message: data.error || 'Không thể tải Bản tin.' });
          return;
        }
        setState({ status: 'ready', articles: data.articles ?? [] });
      })
      .catch(() => {
        if (active) setState({ status: 'error', message: 'Không thể tải Bản tin.' });
      });
    return () => {
      active = false;
    };
  }, []);

  if (state.status === 'loading') return <p className="py-16 text-center text-sm text-fb-text-secondary">Đang tải Bản tin…</p>;
  if (state.status === 'error') return <p className="py-16 text-center text-sm text-status-danger">{state.message}</p>;

  const { articles } = state;
  if (articles.length === 0) {
    return (
      <div className="py-20 text-center">
        <p className="text-lg font-semibold text-fb-text-primary">Chưa có bài viết nào.</p>
        <p className="mt-1 text-sm text-fb-text-secondary">Bài viết mới sẽ hiện ở đây khi được đăng.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1075px] pb-12">
      <h1 className="mb-4 flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.18em] text-fb-blue">
        <span className="h-px w-10 bg-fb-blue" aria-hidden="true" />
        Bài viết mới nhất
      </h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {articles.map((article) => <NewsLetterCardPanel key={article.id} article={article} />)}
      </div>
    </div>
  );
}
