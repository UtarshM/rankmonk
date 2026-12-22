-- Background sending for scheduled social posts. Run once in the Supabase SQL editor,
-- after replacing the two values in step 3.

-- 1. Queue. Holds page access tokens until a post is sent, so RLS is on with no policies:
--    only the server's service role can read or write it.
create table if not exists public.scheduled_social_posts (
  id uuid primary key default gen_random_uuid(),
  owner_hash text not null,
  content text not null default '',
  image_url text,
  accounts jsonb not null default '[]'::jsonb, -- [{platform, id, token}], emptied once processed
  platforms text[] not null,
  scheduled_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'publishing', 'published', 'failed')),
  attempted_at timestamptz,
  error text,
  created_at timestamptz not null default now()
);
alter table public.scheduled_social_posts enable row level security;
revoke all on public.scheduled_social_posts from anon, authenticated;
create index if not exists scheduled_social_posts_due_idx on public.scheduled_social_posts (status, scheduled_at);
create index if not exists scheduled_social_posts_owner_idx on public.scheduled_social_posts (owner_hash, scheduled_at desc);

-- 2. Public bucket for post images: Instagram and Facebook download the image from its address.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('social-media', 'social-media', true, 4194304, array['image/jpeg'])
on conflict (id) do nothing;

-- 3. Check for due posts every minute. The secret must equal CRON_SECRET on the website.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret('https://YOUR-SITE.com/api/social/send-due', 'social_send_due_url');
select vault.create_secret('YOUR-CRON-SECRET', 'social_cron_secret');

select cron.schedule('send-due-social-posts', '* * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'social_send_due_url'),
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'social_cron_secret')
    ),
    timeout_milliseconds := 60000
  )
  where exists (
    select 1 from public.scheduled_social_posts
    where (status = 'scheduled' and scheduled_at <= now())
       or (status = 'publishing' and attempted_at < now() - interval '10 minutes')
  );
$$);
