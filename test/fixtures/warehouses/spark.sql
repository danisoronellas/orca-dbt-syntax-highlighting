{{ config(materialized='table', file_format='delta', partition_by=['event_date']) }}

select /*+ BROADCAST(c) */
    e.id,
    item.sku,
    c.name,
    cast(e.attrs as struct<a: int, b: string>) as attrs
from {{ ref('stg_events') }} e
lateral view explode(e.items) exploded as item
join {{ ref('dim_customer') }} c on e.customer_id = c.id
where e.name rlike '^[A-Z]'
distribute by e.event_date
sort by e.id
-- end of fixture
