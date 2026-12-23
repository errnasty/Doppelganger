-- "Look around with sample data": a made-up account beside someone's own, which
-- only they can open. It goes when they leave it, or with their account.
alter table app.profiles add column sample_of uuid references app.profiles (id) on delete cascade;
create unique index profiles_sample_of_key on app.profiles (sample_of);
