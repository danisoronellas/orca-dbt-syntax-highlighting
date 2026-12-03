{{ config(materialized='incremental', unique_key='id') }}

-- one row per order
with events as (
    select * from {{ ref('stg_orders') }}
    {% if is_incremental() %}
    where updated_at > (select max(updated_at) from {{ this }})
    {% endif %}
)
{# a jinja comment #}
select
    id,
    cast(created_at as date) as reporting_date,
    '{{ var("region") }}' as region
from events
where reporting_date >= '{{ var('start_date') }}'
order by id
