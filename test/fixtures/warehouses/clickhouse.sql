{{ config(materialized='table', engine='MergeTree()', order_by='(event_date, id)') }}

# ClickHouse also accepts hash comments, it's documented
select
    id,
    toStartOfDay(ts) as day,
    CAST(amount AS Nullable(Decimal(18, 2))) as amount,
    CAST(user_id AS UInt64) as user_id,
    CAST(ts AS DateTime64(3)) as ts64,
    CAST(country AS LowCardinality(String)) as country,
    arrayMap(x -> x * 2, values) as doubled,
    tag
from {{ ref('stg_events') }} final
array join tags as tag
prewhere event_date >= today() - 7
settings max_threads = 4
-- end of fixture
