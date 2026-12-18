-- Issue #145: a guest can suggest how their name should be written. The official name stays
-- until an admin accepts the fix. One pending suggestion per guest; Notion sync never reads or
-- writes these columns. Run on the live DB before merging.
alter table public.invite_guests
  add column if not exists suggested_name text,
  add column if not exists suggested_name_at timestamptz;
