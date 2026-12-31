-- Rests between sets were short, above all for a heavy lift without a known weight.
-- Sessions still to come get the ones a new plan has (src/modules/body/lib/plan/rest.ts),
-- and the time they take with them.
with rested as (
    select s.id,
        jsonb_agg(e.item || jsonb_build_object('rest_s', r.rest_s) order by e.n) as exercises,
        sum((e.item ->> 'sets')::numeric * (coalesce((e.item ->> 'seconds')::numeric, (e.item ->> 'reps')::numeric * 3.5) + r.rest_s) - r.rest_s + 60) as work_s
    from app.training_sessions s
    cross join lateral jsonb_array_elements(s.exercises) with ordinality as e (item, n)
    cross join lateral (
        select case
            when e.item ->> 'reps' is null then 60
            when e.item ->> 'weight_kg' is null and e.item ->> 'exercise' in (
                'PUSH_UP', 'PIKE_PUSH_UP', 'SIT_UP', 'PLANK', 'SIDE_PLANK', 'MOUNTAIN_CLIMBER', 'BICYCLE_CRUNCH', 'DEAD_BUG',
                'SUPERMAN_FROM_FLOOR', 'AIR_SQUAT', 'LUNGE', 'HIP_RAISE', 'SINGLE_LEG_HIP_RAISE', 'STANDING_CALF_RAISE'
            ) then 60
            when e.item ->> 'category' not in ('SQUAT', 'DEADLIFT', 'BENCH_PRESS', 'SHOULDER_PRESS', 'ROW', 'PULL_UP') then 90
            when (e.item ->> 'reps')::int <= 5 then 180
            when (e.item ->> 'reps')::int <= 8 then 120
            else 90
        end as rest_s
    ) as r
    where s.day >= current_date
    group by s.id
)
update app.training_sessions s
set exercises = rested.exercises,
    minutes = greatest(5, round((case s.kind when 'gym' then 300 when 'home' then 180 else 0 end + rested.work_s) / 60))
from rested
where rested.id = s.id;
