-- Issue #90: category and manual order per invite group, so the website can own the guest list.
alter table invite_groups
  add column if not exists category text,
  add column if not exists sort_order integer not null default 0;
create index if not exists invite_groups_category_sort_idx
  on invite_groups (category, sort_order);
