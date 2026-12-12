'use client';

import { Fragment, useEffect, useState } from 'react';
import { CalendarBlank, Hash, MagnifyingGlass } from '@phosphor-icons/react';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/Card';
import { Table, TableContainer, TBody, TD, TH, THead, TR } from '@/components/ui/Table';
import { InfoBannerDisplay } from '@/components/layout/InfoBannerDisplay';
import { CHANGE_LOG_PAGE_SIZE, changeLogGroupKey, computeDateRowSpans, splitByKeyword, type ChangeLogGroup } from '@/lib/change-log/types';
// Pagination + search field styles shared with the Quản trị Epic screen (ttm-pagination, ttm-field).
import '@/app/ttm-shared.css';

/** "Change log" / Release Notes (owner 2026-12-03) — the /change-log page reads the change_log
 * table, grouped by (date, version): each date+version pair is ONE table row (two builds on the
 * same day get two rows), each change item a bullet under it. The Ngày column is merged across the
 * builds of one day (one cell spanning them); Version + Nội dung stay one row per build. A search
 * box filters the WHOLE change log server-side (Enter or the button applies it), and pagination is
 * the Quản trị Epic style (‹ Trước / page select / Sau ›). Only ADMIN+ may see it: the page is
 * gated by the AppShell role check and the API route returns 403 for lower roles, so a forbidden
 * viewer never loads data here. */
type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; groups: ChangeLogGroup[]; total: number };

const formatDate = (iso: string): string => {
  const [year, month, day] = iso.split('-');
  if (year && month && day) return `${day}/${month}/${year}`;
  return iso;
};

export default function ChangeLogPage() {
  const [page, setPage] = useState(1);
  // `query` is the keyword actually applied (fetched); `queryDraft` is what the user is typing.
  const [query, setQuery] = useState('');
  const [queryDraft, setQueryDraft] = useState('');
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    setState({ status: 'loading' });
    const params = new URLSearchParams({ page: String(page) });
    if (query) params.set('q', query);
    fetch(`/api/change-log?${params.toString()}`, { cache: 'no-store' })
      .then(async (response) => {
        const data = (await response.json().catch(() => ({}))) as { groups?: ChangeLogGroup[]; total?: number; error?: string };
        if (!active) return;
        if (!response.ok) {
          setState({ status: 'error', message: data.error || 'Không thể tải Release Notes.' });
          return;
        }
        setState({ status: 'ready', groups: data.groups ?? [], total: data.total ?? 0 });
      })
      .catch(() => {
        if (active) setState({ status: 'error', message: 'Không thể tải Release Notes.' });
      });
    return () => {
      active = false;
    };
  }, [page, query]);

  // A build of each date is the first one in the (date DESC, version DESC) order; its Ngày cell
  // spans the builds that share that date. Rows are adjacent for the same date, so counting by date.
  const dateRows = computeDateRowSpans(state.status === 'ready' ? state.groups : []);

  const applyQuery = (draft: string) => {
    const trimmed = draft.trim();
    setQuery(trimmed);
    setQueryDraft(trimmed);
    setPage(1);
  };

  const totalPages = state.status === 'ready' ? Math.max(1, Math.ceil(state.total / CHANGE_LOG_PAGE_SIZE)) : 1;

  return (
    <div className="mx-auto w-full max-w-[1100px] pb-12">
      <InfoBannerDisplay pathname="/change-log" />
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarBlank className="size-5 text-fb-blue" weight="bold" aria-hidden="true" />
            Release Notes
          </CardTitle>
          <div className="flex items-center gap-2">
            <input
              className={`ttm-field ttm-search-field${queryDraft ? ' has-filter' : ''}`}
              type="search"
              aria-label="Tìm kiếm change log — gõ từ khoá rồi nhấn Enter"
              placeholder="Tìm kiếm change log…"
              title="Tìm kiếm trong toàn bộ nội dung change log"
              value={queryDraft}
              onChange={(event) => {
                const value = event.target.value;
                setQueryDraft(value);
                // Emptying the box (or its × button) clears the search at once; anything else waits for Enter.
                if (!value && query) { setQuery(''); setPage(1); }
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return;
                event.preventDefault();
                applyQuery(queryDraft);
              }}
            />
            <Button variant="primary" size="sm" icon={<MagnifyingGlass className="size-4" weight="bold" aria-hidden="true" />} onClick={() => applyQuery(queryDraft)}>
              Tìm kiếm
            </Button>
            {query !== '' && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setQuery('');
                  setQueryDraft('');
                  setPage(1);
                }}
              >
                Reset
              </Button>
            )}
          </div>
        </CardHeader>
        <CardBody>
          {state.status === 'loading' && <p className="py-12 text-center text-sm text-fb-text-secondary">Đang tải Release Notes…</p>}
          {state.status === 'error' && <p className="py-12 text-center text-sm text-status-danger">{state.message}</p>}
          {state.status === 'ready' && state.groups.length === 0 && (
            <p className="py-12 text-center text-sm text-fb-text-secondary">{query ? 'Không tìm thấy change log nào khớp từ khoá.' : 'Chưa có ghi chú thay đổi nào.'}</p>
          )}
          {state.status === 'ready' && state.groups.length > 0 && (
            <>
              <TableContainer>
                <Table>
                  <THead>
                    <TR>
                      <TH className="w-40"><span className="inline-flex items-center gap-1.5"><CalendarBlank className="size-3.5 text-fb-text-secondary" weight="bold" aria-hidden="true" />Ngày</span></TH>
                      <TH className="w-44"><span className="inline-flex items-center gap-1.5"><Hash className="size-3.5 text-fb-text-secondary" weight="bold" aria-hidden="true" />Version</span></TH>
                      <TH>Nội dung thay đổi</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {dateRows.map(({ group, rowSpan, isFirstOfDate }) => (
                      <TR key={changeLogGroupKey(group)} className="align-top">
                        {isFirstOfDate && (
                          <TD className="whitespace-nowrap py-3 align-middle font-semibold text-fb-text-primary" rowSpan={rowSpan}>
                            {formatDate(group.date)}
                          </TD>
                        )}
                        <TD className="whitespace-nowrap py-3 font-mono text-[12px] text-fb-text-secondary">{group.version}</TD>
                        <TD className="whitespace-normal py-3">
                          <ul className="flex flex-col gap-1.5">
                            {group.details.map((detail, detailIndex) => (
                              <li key={detailIndex} className="flex gap-2 text-[13px] leading-relaxed text-fb-text-primary">
                                <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-fb-blue" aria-hidden="true" />
                                <span className="whitespace-pre-wrap">
                                  {splitByKeyword(detail, query).map((segment, segmentIndex) =>
                                    segment.highlight ? (
                                      <mark key={segmentIndex} className="ttm-modal-search-highlight">{segment.text}</mark>
                                    ) : (
                                      <Fragment key={segmentIndex}>{segment.text}</Fragment>
                                    )
                                  )}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </TableContainer>
              <div className="ttm-pagination-row">
                <div />
                <nav className="ttm-pagination" aria-label="Phân trang">
                  <button type="button" className="ttm-button" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>‹ Trước</button>
                  <span className="ttm-pagination-label whitespace-nowrap">Trang</span>
                  <select className="ttm-select" aria-label="Chọn trang" value={page} onChange={(event) => setPage(Number(event.target.value))}>
                    {Array.from({ length: totalPages }, (_, pageNumber) => pageNumber + 1).map((pageNumber) => (
                      <option key={pageNumber} value={pageNumber}>{pageNumber}</option>
                    ))}
                  </select>
                  <span className="ttm-pagination-label whitespace-nowrap select-none">/&nbsp;{totalPages}</span>
                  <button type="button" className="ttm-button" disabled={page >= totalPages} onClick={() => setPage((current) => Math.min(totalPages, current + 1))}>Sau ›</button>
                </nav>
                <div />
              </div>
            </>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
