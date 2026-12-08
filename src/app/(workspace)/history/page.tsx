import { HistoryPage } from "@/components/history";
import { history, operators, requireWorkspace } from "@/lib/data/read";
import { getFilters, pageSize, type Query, value } from "@/lib/data/shared";
import { currentLanguage } from "@/lib/i18n-server";

export default async function HistoryRoute({ searchParams }: { searchParams: Promise<Query> }) {
  const ws = await requireWorkspace();
  const query = await searchParams;
  const filters = getFilters(query, ws.business.timezone);
  const requestedPage = Math.max(1, Math.min(1000000, Math.trunc(Number(value(query, "page"))) || 1));
  const [rows, operatorList, language] = await Promise.all([
    history(ws, filters, pageSize, (requestedPage - 1) * pageSize), operators(ws), currentLanguage(ws.profile.preferred_language),
  ]);
  const pages = Math.max(1, Math.ceil(rows.total / pageSize));
  const page = Math.min(requestedPage, pages);
  const cycles = page === requestedPage ? rows.cycles : (await history(ws, filters, pageSize, (page - 1) * pageSize)).cycles;
  return <HistoryPage ws={ws} query={query} operatorList={operatorList} language={language} cycles={cycles} page={page} pages={pages} />;
}
