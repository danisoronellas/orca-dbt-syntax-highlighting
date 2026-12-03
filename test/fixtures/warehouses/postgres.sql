{{ config(materialized='view') }}

select
    o.id,
    o.payload ->> 'status' as status,
    o.payload #>> '{shipping,city}' as city,
    o.tags @> array['vip']::text[] as is_vip,
    coalesce(o.note, E'none\n') as note,
    o.amount::numeric(12, 2) as amount,
    o.external_id::uuid as external_id,
    extract(epoch from o.created_at)::bigint as epoch,
    $tag$ it's {{ var('label') }} $tag$ as label
from {{ source('shop', 'orders') }} as o
where o.status = any(array['open', 'paid'])
  and o.email ilike '%@example.com'
-- end of fixture
