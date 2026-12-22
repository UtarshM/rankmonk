import fs from 'fs';
import path from 'path';
import { getSupabaseAdmin, hasSupabaseAdmin } from '@/lib/supabase';

const BUCKET = process.env.SUPABASE_MEDIA_BUCKET || 'generated-media';

/**
 * Saves a generated image and returns a URL the browser can load.
 * Production: Supabase Storage (public bucket, see supabase_launch.sql), because Vercel's
 * file system is read-only and files added to public/ after the build are not served.
 * Local development without Supabase: public/generated-media/.
 */
export async function saveMedia(buf: Buffer, fileName: string, contentType: string): Promise<string> {
  if (hasSupabaseAdmin()) {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.storage.from(BUCKET).upload(fileName, buf, { contentType, upsert: false });
    if (error) throw new Error(`Could not store image: ${error.message}`);
    return supabase.storage.from(BUCKET).getPublicUrl(fileName).data.publicUrl;
  }
  if (process.env.NODE_ENV === 'production') throw new Error('Image storage is not configured (SUPABASE_SERVICE_ROLE_KEY)');
  const dir = path.join(process.cwd(), 'public', 'generated-media');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, fileName), buf);
  return `/generated-media/${fileName}`;
}
