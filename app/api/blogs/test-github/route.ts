import { NextRequest, NextResponse } from 'next/server';
import { testGitHubRepo } from '@/lib/blogEngine';
import { badRequest, errorResponse, rateLimit, readJson, requirePaidUser } from '@/lib/guards';

export async function POST(req: NextRequest) {
  try {
    const guard = await requirePaidUser();
    if (guard.response) return guard.response;
    const limited = rateLimit(`ghtest:${guard.user.email}`, 10, 60_000);
    if (limited) return limited;

    const body = await readJson(req);
    if (!body) return badRequest('Invalid request');
    const { token, repo, branch, folderPath, brandDomain, contentUrl } = body;

    if (!token || !repo) {
      return NextResponse.json(
        { success: false, error: 'GitHub Personal Access Token and Repository (owner/repo) are required' },
        { status: 400 }
      );
    }

    const report = await testGitHubRepo({
      token,
      repo,
      branch: branch || 'main',
      folderPath: folderPath || 'content/blogs',
      brandDomain: brandDomain || '',
      contentUrl: contentUrl || ''
    });

    return NextResponse.json(report);
  } catch (err: any) {
    console.error('[API test-github error]:', err);
    return errorResponse(err, 'GitHub diagnostic test failed', { expose: true });
  }
}

