-- Track synced guests whose RSVP / sent status still needs writing to Notion (issue #4).
-- Set before each write-back and cleared on success; the admin "Sync from Notion" retries leftovers.

alter table invite_guests add column if not exists notion_sync_pending boolean not null default false;
