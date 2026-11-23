-- Flag guests edited on both Notion and the website since the last sync (issue #28).
-- invite_guests.notion_last_edited_at: the Notion page's last_edited_time as last seen by a sync
-- or saved after our own write to Notion, so our pushes never look like edits made in Notion.
-- invite_guests.notion_last_synced_at: when that edit time was last recorded.
-- Only host rows (with their own Notion page) set these; +1 / kid slots leave them null.

alter table invite_guests
  add column if not exists notion_last_edited_at timestamptz,
  add column if not exists notion_last_synced_at timestamptz;
