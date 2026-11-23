-- Pull RSVP replies recorded in Notion (e.g. guests who replied by text) into the website.
-- rsvp_responses.source: 'site' for guest/admin submissions, 'notion' for rows the Notion sync
-- created. The sync only creates, keeps or deletes 'notion' rows and never touches 'site' rows.
-- invite_guests.notion_rsvp_status: the Notion RSVP reply last applied to that guest
-- (host rows and the +1/kid slots that inherit it), null when the reply did not come from Notion.

alter table rsvp_responses
  add column if not exists source text not null default 'site';

alter table rsvp_responses
  drop constraint if exists rsvp_responses_source_check;
alter table rsvp_responses
  add constraint rsvp_responses_source_check check (source in ('site', 'notion'));

alter table invite_guests
  add column if not exists notion_rsvp_status text;

-- Any edit of a Notion-sourced response through the site (guest form or admin edit) makes it
-- site-owned, so later syncs leave it alone. Updates that set source explicitly keep it.
create or replace function rsvp_responses_mark_site_edit()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.source is not distinct from old.source then
    new.source := 'site';
  end if;
  return new;
end;
$$;

drop trigger if exists rsvp_responses_mark_site_edit on rsvp_responses;
create trigger rsvp_responses_mark_site_edit
  before update on rsvp_responses
  for each row execute function rsvp_responses_mark_site_edit();

-- A guest form submission replaces Notion-pulled answers for that group.
create or replace function invite_guests_clear_notion_status_on_site_rsvp()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.source = 'site' then
    update invite_guests set notion_rsvp_status = null
    where invite_group_id = new.invite_group_id and notion_rsvp_status is not null;
  end if;
  return new;
end;
$$;

drop trigger if exists rsvp_responses_clear_notion_status on rsvp_responses;
create trigger rsvp_responses_clear_notion_status
  after insert or update on rsvp_responses
  for each row execute function invite_guests_clear_notion_status_on_site_rsvp();
