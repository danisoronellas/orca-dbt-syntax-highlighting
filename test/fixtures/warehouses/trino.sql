{{ config(materialized='table', properties={'format': "'PARQUET'"}) }}

select
    e.id,
    approx_distinct(e.user_id) as users,
    transform(e.items, x -> x.sku) as skus,
    try(cast(e.amount as decimal(18, 2))) as amount,
    timestamp '2024-01-01 00:00:00 UTC' as since,
    e.ts at time zone 'Europe/Berlin' as local_ts,
    "select" as reserved_name,
    t.tag
from {{ source('lake', 'events') }} as e
cross join unnest(e.tags) as t (tag)
where e.ts > current_timestamp - interval '1' day
-- end of fixture
