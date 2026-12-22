'use client';

import { workspaceKeysFor } from '@/lib/workspaceKeys';

/**
 * Keeps the dashboard's browser storage in step with the account's server copy, so projects,
 * audits, articles and reports follow the user to any device. Newest change per key wins.
 */

type Entry = { v: string; t: number };
const metaKey = (email: string) => `rm_ws_meta_${email.toLowerCase()}`;

function readMeta(email: string): Record<string, { t: number; h: number }> {
  try {
    return JSON.parse(localStorage.getItem(metaKey(email)) || '{}') || {};
  } catch {
    return {};
  }
}
const writeMeta = (email: string, meta: Record<string, { t: number; h: number }>) =>
  localStorage.setItem(metaKey(email), JSON.stringify(meta));

/** Cheap content fingerprint so unchanged values are not re-uploaded. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function domainsFor(email: string, domain: string): string[] {
  const domains = [domain];
  try {
    const list = JSON.parse(localStorage.getItem(`rankmonk_multi_projects_${email.toLowerCase()}`) || '[]');
    if (Array.isArray(list)) for (const p of list) if (p?.domain) domains.push(String(p.domain));
  } catch {}
  return domains;
}

/** Downloads the server copy and applies keys that are newer there. Call before reading storage. */
export async function pullWorkspace(email: string, domain: string): Promise<void> {
  try {
    const res = await fetch('/api/workspace', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    const remote: Record<string, Entry> = data?.keys || {};
    const meta = readMeta(email);
    for (const [key, entry] of Object.entries(remote)) {
      const local = localStorage.getItem(key);
      const localT = meta[key]?.t || 0;
      if (local === null || entry.t > localT) {
        localStorage.setItem(key, entry.v);
        meta[key] = { t: entry.t, h: hash(entry.v) };
      }
    }
    writeMeta(email, meta);
  } catch (e) {
    console.warn('[workspace] pull failed', (e as Error).message);
  }
}

/** Uploads keys whose value changed since the last upload. */
export async function pushWorkspace(email: string, domain: string, opts: { keepalive?: boolean } = {}): Promise<void> {
  const meta = readMeta(email);
  const changed: Record<string, Entry> = {};
  for (const key of workspaceKeysFor(email, domainsFor(email, domain))) {
    const v = localStorage.getItem(key);
    if (v === null) continue;
    const h = hash(v);
    if (meta[key]?.h === h) continue;
    changed[key] = { v, t: Date.now() };
  }
  if (!Object.keys(changed).length) return;
  try {
    const body = JSON.stringify({ keys: changed });
    const res = await fetch('/api/workspace', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body,
      // keepalive requests are capped at 64 KB by browsers
      keepalive: Boolean(opts.keepalive && body.length < 60_000)
    });
    if (!res.ok) return;
    for (const [key, entry] of Object.entries(changed)) meta[key] = { t: entry.t, h: hash(entry.v) };
    writeMeta(email, meta);
  } catch (e) {
    console.warn('[workspace] push failed', (e as Error).message);
  }
}

let stopCurrent: (() => void) | null = null;

/** Starts background uploads every 15 s and when the tab is hidden. Returns a stop function. */
export function startWorkspaceSync(email: string, domain: string): () => void {
  stopCurrent?.();
  let busy = false;
  const tick = async (keepalive = false) => {
    if (busy) return;
    busy = true;
    try {
      await pushWorkspace(email, domain, { keepalive });
    } finally {
      busy = false;
    }
  };
  const timer = window.setInterval(() => void tick(), 15_000);
  const onHide = () => {
    if (document.visibilityState === 'hidden') void tick(true);
  };
  document.addEventListener('visibilitychange', onHide);
  void tick();
  stopCurrent = () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', onHide);
    stopCurrent = null;
  };
  return stopCurrent;
}
