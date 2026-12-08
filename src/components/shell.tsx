"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { Activity, Building2, CirclePlus, FileBarChart2, House, History, Settings2, Wifi, WifiOff } from "lucide-react";
import { Brand } from "./shared";
import { cn } from "@/lib/utils";
import { translate } from "@/lib/i18n";
import { clockKey, changedLocal, pending, readLocal, removeLocal, writeLocal, storeQueue, RequestError, send, type OfflineClock } from "@/lib/client";
import { canOperate, type Language, type RunningCycle, type WorkspaceContext } from "@/lib/domain";

const tabs = [
  { href: "/dashboard", title: "home", icon: House },
  { href: "/cycles/new", title: "newCycle", icon: CirclePlus },
  { href: "/history", title: "history", icon: History },
  { href: "/reports", title: "reports", icon: FileBarChart2 },
  { href: "/settings", title: "settings", icon: Settings2 },
];

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}
export function useOnline() {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}

function subscribeLocal(callback: () => void) {
  window.addEventListener(changedLocal, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(changedLocal, callback);
    window.removeEventListener("storage", callback);
  };
}

export function useQueue(actor: string) {
  return useSyncExternalStore(subscribeLocal, () => JSON.stringify(pending(actor)), () => "[]");
}

export function RegisterWorker() {
  useEffect(() => {
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(console.error);
  }, []);
  return null;
}

const RunningCycleContext = createContext<(id: string, cycle: RunningCycle | null) => void>(() => {});
export const useUpdateRunningCycle = () => useContext(RunningCycleContext);

function PendingNavigation() {
  const { pending } = useLinkStatus();
  return pending ? <span className="nav-pending" aria-hidden="true" /> : null;
}

export function Shell({ ws, active: serverActive, language, children }: {
  ws: WorkspaceContext; active: RunningCycle[]; language: Language; children: React.ReactNode;
}) {
  const path = usePathname();
  const router = useRouter();
  const actor = ws.profile.id;
  const t = translate(language);
  const online = useOnline();
  const queue = useQueue(actor);
  const [running, setRunning] = useState({ server: serverActive, cycles: serverActive });
  if (running.server !== serverActive) setRunning({ server: serverActive, cycles: serverActive });
  const updateRunning = useCallback((id: string, cycle: RunningCycle | null) => {
    setRunning(state => {
      const remaining = state.cycles.filter(item => item.id !== id);
      if (cycle) remaining.push(cycle);
      remaining.sort((a, b) => a.started_at.localeCompare(b.started_at));
      return { ...state, cycles: remaining };
    });
  }, []);
  const active = running.cycles[0];
  const runningId = active?.id;
  const runningNumber = active?.cycle_number;
  const runningFrom = active?.started_at;
  useEffect(() => {
    const previous = readLocal<string>("sterililog:actor");
    if (previous && previous !== actor) removeLocal(clockKey(previous));
    writeLocal("sterililog:actor", actor);
    if (runningId && runningFrom && runningNumber !== undefined) {
      const queuedStop = pending(actor).find(row => !row.error && row.command.action === "stop" && row.command.id === runningId);
      writeLocal(clockKey(actor), { id: runningId, number: runningNumber, started: runningFrom,
        stopped: (queuedStop?.command.payload as { observed_end?: string } | undefined)?.observed_end } satisfies OfflineClock);
    } else removeLocal(clockKey(actor));
  }, [actor, runningId, runningNumber, runningFrom, queue]);
  useEffect(() => {
    if (!online || queue === "[]") return;
    let stopped = false;
    const sync = async () => {
      for (const entry of pending(actor)) {
        if (stopped || entry.error) continue;
        try {
          await send(entry.command, actor);
          if (stopped) return;
          storeQueue(actor, pending(actor).filter(row => JSON.stringify(row.command) !== JSON.stringify(entry.command)));
          router.refresh();
        } catch (reason) {
          if (stopped) return;
          if (reason instanceof RequestError && reason.status >= 400 && reason.status < 500 && reason.status !== 401) {
            storeQueue(actor, pending(actor).map(row => JSON.stringify(row.command) === JSON.stringify(entry.command) ? { ...row, error: true } : row));
          }
          return;
        }
      }
    };
    void sync();
    const retry = window.setInterval(() => void sync(), 15000);
    return () => { stopped = true; window.clearInterval(retry); };
  }, [actor, online, queue, router]);

  const navigation = (mobile: boolean) => tabs.filter(tab =>
    !(mobile && tab.title === "reports") && (tab.title !== "newCycle" || canOperate(ws.role))).map(tab => {
    const current = path === tab.href || (tab.title === "newCycle" && /\/(active|finish)$/.test(path)) ||
      (tab.title === "history" && path.startsWith("/cycles/") && path !== "/cycles/new" && !/\/(active|finish)$/.test(path));
    return <Link className={cn("nav-link", current && "nav-current")} key={tab.href} href={tab.href} aria-current={current ? "page" : undefined}>
      <tab.icon size={20} strokeWidth={1.9} /><span>{t(tab.title)}</span><PendingNavigation /></Link>;
  });
  const mark = ws.profile.full_name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("") || "S";
  const queued = JSON.parse(queue) as ReturnType<typeof pending>;
  return <div className="app" dir={language === "he" ? "rtl" : "ltr"}>
    <RegisterWorker />
    <aside className="side">
      <Link href="/dashboard" className="side-brand"><Brand /></Link>
      <div className="side-workspace"><span className="workspace-icon"><Building2 size={17} aria-hidden="true" /></span>
        <div><strong>{ws.business.name}</strong><small>{t("log")}</small></div></div>
      <nav className="side-nav" aria-label={t("workspace")}>{navigation(false)}</nav>
      <Link href="/settings" className="side-profile"><span className="avatar">{mark}</span>
        <div><strong>{ws.profile.full_name}</strong><small>{ws.demo ? t("localDemo") : t("profile")}</small></div></Link>
    </aside>
    <div className="app-frame">
      <header className="topbar">
        <Link href="/dashboard" className="mobile-brand"><Brand /></Link>
        <div className="top-location"><span>{t("log")}</span><span className="location-sep">/</span>
          <strong>{t(tabs.find(tab => tab.href === path)?.title ?? (path.startsWith("/cycles/") ? "details" : "home"))}</strong></div>
        <div className="top-actions">
          {active && <Link className="online-pill active-pill" href={"/cycles/" + active.id + "/active"} aria-label={t("in_progress")}><Activity size={15} /><span>{t("in_progress")}</span></Link>}
          <span className={cn("online-pill", !online && "offline-pill")} role="status">{online ? <Wifi size={15} /> : <WifiOff size={15} />}{t(online ? "online" : "offline")}</span>
          <Link className="avatar top-avatar" href="/settings" aria-label={t("profile")}>{mark}</Link>
        </div>
      </header>
      <main className="content" id="content">
        {queued.length > 0 && <div className="queue-banner" role="status"><Activity size={17} />
          {queued.some(row => row.error) ? <Link href={"/cycles/" + queued.find(row => row.error)?.command.id}>{t("syncError")}</Link> : t("sync")}</div>}
        <RunningCycleContext.Provider value={updateRunning}>{children}</RunningCycleContext.Provider>
      </main>
      <nav className="bottom-nav" aria-label={t("workspace")}>{navigation(true)}</nav>
    </div>
  </div>;
}
