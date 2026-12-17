-- Editable public site copy (issue #96). Server access only: RLS is on with no policies,
-- so the service role is the only reader and writer.
create table if not exists public.site_content (
    key text primary key,
    value jsonb not null,
    updated_at timestamptz not null default now(),
    updated_by text
);

create table if not exists public.site_content_history (
    id bigint generated always as identity primary key,
    key text not null references public.site_content(key),
    before jsonb,
    after jsonb not null,
    saved_by text,
    saved_at timestamptz not null default now()
);

create index if not exists site_content_history_key_saved_at on public.site_content_history (key, saved_at desc);

alter table public.site_content enable row level security;
alter table public.site_content_history enable row level security;
