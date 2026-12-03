import { USER_ROLES, type UserRole } from '@/lib/auth-types';

/**
 * "Bản tin" (owner 2026-11-06, route /news-letter) — shapes shared by the API and the screens. Kept free of any
 * database import so the browser can use it.
 */

export const NEWS_LETTER_ROUTE = '/news-letter';
export const NEWS_LETTER_ROLES: readonly UserRole[] = USER_ROLES;

/** Limits (owner 2026-11-06, tightened after review — server memory): at most 3 images per article, header included, 1 MB each. */
export const NEWS_LETTER_MAX_ARTICLE_IMAGES = 3;
/** Upload size cap (the browser shrinks every image to ≤ 1600px and re-encodes it under this size before sending it). */
export const NEWS_LETTER_MAX_IMAGE_BYTES = 1024 * 1024;
export const NEWS_LETTER_TITLE_MAX = 300;
/** "Tiêu đề ngắn" (owner 2026-11-20): shown on the menu and slugged into the URL; empty is allowed. */
export const NEWS_LETTER_SHORT_TITLE_MAX = 50;
export const NEWS_LETTER_SUMMARY_MAX = 1000;
export const NEWS_LETTER_CONTENT_MAX = 500_000;
export const NEWS_LETTER_CATEGORY_NAME_MAX = 120;

/** "Mới nhất": the 5 newest articles (owner 2026-11-06); each folder of "Thư mục bài viết": 5, "...." loads 5 more. */
export const NEWS_LETTER_LATEST_PAGE = 5;
export const NEWS_LETTER_GROUP_PAGE = 5;

export interface NewsLetterCategory {
  id: number;
  name: string;
  articleCount: number;
  /** "Expand" (owner 2026-11-20): the folder opens already expanded in the menu when set; collapsed otherwise. */
  expanded: boolean;
}

/** One line of the table of contents. */
export interface NewsLetterTocItem {
  id: number;
  title: string;
  /** "Tiêu đề ngắn" — shown on the menu instead of `title` when set. */
  shortTitle: string | null;
  /** URL slug (from the short title); the link uses it instead of `id` when set. */
  slug: string | null;
  createdAt: string;
  authorName: string;
  isDraft: boolean;
  /** "Ghim bài viết" (2026-11-10): pin icon, listed at the top of the column and in the ticker. */
  isPinned: boolean;
  /** "Ẩn trên menu" (2026-11-10): only SUPERADMIN gets such a line (marked hidden). */
  hiddenFromMenu: boolean;
}

export interface NewsLetterTocGroup {
  /** null = "Chưa phân loại". */
  categoryId: number | null;
  name: string;
  /** "Expand" of the folder — the folder opens expanded in the menu when true. */
  expanded: boolean;
  total: number;
  items: NewsLetterTocItem[];
}

/** Pinned articles shown at the top of the column and in the ticker (newest pin first). */
export const NEWS_LETTER_PINNED_MAX = 20;

export interface NewsLetterToc {
  /** "Ghim bài viết" — above "Mới nhất" (they stay in their folders too). */
  pinned: NewsLetterTocItem[];
  latest: NewsLetterTocItem[];
  latestTotal: number;
  groups: NewsLetterTocGroup[];
}

export interface NewsLetterNeighbour {
  id: number;
  title: string;
  /** URL slug — the link uses it instead of `id` when set. */
  slug: string | null;
}

/** The canonical link to an article: its slug when it has one, else its id. */
export function newsArticleHref(article: { slug?: string | null; id: number }): string {
  return `${NEWS_LETTER_ROUTE}/${article.slug || article.id}`;
}

export interface NewsLetterEdit {
  editedAt: string;
  editorName: string;
}

export interface NewsLetterArticle {
  id: number;
  title: string;
  /** "Tiêu đề ngắn" — shown on the menu instead of `title` when set. */
  shortTitle: string | null;
  /** URL slug (from the short title); the reader/editor link uses it instead of `id` when set. */
  slug: string | null;
  summary: string | null;
  categoryId: number | null;
  categoryName: string | null;
  visibleRoles: UserRole[];
  isPublished: boolean;
  /** "Ẩn trên menu": opens by link only (SUPERADMIN still sees it in the column). */
  hiddenFromMenu: boolean;
  /** "Ghim bài viết". */
  isPinned: boolean;
  firstPublishedAt: string | null;
  headerImageId: string | null;
  /** Sanitized HTML. */
  contentHtml: string;
  createdAt: string;
  authorId: number | null;
  authorName: string;
  /** How many times the article was opened (by anyone but its author). */
  viewCount: number;
  /** Newest first, at most 5. */
  edits: NewsLetterEdit[];
}

/** One card of the Bản tin home page (owner 2026-12-03): the newest published articles the viewer may
 * read, each rendered in its own panel. Deliberately lighter than NewsLetterArticle — no content_html
 * (up to 500 KB) is pulled, only the fields a card needs. */
export interface NewsLetterCard {
  id: number;
  title: string;
  /** "Tiêu đề ngắn" — the link uses its slug instead of `id` when set. */
  slug: string | null;
  summary: string | null;
  categoryName: string | null;
  authorName: string;
  /** Newest-first ordering key (first_published_at or created_at). */
  publishedAt: string | null;
  headerImageId: string | null;
  viewCount: number;
}

/** Reading page: the article and its neighbours (the contents are loaded once by the layout — NewsLetterTocPayload). */
export interface NewsLetterPage {
  article: NewsLetterArticle | null;
  previous: NewsLetterNeighbour | null;
  next: NewsLetterNeighbour | null;
  /** SUPERADMIN: the pen. */
  canPost: boolean;
}

export interface NewsLetterTocPayload {
  toc: NewsLetterToc;
  /** SUPERADMIN: the POST button. */
  canPost: boolean;
}

export const NEWS_LETTER_ROLE_LABEL: Record<string, string> = { SUPERADMIN: 'Superadmin', ADMIN: 'Admin', SUPERVISOR: 'Supervisor', USER: 'User' };

/** Window events between the screens of "Bản tin" and the menu. */
export const NEWS_LETTER_CHANGED_EVENT = 'news-letter-changed';
export const NEWS_LETTER_READ_EVENT = 'news-letter-read';

/** What the editor sends. */
export interface NewsLetterArticleInput {
  title: string;
  /** "Tiêu đề ngắn" — shown on the menu and slugged into the URL; empty is allowed. */
  shortTitle?: string;
  summary: string;
  categoryId: number | null;
  visibleRoles: UserRole[];
  isPublished: boolean;
  /** Optional so an older client still saves (both default to off). */
  hiddenFromMenu?: boolean;
  isPinned?: boolean;
  headerImageId: string | null;
  contentHtml: string;
}

export function newsLetterImageUrl(id: string): string {
  return `/api/news-letter/images/${id}`;
}
