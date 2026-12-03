{{ config(materialized='table', dist='customer_id', sort=['created_at']) }}

select top 10
    customer_id,
    json_extract_path_text(payload, 'status') as status,
    listagg(sku, ',') within group (order by sku) as skus,
    getdate() as loaded_at,
    payload::super as payload_super,
    nvl(region, 'unknown') as region
from {{ ref('stg_orders') }}
group by 1, 2, 4, 5, 6
-- end of fixture
