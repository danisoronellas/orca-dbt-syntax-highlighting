{{ config(materialized='table') }}

# don't remove: MySQL hash comment with an apostrophe
select
    o.id,
    o.payload->>'$.status' as status,
    cast(o.qty as unsigned) as qty,
    'it\'s escaped' as escaped,
    `order` as order_kw
from {{ ref('stg_orders') }} as o
where o.created_at > now() - interval 7 day  # trailing hash comment, it's fine
limit 10, 20
-- end of fixture
