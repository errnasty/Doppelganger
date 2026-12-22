-- A test of the forwarding: the person sends an alert by hand, and the app says
-- that it came and what it read. Nothing is booked from a test.
alter table app.inbound_addresses add column test_started_at timestamp with time zone;
alter table app.inbound_addresses add column tested_at timestamp with time zone;
alter table app.inbound_addresses add column test_reading jsonb;
