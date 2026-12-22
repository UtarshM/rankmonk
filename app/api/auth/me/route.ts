import { NextResponse } from 'next/server';
import { publicUser } from '@/lib/accounts';
import { getSessionUser, unauthorized } from '@/lib/session';

export async function GET() {
  try {
    const user = await getSessionUser();
    return user ? NextResponse.json({ success: true, user: publicUser(user) }) : unauthorized();
  } catch (err) {
    console.error('[Session]', (err as Error).message);
    return NextResponse.json({ success: false, error: 'Your session could not be checked.' }, { status: 500 });
  }
}
