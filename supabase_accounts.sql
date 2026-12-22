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
