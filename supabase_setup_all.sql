-- Rank Monk: run ONCE in Supabase → SQL Editor → New query → paste all → Run. Safe to run again.

-- Customer accounts and logins. Run once in the Supabase SQL editor.
-- RLS is on with no policies: only the server's service role can read or write.
create table if not exists public.app_accounts (
  id text primary key,
  email text not null unique check (email = lower(email)),
  name text not null default '',
  phone text not null default '',
  password_hash text not null,
  role text not null default 'member' check (role in ('member', 'admin', 'owner')),
  plan text not null default 'grow' check (plan in ('seed', 'grow', 'scale')),
  paid boolean not null default false,
  domain text not null default '',
  payment_id text,
  coupon_used text,
  failed_logins integer not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);
alter table public.app_accounts enable row level security;
revoke all on public.app_accounts from anon, authenticated;

-- Storage the app needs in production (Vercel's disk is read-only). Run once in the Supabase
-- SQL editor, after supabase_accounts.sql. Safe to run again.
-- RLS is on with no policies: only the server's service role can read or write these tables.

-- 1. Self-healing SEO rules served to heal.js. One row per (domain, account); heal.js must send
--    the row's site_key, so another account cannot change what a customer's site shows.
create table if not exists public.heal_rules (
  domain text not null,
  owner_email text not null,
  site_key text not null unique,
  rules jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (domain, owner_email)
);
alter table public.heal_rules enable row level security;
revoke all on public.heal_rules from anon, authenticated;
create index if not exists heal_rules_lookup_idx on public.heal_rules (domain, site_key);

-- 2. GitHub / WordPress / Search Console credentials per account. `data` is AES-256-GCM
--    encrypted by the server with INTEGRATIONS_ENCRYPTION_KEY.
create table if not exists public.user_integrations (
  owner_email text not null,
  scope text not null, -- a domain, or '__global__' for account-wide defaults
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (owner_email, scope)
);
alter table public.user_integrations enable row level security;
revoke all on public.user_integrations from anon, authenticated;

-- 3. Bug reports from dashboard Settings.
create table if not exists public.bug_reports (
  id text primary key,
  email text,
  domain text,
  title text not null,
  details text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
alter table public.bug_reports add column if not exists contact_email text;
alter table public.bug_reports enable row level security;
revoke all on public.bug_reports from anon, authenticated;

-- 4. Public bucket for generated images (Media Studio). Images must be publicly readable so
--    the browser, and social networks when posting, can load them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('generated-media', 'generated-media', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
