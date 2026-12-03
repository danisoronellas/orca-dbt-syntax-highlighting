{{ config(materialized='incremental', incremental_strategy='merge', unique_key='id') }}

select
    id,
    payload:customer.name::string as customer_name,
    try_cast(amount as decimal(18, 2)) as amount,
    `weird col` as weird,
    1L as big,
    1.5BD as exact,
    filter(items, x -> x.qty > 0) as positive_items,
    {{ dbt_utils.generate_surrogate_key(['id', 'event_date']) }} as sk
from {{ ref('stg_events') }} tablesample (10 percent)
where event_date >= current_date() - interval 7 days
-- end of fixture
