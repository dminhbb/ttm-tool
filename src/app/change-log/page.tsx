'use client';

import { useEffect, useState } from 'react';
import { CalendarBlank, Hash } from '@phosphor-icons/react';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/Card';
import { Pagination } from '@/components/ui/Pagination';
import { Table, TableContainer, TBody, TD, TH, THead, TR } from '@/components/ui/Table';
import { InfoBannerDisplay } from '@/components/layout/InfoBannerDisplay';
import { CHANGE_LOG_PAGE_SIZE, changeLogGroupKey, type ChangeLogGroup } from '@/lib/change-log/types';

/** "Change log" / Release Notes (owner 2026-12-03) — the /change-log page reads the change_log
 * table, grouped by (date, version): each date+version pair is ONE table row (two builds on the
 * same day get two rows), each change item a bullet under it. Only ADMIN+ may see it: the page is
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
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    fetch(`/api/change-log?page=${page}`, { cache: 'no-store' })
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
  }, [page]);

  return (
    <div className="mx-auto w-full max-w-[1100px] pb-12">
      <InfoBannerDisplay pathname="/change-log" />
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarBlank className="size-5 text-fb-blue" weight="bold" aria-hidden="true" />
            Release Notes
          </CardTitle>
        </CardHeader>
        <CardBody>
          {state.status === 'loading' && <p className="py-12 text-center text-sm text-fb-text-secondary">Đang tải Release Notes…</p>}
          {state.status === 'error' && <p className="py-12 text-center text-sm text-status-danger">{state.message}</p>}
          {state.status === 'ready' && state.groups.length === 0 && (
            <p className="py-12 text-center text-sm text-fb-text-secondary">Chưa có ghi chú thay đổi nào.</p>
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
                    {state.groups.map((group) => (
                      <TR key={changeLogGroupKey(group)} className="align-top">
                        <TD className="whitespace-nowrap py-3 font-semibold text-fb-text-primary">{formatDate(group.date)}</TD>
                        <TD className="whitespace-nowrap py-3 font-mono text-[12px] text-fb-text-secondary">{group.version}</TD>
                        <TD className="whitespace-normal py-3">
                          <ul className="flex flex-col gap-1.5">
                            {group.details.map((detail, index) => (
                              <li key={index} className="flex gap-2 text-[13px] leading-relaxed text-fb-text-primary">
                                <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-fb-blue" aria-hidden="true" />
                                <span className="whitespace-pre-wrap">{detail}</span>
                              </li>
                            ))}
                          </ul>
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </TableContainer>
              <Pagination currentPage={page} onPageChange={setPage} pageSize={CHANGE_LOG_PAGE_SIZE} totalItems={state.total} itemLabel="phiên bản" />
            </>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
