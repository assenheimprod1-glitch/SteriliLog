import type { RunningCycle } from "@/lib/domain";
import type { StartInput } from "@/lib/validation";

export class RequestError extends Error {
  constructor(public code: string, public status: number) { super(code); }
}

export interface Command { action: string; id?: string; payload: unknown }
async function mutate(command: Command, actor?: string): Promise<{ id: string; running?: RunningCycle | null }> {
  const response = await fetch("/api/mutate", {
    method: "POST", headers: { "Content-Type": "application/json", ...(actor && { "X-SteriliLog-Actor": actor }) }, body: JSON.stringify(command),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.id) throw new RequestError(data?.error ?? "error", response.status);
  return { id: String(data.id), running: data.running };
}

export async function send(command: Command, actor?: string) {
  return (await mutate(command, actor)).id;
}

export function startCycle(input: StartInput, actor: string) {
  return mutate({ action: "start", payload: input }, actor);
}

export function errorCode(error: unknown) {
  return error instanceof RequestError ? error.code : "error";
}

export function retryable(error: unknown) {
  return error instanceof TypeError || error instanceof RequestError && (error.status >= 500 || error.status === 429);
}

export function readLocal<T>(key: string): T | undefined {
  try { return JSON.parse(localStorage.getItem(key) ?? "null") ?? undefined; } catch { return undefined; }
}
export function writeLocal(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}
export function removeLocal(key: string) {
  try { localStorage.removeItem(key); } catch { /* Storage can be disabled. */ }
}

export const changedLocal = "sterililog-local-change";
export type Queued = { command: Command; error?: boolean };
export const queueKey = (actor: string) => "sterililog:queue:" + actor;
export const clockKey = (actor: string) => "sterililog:clock:" + actor;
export type OfflineClock = { id: string; number: number; started: string; stopped?: string };
export function pending(actor: string) {
  return readLocal<Queued[]>(queueKey(actor)) ?? [];
}
export function storeQueue(actor: string, entries: Queued[]) {
  const ok = writeLocal(queueKey(actor), entries);
  window.dispatchEvent(new Event(changedLocal));
  return ok;
}
export function enqueue(actor: string, command: Command) {
  const entries = pending(actor).filter(row => row.command.id !== command.id || row.command.action !== command.action);
  return storeQueue(actor, [...entries, { command }]);
}
export function leaveDevice(actor: string, demo: boolean) {
  try {
    if (demo) {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith("sterililog:") && (key.endsWith(actor) || key.includes(":" + actor + ":"))) removeLocal(key);
      }
    }
    removeLocal(clockKey(actor));
    removeLocal("sterililog:actor");
  } catch { /* Storage can be disabled. */ }
}
