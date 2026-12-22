import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// No built-in project or key: without configuration these helpers fail loudly instead of
// silently talking to some other Supabase project.
const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';

/** True when server-side Supabase access is configured. */
export const hasSupabaseAdmin = () => Boolean(supabaseUrl && process.env.SUPABASE_SERVICE_ROLE_KEY);

let admin: SupabaseClient | null = null;

/** Server-side admin client (API routes only). Throws when SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are missing. */
export function getSupabaseAdmin(): SupabaseClient {
  if (!hasSupabaseAdmin()) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
  if (!admin) {
    admin = createClient(supabaseUrl, process.env.SUPABASE_SERVICE_ROLE_KEY as string, {
      auth: { persistSession: false }
    });
  }
  return admin;
}
