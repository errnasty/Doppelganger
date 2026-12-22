-- Gmail confirms a forwarding address with a link as well as a code, and doesn't
-- always send both.
alter table app.inbound_addresses add column gmail_link text check (char_length(gmail_link) <= 1000);
