import { NextResponse } from 'next/server';
import { badRequest, errorResponse, readJson, requireUser } from '@/lib/guards';
import { isStaff } from '@/lib/accountRules';
import { readIntegrationDoc, writeIntegrationDoc } from '@/lib/integrationStore';
import { isAllowedKey } from '@/lib/workspaceKeys';

/**
 * The account's workspace (projects, audits, articles, reports), stored encrypted on the server.
 * Each key carries the time it last changed; the newer copy wins when devices disagree.
 */

const SCOPE = '__workspace__';
const MAX_BYTES = 3_500_000;
type Entry = { v: string; t: number };

async function load(email: string): Promise<Record<string, Entry>> {
  const doc = await readIntegrationDoc(email, SCOPE);
  return doc && typeof doc.keys === 'object' && doc.keys ? doc.keys : {};
}

export async function GET() {
  try {
    const guard = await requireUser();
    if (guard.response) return guard.response;
    return NextResponse.json({ success: true, keys: await load(guard.user.email) });
  } catch (err) {
    return errorResponse(err, 'Could not load your workspace.');
  }
}

export async function PUT(req: Request) {
  try {
    const guard = await requireUser();
    if (guard.response) return guard.response;
    const body = await readJson<{ keys?: Record<string, Entry> }>(req);
    if (!body || typeof body.keys !== 'object' || !body.keys) return badRequest('Invalid request');

    const { email, domain } = guard.user;
    const staff = isStaff(guard.user);
    const stored = await load(email);
    let changed = 0;
    for (const [key, entry] of Object.entries(body.keys)) {
      if (!isAllowedKey(key, email, domain, staff)) continue;
      if (!entry || typeof entry.v !== 'string' || typeof entry.t !== 'number') continue;
      const t = Math.min(entry.t, Date.now() + 60_000);
      if (stored[key] && stored[key].t >= t) continue; // server copy is newer
      stored[key] = { v: entry.v, t };
      changed++;
    }
    if (changed) {
      const size = JSON.stringify(stored).length;
      if (size > MAX_BYTES) {
        return NextResponse.json(
          { success: false, error: 'Your workspace is too large to back up. Delete old articles or reports and try again.' },
          { status: 413 }
        );
      }
      await writeIntegrationDoc(email, SCOPE, { keys: stored, updatedAt: new Date().toISOString() });
    }
    return NextResponse.json({ success: true, changed });
  } catch (err) {
    return errorResponse(err, 'Could not save your workspace.');
  }
}
