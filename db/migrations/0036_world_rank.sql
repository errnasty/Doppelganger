-- What the world rank needs to compare someone with people like them, and the
-- highest rank already shown, counted in steps of three to a rank, so that
-- reaching one is marked once.
alter table app.home_settings
    add column birth_year smallint check (birth_year between 1900 and 2100),
    -- The published studies are split into these two.
    add column sex text check (sex in ('male', 'female')),
    add column rank_seen smallint check (rank_seen between 0 and 20);
