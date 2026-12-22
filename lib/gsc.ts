/** Rank Monk's own Google service account (GOOGLE_SERVICE_ACCOUNT_JSON), if configured. */
export function serverServiceAccount(): string | null {
  const raw = (process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '').trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'));
    return parsed.client_email && parsed.private_key ? JSON.stringify(parsed) : null;
  } catch {
    return null;
  }
}


/** The email customers add in Search Console > Settings > Users and permissions, or null if not set up. */
export function serverServiceEmail(): string | null {
  const sa = serverServiceAccount();
  return sa ? JSON.parse(sa).client_email : null;
}
