import { NextResponse } from 'next/server';
import { updateAccount } from '@/lib/accounts';
import { canChangeDomain } from '@/lib/accountRules';
import { badRequest, errorResponse, normalizeDomain, readJson, requireUser } from '@/lib/guards';

export async function POST(req: Request) {
  try {
    const guard = await requireUser();
    if (guard.response) return guard.response;

    const body = await readJson(req);
    const domain = normalizeDomain(body?.domain);
    if (!domain) return badRequest('Enter a valid domain, like example.com');

    if (!canChangeDomain(guard.user, domain)) {
      return NextResponse.json(
        {
          success: false,
          error: `Your plan is locked to ${guard.user.domain}. Contact support to move it to another website.`,
          domain: guard.user.domain
        },
        { status: 409 }
      );
    }

    if (domain !== guard.user.domain) await updateAccount(guard.user.email, { domain });
    return NextResponse.json({ success: true, domain });
  } catch (err) {
    return errorResponse(err, 'Could not save your domain.');
  }
}
