import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/guards';
import { serverServiceEmail } from '@/lib/gsc';

/** Tells the dashboard which Google account to add in Search Console (null when not set up). */
export async function GET() {
  const guard = await requireUser();
  if (guard.response) return guard.response;
  return NextResponse.json({ success: true, serviceEmail: serverServiceEmail() });
}
