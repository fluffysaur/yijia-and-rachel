-- Link invite groups and guests to the Notion Guest List so the admin
-- "Sync from Notion" action can match rows across syncs (issue #3).

alter table invite_guests add column if not exists notion_page_id text unique;

alter table invite_guests
  add column if not exists slot_type text not null default 'guest'
  check (slot_type in ('guest', 'plus_one', 'child'));

update invite_guests set slot_type = 'plus_one' where is_plus_one and slot_type = 'guest';

alter table invite_groups add column if not exists notion_group_key text unique;
