import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser, unauthorized } from '@/lib/session';
import { errorResponse, normalizeDomain, readJson } from '@/lib/guards';
import { GLOBAL_SCOPE, readIntegrationDoc, writeIntegrationDoc } from '@/lib/integrationStore';

// Helper: Check if token is a genuine real token (reject placeholder/test tokens)
function isRealToken(token?: string): boolean {
  if (!token || typeof token !== 'string') return false;
  const s = token.trim();
  if (s.includes('test') || s.includes('dummy') || s.includes('preserved') || s.includes('example') || s.includes('random') || s.includes('placeholder')) {
    return false;
  }
  const isClassic = /^ghp_[A-Za-z0-9_]{36}$/.test(s);
  const isFineGrained = /^github_pat_[A-Za-z0-9_]{80,}$/.test(s);
  const isApp = /^(gho|ghs|ghu)_[A-Za-z0-9_]{30,}$/.test(s);
  return isClassic || isFineGrained || isApp;
}

// Helper: Read stored integrations (account-wide defaults, overridden per domain)
async function readStoredIntegrations(email: string, domain: string) {
  const result: {
    github?: any;
    wordpress?: any;
    gsc?: any;
    socialAccounts?: any[];
    updatedAt?: string;
  } = {
    socialAccounts: []
  };

  const apply = (data: any, isDomain: boolean) => {
    if (!data) return;
    if (data.github && isRealToken(data.github.token)) result.github = data.github;
    if (data.wordpress && data.wordpress.wpAppPassword && !String(data.wordpress.wpAppPassword).includes('preserved')) result.wordpress = data.wordpress;
    if (data.gsc) result.gsc = data.gsc;
    if (Array.isArray(data.socialAccounts) && (!isDomain || data.socialAccounts.length > 0)) result.socialAccounts = data.socialAccounts;
    if (isDomain && data.updatedAt) result.updatedAt = data.updatedAt;
  };

  apply(await readIntegrationDoc(email, GLOBAL_SCOPE), false);
  if (domain) apply(await readIntegrationDoc(email, domain), true);
  return result;
}

// -------------------------------------------------------------
// GET: Load integrations for user email & domain
// -------------------------------------------------------------
export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) return unauthorized();
    const { email } = user;
    const { searchParams } = new URL(req.url);
    const domain = searchParams.get('domain') || '';

    const cleanDomain = normalizeDomain(domain);
    const stored = await readStoredIntegrations(email, cleanDomain);

    return NextResponse.json({
      success: true,
      email,
      domain: cleanDomain,
      integrations: stored
    });
  } catch (err: any) {
    console.error('[API /api/integrations GET error]:', err);
    return errorResponse(err, 'Could not update integrations.');
  }
}

// -------------------------------------------------------------
// POST: Save/Persist integration permanently
// -------------------------------------------------------------
export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) return unauthorized();
    const { email } = user;
    const body = await readJson(req);
    if (!body) return NextResponse.json({ success: false, error: 'Invalid request' }, { status: 400 });
    const { domain, platform, config } = body;

    const cleanDomain = normalizeDomain(domain);

    // Read current state
    const current = await readStoredIntegrations(email, cleanDomain);

    if (platform === 'github') {
      current.github = config;
    } else if (platform === 'wordpress') {
      current.wordpress = config;
    } else if (platform === 'gsc') {
      current.gsc = config;
    } else if (platform === 'social') {
      current.socialAccounts = Array.isArray(config) ? config : [...(current.socialAccounts || []), config];
    } else if (platform === 'all' && config) {
      if (config.github) current.github = config.github;
      if (config.wordpress) current.wordpress = config.wordpress;
      if (config.gsc) current.gsc = config.gsc;
      if (config.socialAccounts) current.socialAccounts = config.socialAccounts;
    }

    current.updatedAt = new Date().toISOString();

    // Saved per domain, and as the account default so it carries over to other projects
    if (cleanDomain) await writeIntegrationDoc(email, cleanDomain, current);
    await writeIntegrationDoc(email, GLOBAL_SCOPE, current);

    return NextResponse.json({
      success: true,
      message: `✓ ${platform || 'Integration'} saved.`,
      integrations: current
    });
  } catch (err: any) {
    console.error('[API /api/integrations POST error]:', err);
    return errorResponse(err, 'Could not update integrations.');
  }
}

// -------------------------------------------------------------
// DELETE: Disconnect an integration
// -------------------------------------------------------------
export async function DELETE(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) return unauthorized();
    const { email } = user;
    const body = await readJson(req);
    if (!body) return NextResponse.json({ success: false, error: 'Invalid request' }, { status: 400 });
    const { domain, platform, accountId } = body;

    const cleanDomain = normalizeDomain(domain);
    const current = await readStoredIntegrations(email, cleanDomain);

    if (platform === 'github') {
      delete current.github;
    } else if (platform === 'wordpress') {
      delete current.wordpress;
    } else if (platform === 'gsc') {
      delete current.gsc;
    } else if (platform === 'social') {
      if (accountId) {
        current.socialAccounts = (current.socialAccounts || []).filter(a => a.id !== accountId);
      } else {
        current.socialAccounts = [];
      }
    }

    current.updatedAt = new Date().toISOString();

    if (cleanDomain) await writeIntegrationDoc(email, cleanDomain, current);
    await writeIntegrationDoc(email, GLOBAL_SCOPE, current);

    return NextResponse.json({
      success: true,
      message: `✓ ${platform} disconnected.`,
      integrations: current
    });
  } catch (err: any) {
    console.error('[API /api/integrations DELETE error]:', err);
    return errorResponse(err, 'Could not update integrations.');
  }
}

