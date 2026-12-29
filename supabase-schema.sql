create table if not exists public.elucia_access_requests (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  work_email text not null,
  company text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewer_email text,
  token_hash text,
  expires_at timestamptz
);

alter table public.elucia_access_requests
  alter column company set default '';

create index if not exists elucia_access_token_hash_idx
  on public.elucia_access_requests (token_hash);

create index if not exists elucia_access_work_email_idx
  on public.elucia_access_requests (work_email, status);

alter table public.elucia_access_requests enable row level security;

insert into storage.buckets (id, name, public)
values ('elucia-private', 'elucia-private', false)
on conflict (id) do update set public = false;
