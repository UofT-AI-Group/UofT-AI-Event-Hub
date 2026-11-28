-- Internal payment records: public API roles must have no table privileges.
-- Keep this separate from 001 so existing installations can apply it too.
alter table public.attendees enable row level security;
revoke all privileges on table public.attendees from public, anon, authenticated;

-- The server reads dashboard/export rows and upserts Zeffy payments.
-- Explicit grants work even when automatic Data API grants are disabled.
revoke all privileges on table public.attendees from service_role;
grant usage on schema public to service_role;
grant select, insert, update on table public.attendees to service_role;
