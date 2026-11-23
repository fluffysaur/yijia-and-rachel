-- Issue #5: dinner table assignment, pulled from the Notion Guest List "Table" select by
-- Notion Sync and editable at dinner check-in (written back to Notion).
alter table invite_guests add column if not exists table_name text;
