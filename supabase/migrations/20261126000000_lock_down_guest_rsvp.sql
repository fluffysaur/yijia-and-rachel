-- Guest RSVP reads and writes now go through /api/rsvp, which checks the signed session.
-- The publishable (anon) key ships in the browser bundle, so these SECURITY DEFINER helpers
-- must not be callable with it: they exposed every invite's guests and let anyone submit RSVPs.

drop function if exists search_invite_groups(text);

revoke execute on function get_public_rsvp(uuid) from public, anon, authenticated;
revoke execute on function submit_guest_rsvp(jsonb) from public, anon, authenticated;
revoke execute on function get_invite_group_guests_json(uuid) from public, anon, authenticated;

grant execute on function get_public_rsvp(uuid) to service_role;
grant execute on function submit_guest_rsvp(jsonb) to service_role;
grant execute on function get_invite_group_guests_json(uuid) to service_role;

-- Shared lunch/full guest passwords are retired: every guest signs in with their invite password.
delete from site_settings where key in ('lunch_password', 'full_password');

-- Failed password attempts per client IP, used to throttle guessing on /api/auth/login and /api/check-in.
create table if not exists login_attempts (
  id bigint generated always as identity primary key,
  ip text not null,
  attempted_at timestamptz not null default now()
);

create index if not exists login_attempts_ip_attempted_at_idx on login_attempts (ip, attempted_at);

alter table login_attempts enable row level security;

revoke all on table login_attempts from anon, authenticated;
grant select, insert, delete on table login_attempts to service_role;
