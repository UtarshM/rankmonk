/**
 * Browser storage keys that hold a customer's workspace (projects, audits, articles, reports).
 * They are mirrored to the server so the workspace follows the account to any device.
 * Integration credentials are NOT here: those are already stored encrypted on the server.
 */

export const EMAIL_KEY_PREFIXES = ['rankmonk_project_', 'rankmonk_multi_projects_'];
export const DOMAIN_KEY_PREFIXES = [
  'rankmonk_audit_',
  'rankmonk_aeo_batch_',
  'rm_aeo_score_',
  'rm_articles_',
  'rm_reports_archive_v2_'
];

/** The storage keys that belong to this account for the given domains. */
export function workspaceKeysFor(email: string, domains: string[]): string[] {
  const e = email.toLowerCase().trim();
  const keys = EMAIL_KEY_PREFIXES.map((p) => p + e);
  for (const d of new Set(domains.map((x) => x.toLowerCase().trim()).filter(Boolean))) {
    for (const p of DOMAIN_KEY_PREFIXES) keys.push(p + d);
  }
  return keys;
}

/** Server-side check that a key is one this account may store. */
export function isAllowedKey(key: string, email: string, domain: string, staff: boolean): boolean {
  if (typeof key !== 'string' || key.length > 200) return false;
  const e = email.toLowerCase();
  if (EMAIL_KEY_PREFIXES.some((p) => key === p + e)) return true;
  const prefix = DOMAIN_KEY_PREFIXES.find((p) => key.startsWith(p));
  if (!prefix) return false;
  const d = key.slice(prefix.length);
  if (!/^[a-z0-9.-]{3,253}$/.test(d)) return false;
  return staff || !domain || d === domain || d.endsWith(`.${domain}`);
}
