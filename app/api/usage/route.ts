import { NextResponse } from 'next/server';
import { errorResponse, requireUser } from '@/lib/guards';
import { getUsage } from '@/lib/usage';

/** The signed-in account's plan usage, for the Settings page. */
export async function GET() {
  try {
    const guard = await requireUser();
    if (guard.response) return guard.response;
    return NextResponse.json({ success: true, usage: await getUsage(guard.user) });
  } catch (err) {
    return errorResponse(err, 'Could not load your usage.');
  }
}
