-- The site content tables were created without grants, so every /api/content read failed with
-- "permission denied for table site_content" and no signed-in page could load. Only the server
-- (service role) reads or writes them; RLS stays on with no policies.
grant select, insert, update, delete on table public.site_content to service_role;
grant select, insert, update, delete on table public.site_content_history to service_role;
