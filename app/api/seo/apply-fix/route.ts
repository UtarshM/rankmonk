import { assertOwnDomain } from '@/lib/accountRules';
import { NextRequest, NextResponse } from 'next/server';
import { badRequest, errorResponse, normalizeDomain, rateLimit, readJson, requirePaidUser } from '@/lib/guards';
import { embedSnippet, getOwnRules, routeKey, safeRelativePath, sanitizePageRule, saveOwnRules } from '@/lib/healRules';

/** A value as a double-quoted TS/JS string literal. */
const tsString = (v: unknown) => JSON.stringify(String(v ?? '').slice(0, 500));
/** Plain text safe to place between JSX tags. */
const jsxText = (v: unknown) =>
  String(v ?? '')
    .slice(0, 300)
    .replace(/[{}<>&]/g, (c) => ({ '{': '&#123;', '}': '&#125;', '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c] as string);

export async function POST(req: NextRequest) {
  try {
    const guard = await requirePaidUser();
    if (guard.response) return guard.response;
    const user = guard.user;
    const limited = rateLimit(`apply-fix:${user.email}`, 20, 60_000);
    if (limited) return limited;

    const body = await readJson(req);
    if (!body) return badRequest('Invalid request');
    const cleanDomain = normalizeDomain(body.domain);
    const notOwn = assertOwnDomain(guard.user, cleanDomain);
    if (notOwn) return notOwn;
    if (!cleanDomain) return badRequest('A valid domain is required');
    const brandName = typeof body.brandName === 'string' && body.brandName.trim() ? body.brandName.trim().slice(0, 80) : cleanDomain.split('.')[0];
    const { channel, fixes = [], githubConfig } = body;
    const targetChannel = channel || 'auto';

    if (!Array.isArray(fixes) || fixes.length === 0) {
      return badRequest('No fixes provided');
    }
    if (fixes.length > 200) return badRequest('Too many fixes in one request');

    // Helper: save into this account's self-healing rules (served to heal.js with its site key)
    const applyScriptRules = async () => {
      const { rules } = await getOwnRules(cleanDomain, user.email);
      rules.brandName = rules.brandName || brandName;

      for (const fix of fixes) {
        const route = routeKey(fix?.url || fix?.pathname || '/', cleanDomain);
        if (!route) continue;
        const patch: Record<string, unknown> = {};

        if (fix.type === 'redirect_301') {
          let destination = '';
          try {
            if (fix.codeSnippet) destination = JSON.parse(fix.codeSnippet).destination || '';
          } catch {
            const match = String(fix.proposedValue || '').match(/➔\s*([^\s]+)/);
            if (match) destination = match[1];
          }
          // Only redirects within the same site; off-site or script URLs are dropped
          let dest = safeRelativePath(destination);
          if (!dest) {
            try {
              const u = new URL(destination);
              if (u.hostname.replace(/^www\./, '') === cleanDomain) dest = safeRelativePath(u.pathname + u.search);
            } catch {}
          }
          if (dest && dest !== route) {
            rules.redirects[route] = { destination: dest, status: 301, permanent: true };
            patch.redirect = dest;
          }
        } else if (fix.type === 'meta_description') patch.metaDesc = fix.proposedValue;
        else if (fix.type === 'title') patch.title = fix.proposedValue;
        else if (fix.type === 'alt_text') patch.defaultAlt = fix.proposedValue;
        else if (fix.type === 'canonical') patch.canonical = fix.proposedValue;
        else if (fix.type === 'heading_h1' || fix.type === 'h1') patch.h1 = fix.proposedValue;
        else if (fix.type === 'robots_directive') patch.robotsTag = 'index, follow';
        else if (fix.type === 'schema_jsonld') {
          try {
            patch.schema = JSON.parse(fix.proposedValue);
          } catch {}
        }
        rules.pages[route] = { ...rules.pages[route], ...sanitizePageRule(patch, cleanDomain) };
      }

      const saved = await saveOwnRules(cleanDomain, user.email, rules);
      return { count: Object.keys(saved.rules.pages).length + Object.keys(saved.rules.redirects).length, siteKey: saved.siteKey };
    };

    // Helper: Commit to GitHub GitOps
    const applyGithubCommit = async () => {
      const token = typeof githubConfig?.token === 'string' ? githubConfig.token : '';
      const repo = (githubConfig?.repo || '').replace(/^(https?:\/\/)?github\.com\//i, '').replace(/^\/+|\/+$/g, '');
      const branch = /^[\w./-]{1,100}$/.test(githubConfig?.branch || '') ? githubConfig.branch : 'main';

      if (!token || !/^[\w.-]+\/[\w.-]+$/.test(repo)) {
        return {
          applied: false,
          repo: repo || 'Not configured',
          reason: (!repo || !token) ? 'GitHub repository or access token not provided' : 'Verification pending'
        };
      }

      try {
        // 1. Verify Repository Access
        const repoRes = await fetch(`https://api.github.com/repos/${repo}`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/vnd.github.v3+json',
            'User-Agent': 'RankMonk-GitOps/2.0'
          }
        });

        if (!repoRes.ok) {
          const errData = await repoRes.json().catch(() => ({}));
          return {
            applied: false,
            repo,
            error: repoRes.status === 404
              ? `Repository "${repo}" not found or token lacks access.`
              : repoRes.status === 401
              ? 'Invalid GitHub Personal Access Token.'
              : repoRes.status === 403
              ? `Access denied to "${repo}". Token lacks write permissions (needs "repo" scope).`
              : (errData.message || `GitHub returned HTTP ${repoRes.status}`)
          };
        }

        const modifiedFiles: string[] = [];
        let latestCommitSha: string | undefined;
        let latestCommitUrl: string | undefined;

        // 2. Check and Embed Self-Healing Script into Root Layout if missing
        for (const layoutCandidate of ['app/layout.tsx', 'src/app/layout.tsx', 'app/layout.jsx', 'src/app/layout.jsx']) {
          try {
            const layoutRes = await fetch(`https://api.github.com/repos/${repo}/contents/${layoutCandidate}?ref=${branch}`, {
              headers: {
                'Authorization': `Bearer ${token}`,
                'Accept': 'application/vnd.github.v3+json',
                'User-Agent': 'RankMonk-GitOps/2.0'
              }
            });
            if (layoutRes.ok) {
              const layoutData = await layoutRes.json();
              const rawLayout = Buffer.from(layoutData.content, 'base64').toString('utf8');
              if (!rawLayout.includes('rankmonk.in/heal.js') && !rawLayout.includes('heal.js')) {
                const scriptTag = `\n        <script src="https://rankmonk.in/heal.js" data-site="${cleanDomain}" async></script>`;
                let patchedLayout = rawLayout;
                if (patchedLayout.includes('</head>')) {
                  patchedLayout = patchedLayout.replace('</head>', `${scriptTag}\n      </head>`);
                } else if (patchedLayout.includes('<body')) {
                  patchedLayout = patchedLayout.replace(/<body([^>]*)>/, `<body$1>${scriptTag}`);
                }
                if (patchedLayout !== rawLayout) {
                  const putLayout = await fetch(`https://api.github.com/repos/${repo}/contents/${layoutCandidate}`, {
                    method: 'PUT',
                    headers: {
                      'Authorization': `Bearer ${token}`,
                      'Accept': 'application/vnd.github.v3+json',
                      'Content-Type': 'application/json',
                      'User-Agent': 'RankMonk-GitOps/2.0'
                    },
                    body: JSON.stringify({
                      message: `feat(seo): embed Rank Monk self-healing edge script in ${layoutCandidate}`,
                      content: Buffer.from(patchedLayout, 'utf8').toString('base64'),
                      sha: layoutData.sha,
                      branch
                    })
                  });
                  if (putLayout.ok) {
                    const putLayoutData = await putLayout.json();
                    modifiedFiles.push(layoutCandidate);
                    latestCommitSha = putLayoutData.commit?.sha?.slice(0, 7);
                    latestCommitUrl = putLayoutData.commit?.html_url;
                  }
                }
              }
              break;
            }
          } catch {}
        }

        // 3. For Specific Page Fixes (e.g. Missing H1 on /vendor), patch the page component directly
        for (const fix of fixes) {
          if (fix.type === 'heading_h1' || fix.type === 'h1') {
            let route = fix.pathname || fix.url || '';
            try {
              route = new URL(fix.url, `https://${cleanDomain}`).pathname;
            } catch {}
            route = route.replace(/^\/+|\/+$/g, '');
            const isHomePage = !route || route === 'home';
            const pageCandidates = isHomePage ? [
              'app/page.tsx',
              'src/app/page.tsx',
              'pages/index.tsx',
              'src/pages/index.tsx',
              'app/page.jsx',
              'src/app/page.jsx',
              'pages/index.jsx'
            ] : [
              `app/${route}/page.tsx`,
              `src/app/${route}/page.tsx`,
              `pages/${route}.tsx`,
              `pages/${route}/index.tsx`,
              `src/pages/${route}.tsx`,
              `src/pages/${route}/index.tsx`,
              `app/${route}/page.jsx`,
              `src/app/${route}/page.jsx`,
              `pages/${route}.jsx`
            ];

            for (const cand of pageCandidates) {
              try {
                const pageRes = await fetch(`https://api.github.com/repos/${repo}/contents/${cand}?ref=${branch}`, {
                  headers: {
                    'Authorization': `Bearer ${token}`,
                    'Accept': 'application/vnd.github.v3+json',
                    'User-Agent': 'RankMonk-GitOps/2.0'
                  }
                });

                if (pageRes.ok) {
                  const pageData = await pageRes.json();
                  const rawContent = Buffer.from(pageData.content, 'base64').toString('utf8');
                  if (!rawContent.includes('<h1')) {
                    const h1Snippet = `\n      <h1 className="text-2xl font-bold text-slate-900 mb-4">${jsxText(fix.proposedValue)}</h1>`;
                    let patchedContent = rawContent;
                    if (patchedContent.includes('<main')) {
                      patchedContent = patchedContent.replace(/<main([^>]*)>/, `<main$1>${h1Snippet}`);
                    } else if (patchedContent.includes('return (')) {
                      patchedContent = patchedContent.replace(/return\s*\(\s*(<[^>]+>)/, `return (\n    $1${h1Snippet}`);
                    }
                    if (patchedContent !== rawContent) {
                      const putPage = await fetch(`https://api.github.com/repos/${repo}/contents/${cand}`, {
                        method: 'PUT',
                        headers: {
                          'Authorization': `Bearer ${token}`,
                          'Accept': 'application/vnd.github.v3+json',
                          'Content-Type': 'application/json',
                          'User-Agent': 'RankMonk-GitOps/2.0'
                        },
                        body: JSON.stringify({
                          message: `fix(seo): add missing H1 heading to /${route} via Rank Monk`,
                          content: Buffer.from(patchedContent, 'utf8').toString('base64'),
                          sha: pageData.sha,
                          branch
                        })
                      });
                      if (putPage.ok) {
                        const putPageData = await putPage.json();
                        modifiedFiles.push(cand);
                        latestCommitSha = putPageData.commit?.sha?.slice(0, 7);
                        latestCommitUrl = putPageData.commit?.html_url;
                      }
                    }
                  }
                  break;
                }
              } catch {}
            }
          } else if (fix.type === 'meta_description' || fix.type === 'title') {
            let route = fix.pathname || fix.url || '';
            try {
              route = new URL(fix.url, `https://${cleanDomain}`).pathname;
            } catch {}
            route = route.replace(/^\/+|\/+$/g, '');

            const isHomePage = !route || route === 'home';
            const pageCandidates = isHomePage ? [
              'app/page.tsx',
              'src/app/page.tsx',
              'pages/index.tsx',
              'src/pages/index.tsx',
              'app/layout.tsx',
              'src/app/layout.tsx'
            ] : [
              `app/${route}/page.tsx`,
              `src/app/${route}/page.tsx`,
              `pages/${route}.tsx`,
              `src/pages/${route}.tsx`
            ];

            for (const cand of pageCandidates) {
              try {
                const pageRes = await fetch(`https://api.github.com/repos/${repo}/contents/${cand}?ref=${branch}`, {
                  headers: {
                    'Authorization': `Bearer ${token}`,
                    'Accept': 'application/vnd.github.v3+json',
                    'User-Agent': 'RankMonk-GitOps/2.0'
                  }
                });

                if (pageRes.ok) {
                  const pageData = await pageRes.json();
                  const rawContent = Buffer.from(pageData.content, 'base64').toString('utf8');
                  let patchedContent = rawContent;

                  if (fix.type === 'meta_description') {
                    if (patchedContent.includes('export const metadata') && patchedContent.includes('description:')) {
                      patchedContent = patchedContent.replace(/description:\s*['"`]([^'"`]*)['"`]/, `description: ${tsString(fix.proposedValue)}`);
                    } else if (patchedContent.includes('export const metadata = {')) {
                      patchedContent = patchedContent.replace('export const metadata = {', `export const metadata = {\n  description: ${tsString(fix.proposedValue)},`);
                    } else {
                      patchedContent += `\n\nexport const metadata = {\n  description: ${tsString(fix.proposedValue)}\n};\n`;
                    }
                  } else if (fix.type === 'title') {
                    if (patchedContent.includes('export const metadata') && patchedContent.includes('title:')) {
                      patchedContent = patchedContent.replace(/title:\s*['"`]([^'"`]*)['"`]/, `title: ${tsString(fix.proposedValue)}`);
                    } else if (patchedContent.includes('export const metadata = {')) {
                      patchedContent = patchedContent.replace('export const metadata = {', `export const metadata = {\n  title: ${tsString(fix.proposedValue)},`);
                    } else {
                      patchedContent += `\n\nexport const metadata = {\n  title: ${tsString(fix.proposedValue)}\n};\n`;
                    }
                  }

                  if (patchedContent !== rawContent) {
                    const putMeta = await fetch(`https://api.github.com/repos/${repo}/contents/${cand}`, {
                      method: 'PUT',
                      headers: {
                        'Authorization': `Bearer ${token}`,
                        'Accept': 'application/vnd.github.v3+json',
                        'Content-Type': 'application/json',
                        'User-Agent': 'RankMonk-GitOps/2.0'
                      },
                      body: JSON.stringify({
                        message: `fix(seo): update ${fix.type} for /${route} via Rank Monk`,
                        content: Buffer.from(patchedContent, 'utf8').toString('base64'),
                        sha: pageData.sha,
                        branch
                      })
                    });
                    if (putMeta.ok) {
                      const putMetaData = await putMeta.json();
                      modifiedFiles.push(cand);
                      latestCommitSha = putMetaData.commit?.sha?.slice(0, 7);
                      latestCommitUrl = putMetaData.commit?.html_url;
                    }
                  }
                  break;
                }
              } catch {}
            }
          }
        }

        // 4. Always maintain public/seo-healing.json in repo as canonical rules backup
        const seoConfigData = {
          domain: cleanDomain,
          brandName,
          generatedAt: new Date().toISOString(),
          fixesApplied: fixes.map(f => ({
            route: f.pathname || f.url,
            type: f.type,
            tag: f.codeSnippet,
            value: f.proposedValue
          }))
        };
        const fileContent = JSON.stringify(seoConfigData, null, 2);
        const filePath = 'public/seo-healing.json';

        let existingSha: string | undefined;
        try {
          const getRes = await fetch(`https://api.github.com/repos/${repo}/contents/${filePath}?ref=${branch}`, {
            headers: {
              'Authorization': `Bearer ${token}`,
              'Accept': 'application/vnd.github.v3+json',
              'User-Agent': 'RankMonk-GitOps/2.0'
            }
          });
          if (getRes.ok) {
            const getData = await getRes.json();
            existingSha = getData.sha;
          }
        } catch {}

        const putRes = await fetch(`https://api.github.com/repos/${repo}/contents/${filePath}`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/vnd.github.v3+json',
            'Content-Type': 'application/json',
            'User-Agent': 'RankMonk-GitOps/2.0'
          },
          body: JSON.stringify({
            message: `fix(seo): auto-heal ${fixes.length} SEO deficiencies via Rank Monk`,
            content: Buffer.from(fileContent, 'utf8').toString('base64'),
            sha: existingSha,
            branch
          })
        });

        if (putRes.ok) {
          const putData = await putRes.json();
          modifiedFiles.push(filePath);
          if (!latestCommitSha) {
            latestCommitSha = putData.commit?.sha?.slice(0, 7);
            latestCommitUrl = putData.commit?.html_url;
          }
          return {
            applied: true,
            sha: latestCommitSha || putData.commit?.sha?.slice(0, 7),
            url: latestCommitUrl || putData.commit?.html_url || `https://github.com/${repo}/commit/${latestCommitSha}`,
            repo,
            modifiedFiles,
            deploymentNote: 'Commit pushed to GitHub repository. Hosting provider build is running (~60-90s).'
          };
        } else {
          const putErr = await putRes.json().catch(() => ({}));
          return {
            applied: false,
            repo,
            error: putErr.message || `Failed to commit to GitHub (HTTP ${putRes.status})`
          };
        }
      } catch (ghErr: any) {
        console.warn('[GitHub SEO Commit Note]:', ghErr.message);
        return {
          applied: false,
          repo,
          error: ghErr.message || 'GitHub commit failed due to connection error.'
        };
      }
    };

    // Helper: Push to CMS (not built yet: report it honestly instead of claiming success)
    const applyCmsPush = async (): Promise<{ applied: boolean; url?: string; reason?: string }> => ({
      applied: false,
      reason: 'Direct WordPress/CMS fixes are not available yet. Use the heal.js script or GitHub.'
    });

    // -------------------------------------------------------------
    // EXECUTION DISPATCH
    // -------------------------------------------------------------
    const { count: activeRulesCount, siteKey } = await applyScriptRules();
    const ghResult = await applyGithubCommit();
    const cmsResult = await applyCmsPush();

    const appliedList: string[] = ['⚡ Edge Self-Healing Engine (Instant)'];
    if (ghResult.applied) appliedList.push(`🐙 GitHub Repository (${ghResult.repo})`);
    if (cmsResult.applied) appliedList.push(`🌐 WordPress / CMS REST API (${cmsResult.url})`);

    const hasSpecificIntegration = ghResult.applied || cmsResult.applied;

    return NextResponse.json({
      success: true,
      channel: targetChannel,
      message: hasSpecificIntegration
        ? `✓ Successfully deployed ${fixes.length} fixes directly to ${appliedList.join(' and ')}!`
        : `✓ Successfully activated ${fixes.length} live fixes in Self-Healing Engine!`,
      activeRulesCount,
      appliedChannels: appliedList,
      github: ghResult,
      cms: cmsResult,
      embedScript: embedSnippet(cleanDomain, siteKey)
    });
  } catch (err) {
    return errorResponse(err, 'Failed to apply SEO fix');
  }
}
