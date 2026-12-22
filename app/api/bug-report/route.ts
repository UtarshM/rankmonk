import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { getSupabaseAdmin, hasSupabaseAdmin } from '@/lib/supabase';
import { clientIp, rateLimit } from '@/lib/guards';
import { getSessionUser } from '@/lib/session';

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

export async function POST(req: Request) {
  const limited = rateLimit(`bug:${clientIp(req)}`, 5, 10 * 60_000);
  if (limited) return limited;
  // Signed-in reports carry the real account email; anonymous ones cannot claim someone else's
  const account = await getSessionUser().catch(() => null);
  const body = await req.json().catch(() => null);
  const title = text(body?.title, 120);
  const details = text(body?.details, 4000);

  if (!title || !details) {
    return NextResponse.json({ success: false, error: 'Add a title and describe what happened.' }, { status: 400 });
  }

  const report = {
    id: `bug_${crypto.randomUUID()}`,
    email: account?.email || '',
    contact_email: account ? '' : text(body.email, 254),
    domain: text(body.domain, 253),
    title,
    details,
    user_agent: (req.headers.get('user-agent') || '').slice(0, 400),
    created_at: new Date().toISOString()
  };

  try {
    if (hasSupabaseAdmin()) {
      const { error } = await getSupabaseAdmin().from('bug_reports').insert(report);
      if (error) throw new Error(error.message);
    } else {
      // Local development only: serverless hosts have a read-only disk, so this throws there
      // and the user is told the report was not saved.
      const file = path.join(process.cwd(), 'data', 'bug-reports.jsonl');
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.appendFileSync(file, JSON.stringify(report) + '\n', 'utf8');
    }
    return NextResponse.json({ success: true, id: report.id });
  } catch (err) {
    console.error('[Bug report] Could not save:', (err as Error).message);
    return NextResponse.json({ success: false, error: 'Your report could not be saved.' }, { status: 500 });
  }
}
