{{ config(materialized='table', as_columnstore=false) }}

select top (10)
    o.[Order Id] as order_id,
    isnull(o.note, N'none') as note,
    cast(o.created_at as datetime2) as created_at,
    cast(o.flag as bit) as flag,
    newid() as row_guid,
    x.total
from {{ ref('stg_orders') }} as o
cross apply (select sum(l.amount) as total from {{ ref('stg_lines') }} as l where l.order_id = o.id) as x
where o.status <> 'cancelled'
-- end of fixture
