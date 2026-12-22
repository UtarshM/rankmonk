// The httpOnly session cookie is what signs someone in. The copy of the user kept in this
// browser only decides what to show, so editing it gives no access.

const USER_KEYS = ['rankmonk_user', 'rankmonk_active_user_v3'];

export function storeUser(user: any) {
  // A different account signing in on this browser must not inherit the previous one's open project
  try {
    const previous = JSON.parse(localStorage.getItem('rankmonk_user') || 'null');
    if (previous?.email && user?.email && previous.email.toLowerCase() !== String(user.email).toLowerCase()) {
      localStorage.removeItem('rankmonk_active_project');
    }
  } catch {}
  for (const key of USER_KEYS) localStorage.setItem(key, JSON.stringify(user));
  localStorage.removeItem('rankmonk_client_accounts'); // older versions kept passwords here
}

export function clearStoredUser() {
  for (const key of USER_KEYS) localStorage.removeItem(key);
  localStorage.removeItem('rankmonk_active_project');
  localStorage.removeItem('rankmonk_client_accounts');
}

/** The signed-in user, or null when nobody is. Throws if the server cannot be reached. */
export async function fetchUser(): Promise<any | null> {
  const res = await fetch('/api/auth/me', { cache: 'no-store' });
  if (res.status === 401) return null;
  const json = await res.json();
  if (!json.success) throw new Error(json.error);
  return json.user;
}
