import { Suspense } from "react";
import { HistoryPage, HistoryResults } from "@/components/history";
import { ContentLoading } from "@/components/loading";
import { history, operators, requireWorkspaceContext, workspaceDevices, workspaceInstruments } from "@/lib/data/read";
import { getFilters, pageSize, type Query, value } from "@/lib/data/shared";
import { currentLanguage } from "@/lib/i18n-server";
import type { Language, WorkspaceContext } from "@/lib/domain";

async function FilteredHistory({ ws, query, filters, requestedPage, rows, language }: {
  ws: WorkspaceContext; query: Query; filters: ReturnType<typeof getFilters>;
  requestedPage: number; rows: ReturnType<typeof history>; language: Language;
}) {
  const { total, cycles: requested } = await rows;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, pages);
  const cycles = page === requestedPage ? requested : (await history(ws, filters, pageSize, (page - 1) * pageSize)).cycles;
  return <HistoryResults zone={ws.business.timezone} query={query} language={language} cycles={cycles} page={page} pages={pages} />;
}

export default async function HistoryRoute({ searchParams }: { searchParams: Promise<Query> }) {
  const [ws, query] = await Promise.all([requireWorkspaceContext(), searchParams]);
  const filters = getFilters(query, ws.business.timezone);
  const requestedPage = Math.max(1, Math.min(1000000, Math.trunc(Number(value(query, "page"))) || 1));
  const rows = history(ws, filters, pageSize, (requestedPage - 1) * pageSize);
  const [operatorList, language, sterilizers, instruments] = await Promise.all([
    operators(ws), currentLanguage(ws.profile.preferred_language),
    workspaceDevices(ws.business.id), workspaceInstruments(ws.business.id),
  ]);
  return <HistoryPage ws={{ sterilizers, instruments }} query={query} operatorList={operatorList} language={language}>
    <Suspense key={JSON.stringify(query)} fallback={<ContentLoading language={language} />}>
      <FilteredHistory ws={ws} query={query} filters={filters} requestedPage={requestedPage} rows={rows} language={language} />
    </Suspense>
  </HistoryPage>;
}
