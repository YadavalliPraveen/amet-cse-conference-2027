-- Safe additive migration for one-time attendee-to-paper-presenter update links.
-- This does not delete or modify existing registrations, IDs, payments, or verification statuses.
alter table public.registrations
  add column if not exists paper_update_token_hash text,
  add column if not exists paper_update_token_expires_at timestamptz;

create unique index if not exists registrations_paper_update_token_hash_idx
  on public.registrations(paper_update_token_hash)
  where paper_update_token_hash is not null;
